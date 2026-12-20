import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { injectData, injectErrors, removeInjection } from "../support/fixture-origin";
import {
  BOARD_ORDER_NUMBER,
  BOARD_ORDER_TOKEN,
  boardOrder,
  holdBoardOrder,
} from "../support/guest-order";
import { hydrated } from "../support/hydration";

// The order confirmation and "Find a guest order" (P6-9; spec 06 section 7, spec 05 section 3)
// against the fixture origin: a guest's reads are injected for the token the sealed cookie holds
// (never recorded, D-057). The same flows against Magento, placing a real order, are
// tests/e2e/magento/guest-order.spec.ts.

const account = en.account;
const checkout = en.checkout;

const confirmation = (page: Page) =>
  page.locator('main[data-template="confirmation"] [data-slot="confirmation"]:not([aria-busy])');
// The hole's fallback is the same form: the streamed one replaces it.
const lookup = (page: Page) => page.locator('[data-slot="guest-order-lookup"]:visible');
const guestMain = (page: Page) => page.locator('main[data-template="guest-order"]');

const DETAILS = { number: "000000042", email: "anna.berg@example.com", lastname: "Berg" };

async function sendLookup(page: Page) {
  const form = lookup(page);
  const submit = form.getByRole("button", { name: account.lookupSubmit });
  await hydrated(submit);
  await form.getByLabel(account.lookupNumber, { exact: true }).fill(DETAILS.number);
  await form.getByLabel(account.email, { exact: true }).fill(DETAILS.email);
  await form.getByLabel(account.lookupLastName, { exact: true }).fill(DETAILS.lastname);
  await submit.click();
}

test("a guest's confirmation shows the order its cookie holds", async ({ page, context }) => {
  await holdBoardOrder(context);
  await page.goto(`/checkout/confirmation/${BOARD_ORDER_NUMBER}`);
  const view = confirmation(page);
  await expect(
    view.getByRole("heading", {
      level: 1,
      name: checkout.confirmationThanks.replace("{name}", "Anna"),
    }),
  ).toBeVisible();
  await expect(view.locator('[data-slot="confirmation-head"] p')).toHaveText(
    checkout.confirmationSent
      .replace("{number}", BOARD_ORDER_NUMBER)
      .replace("{email}", "anna.berg@example.com"),
  );
  await expect(view.locator('[data-slot="confirmation-line"]')).toHaveCount(3);
  await expect(view.locator('[data-slot="confirmation-line"]').first()).toContainText(
    "Olive · S · Qty 1",
  );
  await expect(view.locator('[data-slot="confirmation-totals"]')).toContainText(
    "Discount (WELCOME10)",
  );
  await expect(view.locator('[data-slot="confirmation-totals"]')).toContainText("$219.60");
  await expect(view.locator('[data-slot="confirmation-billing"]')).toContainText(
    checkout.confirmationSameAsDelivery,
  );
  await expect(view.locator('[data-slot="confirmation-next"]')).toContainText(
    checkout.confirmationNextShip,
  );
  // Another number than the cookie's shows only itself.
  await page.goto("/checkout/confirmation/00000000043");
  await expect(page.locator('[data-slot="confirmation-find"]')).toBeVisible();
  await expect(page.locator('[data-slot="confirmation-line"]')).toHaveCount(0);
});

test("the payment panel shows the shop's instructions, else the payment step's line", async ({
  page,
  context,
}) => {
  const transfer = { name: "Bank transfer", type: "banktransfer" };
  await holdBoardOrder(context, {
    ...boardOrder(transfer),
    payment_instructions: "IBAN DE00 0000",
  });
  await page.goto(`/checkout/confirmation/${BOARD_ORDER_NUMBER}`);
  const panel = confirmation(page).locator('[data-slot="confirmation-payment"]');
  await expect(panel).toContainText("Bank transfer");
  await expect(panel).toContainText("IBAN DE00 0000");
  await expect(panel).not.toContainText(checkout.paymentNoteBanktransfer);

  await holdBoardOrder(context, boardOrder(transfer));
  await page.reload();
  await expect(confirmation(page).locator('[data-slot="confirmation-payment"]')).toContainText(
    checkout.paymentNoteBanktransfer,
  );
});

test("an order with nothing to ship has no delivery column", async ({ page, context }) => {
  await holdBoardOrder(context, { ...boardOrder(), is_virtual: true, shipping_address: null });
  await page.goto(`/checkout/confirmation/${BOARD_ORDER_NUMBER}`);
  const view = confirmation(page);
  await expect(view.locator('[data-slot="confirmation-billing"]')).toContainText(
    "24 Harbour Street",
  );
  await expect(view.locator('[data-slot="confirmation-delivery"]')).toHaveCount(0);
  await expect(view.locator('[data-slot="confirmation-next"]')).toContainText(
    checkout.confirmationNextVirtual,
  );
});

test("the lookup says the same for any detail Magento does not match", async ({ page }) => {
  await injectErrors("GuestOrderLookup", DETAILS, [
    {
      message: "We couldn't locate an order with the information provided.",
      extensions: { category: "graphql-no-such-entity" },
    },
  ]);
  await page.goto("/sales/guest/view");
  await sendLookup(page);
  await expect(lookup(page).getByRole("alert")).toHaveText(account.lookupNotFound);
  await expect(page).toHaveURL(/\/sales\/guest\/view$/);

  // An order of an account answers the same.
  await injectErrors("GuestOrderLookup", DETAILS, [
    {
      message: "Please login to view the order.",
      extensions: { category: "graphql-authorization" },
    },
  ]);
  await sendLookup(page);
  await expect(lookup(page).getByRole("alert")).toHaveText(account.lookupNotFound);
});

test("the lookup says when Magento cannot answer", async ({ page }) => {
  await injectErrors("GuestOrderLookup", DETAILS, [{ message: "Internal error" }]);
  await page.goto("/sales/guest/view");
  await sendLookup(page);
  await expect(lookup(page).getByRole("alert")).toHaveText(account.lookupUnavailable);
});

test("a found order is shown without the account menu, and the confirmation shows it too", async ({
  page,
}) => {
  await removeInjection("GuestOrderLookup", DETAILS);
  await injectData("GuestOrderLookup", DETAILS, {
    guestOrder: { number: BOARD_ORDER_NUMBER, token: BOARD_ORDER_TOKEN },
  });
  await removeInjection("GuestOrderByToken", { token: BOARD_ORDER_TOKEN });
  await injectData(
    "GuestOrderByToken",
    { token: BOARD_ORDER_TOKEN },
    {
      guestOrderByToken: boardOrder(),
    },
    5,
  );
  await page.goto("/sales/guest/view");
  await sendLookup(page);
  await expect(page).toHaveURL(new RegExp(`/sales/guest/view\\?order=${BOARD_ORDER_NUMBER}$`));
  const order = guestMain(page).locator('[data-slot="order"]:not([aria-busy])');
  await expect(order.getByRole("heading", { level: 1 })).toContainText(BOARD_ORDER_NUMBER);
  await expect(order.locator('[data-slot="order-line"]')).toHaveCount(3);
  await expect(page.locator('[data-slot="account-menu"]')).toHaveCount(0);

  await page.goto(`/checkout/confirmation/${BOARD_ORDER_NUMBER}`);
  await expect(confirmation(page).locator('[data-slot="confirmation-line"]')).toHaveCount(3);
});

test("without the cookie, an order's address shows the lookup form", async ({ page }) => {
  await page.goto(`/sales/guest/view?order=${BOARD_ORDER_NUMBER}`);
  await expect(lookup(page)).toBeVisible();
  await expect(guestMain(page).locator('[data-slot="order"]')).toHaveCount(0);
});

test("the cancellation link's outcomes", async ({ page, context }) => {
  await page.goto("/sales/guest/view?cancel=refused");
  await expect(lookup(page).getByRole("alert")).toHaveText(account.guestCancelRefused);
  await page.goto("/sales/guest/view?cancel=failed");
  await expect(lookup(page).getByRole("alert")).toHaveText(account.guestCancelFailed);

  // Done: said only when Magento says the order the link names is canceled.
  const canceled = {
    ...boardOrder(),
    status: "Canceled",
    items: boardOrder().items.map((item) => ({
      ...item,
      quantity_canceled: item.quantity_ordered,
    })),
  };
  await removeInjection("GuestOrderByToken", { token: BOARD_ORDER_TOKEN });
  await injectData(
    "GuestOrderByToken",
    { token: BOARD_ORDER_TOKEN },
    { guestOrderByToken: canceled },
    5,
  );
  const done = new URLSearchParams({ cancel: "done", ref: BOARD_ORDER_TOKEN });
  await page.goto(`/sales/guest/view?${done}`);
  await expect(guestMain(page).getByRole("status")).toHaveText(
    account.guestCancelDone.replace("{number}", BOARD_ORDER_NUMBER),
  );
  // Not canceled: nothing is said, whatever the address claims.
  await removeInjection("GuestOrderByToken", { token: BOARD_ORDER_TOKEN });
  await injectData(
    "GuestOrderByToken",
    { token: BOARD_ORDER_TOKEN },
    { guestOrderByToken: boardOrder() },
    5,
  );
  await page.goto(`/sales/guest/view?${done}`);
  await expect(lookup(page)).toBeVisible();
  await expect(guestMain(page).getByRole("status")).toHaveCount(0);

  // Requested: above the order this browser holds.
  await holdBoardOrder(context);
  await page.goto(`/sales/guest/view?order=${BOARD_ORDER_NUMBER}&cancel=requested`);
  await expect(guestMain(page).getByRole("status")).toHaveText(account.guestCancelRequested);
  await expect(guestMain(page).locator('[data-slot="order"]:not([aria-busy])')).toBeVisible();
});
