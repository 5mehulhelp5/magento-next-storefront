import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { failOnCspViolations } from "../support/csp";
import { injectData, injectError, removeInjection } from "../support/fixture-origin";
import { setSessionCookie } from "../support/session";

failOnCspViolations(test);

// An order's cancellation from the order detail (#401, spec 05 section 5) against the fixture
// origin, as CI runs it: Magento's answers to the session's token come from injections (they are
// never recorded, D-057). Only this file injects its order numbers. The cancellation through Magento
// itself is `magento/order-cancel.spec.ts`.

test.describe.configure({ mode: "serial" });

const account = en.account;
const pages = en.accountPages;
const REASONS = ["The order was placed by mistake", "Found a better price elsewhere", "Other"];
const ID = "NzE=";

const injected: [string, Record<string, unknown>][] = [];

async function inject(operation: string, variables: Record<string, unknown>, data: unknown) {
  injected.push([operation, variables]);
  await injectData(operation, variables, data, 5);
}

test.afterEach(async () => {
  for (const [operation, variables] of injected.splice(0)) {
    await removeInjection(operation, variables);
  }
});

const reasons = { order_cancellation_reasons: REASONS.map((description) => ({ description })) };

/** `canceled`: Magento canceled the items; `refunded`: it refunded a paid order (a credit memo). */
function order(
  number: string,
  actions: string[],
  state: "open" | "canceled" | "refunded" = "open",
) {
  const canceled = state === "canceled";
  return {
    customer: {
      orders: {
        items: [
          {
            number,
            order_date: "2026-12-01 10:00:00",
            status: canceled ? "Canceled" : state === "refunded" ? "Closed" : "Pending",
            available_actions: actions,
            total: {
              grand_total: { value: 60, currency: "USD" },
              subtotal_excl_tax: { value: 50, currency: "USD" },
              total_shipping: { value: 10, currency: "USD" },
              total_tax: { value: 0, currency: "USD" },
              discounts: [],
            },
            shipping_method: "Flat Rate - Fixed",
            payment_methods: [{ name: "Check / Money order" }],
            shipping_address: {
              firstname: "Anna",
              lastname: "Berg",
              company: null,
              street: ["24 Harbour Street"],
              city: "Portland",
              region: "Oregon",
              postcode: "97204",
              country_code: "US",
            },
            shipments: [],
            credit_memos: state === "refunded" ? [{ number: "1" }] : [],
            items: [
              {
                id: "1",
                product_name: "E2E Simple",
                product_sku: "E2E-SIMPLE",
                product_url_key: null,
                quantity_ordered: 1,
                quantity_canceled: canceled ? 1 : 0,
                selected_options: [],
                prices: {
                  price: { value: 50, currency: "USD" },
                  row_total: { value: 50, currency: "USD" },
                },
                product: { sku: "E2E-SIMPLE", thumbnail: null },
              },
            ],
          },
        ],
      },
    },
  };
}

async function cancellable(number: string) {
  await inject("AccountOrder", { number }, order(number, ["REORDER", "CANCEL"]));
  await inject("OrderCancellationReasons", {}, { storeConfig: reasons });
  await inject(
    "AccountOrderCancellation",
    { number },
    { storeConfig: reasons, customer: { orders: { items: [{ id: ID, number }] } } },
  );
}

const view = (page: Page) => page.locator('[data-slot="order"]:not([aria-busy]):visible');

test("Request cancellation asks for one of the store's reasons and shows Magento's refusal", async ({
  page,
  baseURL,
}) => {
  const number = "000000071";
  await setSessionCookie(page.context(), baseURL);
  await cancellable(number);
  await inject(
    "CancelAccountOrder",
    { input: { order_id: ID, reason: "Other" } },
    {
      cancelOrder: {
        error: "Order with one or more items shipped cannot be cancelled",
        errorV2: {
          code: "PARTIAL_ORDER_ITEM_SHIPPED",
          message: "Order with one or more items shipped cannot be cancelled",
        },
        order: null,
      },
    },
  );
  await page.goto(`/account/orders/${number}`);
  const actions = view(page).locator('[data-slot="order-actions"]');
  await expect(
    actions.getByRole("button", { name: account.reorderLabel.replace("{number}", number) }),
  ).toBeVisible();
  await actions
    .getByRole("button", { name: account.cancelOrderLabel.replace("{number}", number) })
    .click();

  const dialog = page.getByRole("dialog", {
    name: account.cancelOrderTitle.replace("{number}", number),
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(REASONS.length);
  for (const reason of REASONS) {
    await expect(dialog.getByRole("radio", { name: reason })).not.toBeChecked();
  }

  // No reason chosen: the dialog asks for one and sends nothing.
  await dialog.getByRole("button", { name: account.cancelOrderSend }).click();
  await expect(dialog.getByRole("alert")).toHaveText(account.cancelOrderReasonRequired);
  await expect(dialog.getByRole("radio", { name: REASONS[0] })).toBeFocused();

  // The radio is visually hidden (the drawn dot is the control): its label's text chooses it.
  await dialog.getByText("Other", { exact: true }).click();
  await expect(dialog.getByRole("radio", { name: "Other" })).toBeChecked();
  await dialog.getByRole("button", { name: account.cancelOrderSend }).click();
  await expect(dialog.locator('[data-slot="cancel-order-error"]')).toHaveText(
    "Order with one or more items shipped cannot be cancelled",
  );
  // The reason stays chosen on the screen, as the form holds it (#667).
  await expect(dialog.getByRole("button", { name: account.cancelOrderSend })).toBeEnabled();
  await expect(dialog.getByRole("radio", { name: "Other" })).toBeChecked();

  // Keep the order: the dialog closes, focus back on the button that opened it.
  await dialog.getByRole("button", { name: account.cancelOrderKeep }).click();
  await expect(dialog).toBeHidden();
  await expect(
    actions.getByRole("button", { name: account.cancelOrderLabel.replace("{number}", number) }),
  ).toBeFocused();
});

test("once Magento canceled the order, its page loads again with Magento's status", async ({
  page,
  baseURL,
}) => {
  const number = "000000072";
  await setSessionCookie(page.context(), baseURL);
  await cancellable(number);
  await inject(
    "CancelAccountOrder",
    { input: { order_id: ID, reason: REASONS[1] } },
    { cancelOrder: { error: null, errorV2: null, order: { number } } },
  );
  await page.goto(`/account/orders/${number}`);
  await view(page)
    .getByRole("button", { name: account.cancelOrderLabel.replace("{number}", number) })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText(REASONS[1], { exact: true }).click();
  await expect(dialog.getByRole("radio", { name: REASONS[1] })).toBeChecked();
  // The page Magento's answer reloads reads the canceled order.
  await removeInjection("AccountOrder", { number });
  await injectData("AccountOrder", { number }, order(number, ["REORDER"], "canceled"), 5);
  await dialog.getByRole("button", { name: account.cancelOrderSend }).click();

  await expect(page).toHaveURL(new RegExp(`/account/orders/${number}\\?cancel=sent$`));
  await expect(view(page).getByRole("status")).toHaveText(pages.orderCancelDone);
  await expect(view(page).locator('[data-slot="order-status"]')).toHaveText("Canceled");
  await expect(
    view(page).getByRole("button", { name: account.cancelOrderLabel.replace("{number}", number) }),
  ).toHaveCount(0);
});

test("no Request cancellation where Magento does not offer it", async ({ page, baseURL }) => {
  const number = "000000073";
  await setSessionCookie(page.context(), baseURL);
  await inject("AccountOrder", { number }, order(number, ["REORDER"]));
  await page.goto(`/account/orders/${number}`);
  await expect(
    view(page).getByRole("button", { name: account.reorderLabel.replace("{number}", number) }),
  ).toBeVisible();
  await expect(view(page).locator('[data-slot="cancel-order"]')).toHaveCount(0);
  // `?cancel=sent` on an order Magento has not canceled says nothing.
  await page.goto(`/account/orders/${number}?cancel=sent`);
  await expect(
    view(page).getByRole("button", { name: account.reorderLabel.replace("{number}", number) }),
  ).toBeVisible();
  await expect(view(page).locator('[data-slot="order-cancel-outcome"]')).toHaveCount(0);
});

test("a paid order Magento refunded instead is confirmed too", async ({ page, baseURL }) => {
  const number = "000000074";
  await setSessionCookie(page.context(), baseURL);
  await inject("AccountOrder", { number }, order(number, ["REORDER"], "refunded"));
  await page.goto(`/account/orders/${number}?cancel=sent`);
  await expect(view(page).getByRole("status")).toHaveText(pages.orderCancelDone);
  await expect(view(page).locator('[data-slot="order-status"]')).toHaveText("Closed");
});

test("with no answer from Magento, the order is read again and the send is not offered twice", async ({
  page,
  baseURL,
}) => {
  const number = "000000075";
  await setSessionCookie(page.context(), baseURL);
  await cancellable(number);
  // Magento's answer does not come back as an answer: an outage, which the action reports as
  // `unavailable` (the outcome is unknown).
  injected.push(["CancelAccountOrder", { input: { order_id: ID, reason: "Other" } }]);
  await injectError("CancelAccountOrder", { input: { order_id: ID, reason: "Other" } });
  await page.goto(`/account/orders/${number}`);
  await view(page)
    .getByRole("button", { name: account.cancelOrderLabel.replace("{number}", number) })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Other", { exact: true }).click();
  await dialog.getByRole("button", { name: account.cancelOrderSend }).click();

  // The page is read again from Magento, which still offers the cancellation here.
  await expect(page).toHaveURL(new RegExp(`/account/orders/${number}\\?cancel=unknown$`));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(view(page).getByRole("status")).toHaveText(pages.orderCancelUnknown);
  await expect(
    view(page).getByRole("button", { name: account.cancelOrderLabel.replace("{number}", number) }),
  ).toBeVisible();
});
