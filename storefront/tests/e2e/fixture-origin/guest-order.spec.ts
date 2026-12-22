import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { failOnCspViolations } from "../support/csp";
import { injectData, injectErrors, removeInjection, requestCount } from "../support/fixture-origin";
import {
  BOARD_ORDER_NUMBER,
  BOARD_ORDER_TOKEN,
  boardOrder,
  CANCELLATION_INPUT,
  CANCELLATION_NUMBER,
  CANCELLATION_PATH,
  holdBoardOrder,
  offerCancellation,
} from "../support/guest-order";
import { hydrated } from "../support/hydration";

failOnCspViolations(test);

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
});

test("an order of an account says so, and signing in leads to it", async ({ page }) => {
  await injectErrors("GuestOrderLookup", DETAILS, [
    {
      message: "Please login to view the order.",
      extensions: { category: "graphql-authorization" },
    },
  ]);
  await page.goto("/sales/guest/view");
  await sendLookup(page);
  const alert = lookup(page).getByRole("alert");
  await expect(alert).toHaveText(account.lookupAccountOrder.replace("{signIn}", account.signIn));
  await expect(alert.getByRole("link", { name: account.signIn })).toHaveAttribute(
    "href",
    `/sign-in?next=${encodeURIComponent(`/account/orders/${DETAILS.number}`)}`,
  );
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

// ---- A guest's cancellation (D-208): opening Magento's link changes nothing, only the button does.

const cancellation = (page: Page) =>
  page.locator(
    'main[data-template="guest-cancel"] [data-slot="guest-cancellation"]:not([aria-busy])',
  );
const cancelButton = (page: Page) =>
  cancellation(page).getByRole("button", {
    name: account.guestCancelConfirm.replace("{number}", CANCELLATION_NUMBER),
  });

test("the cancellation link opens a question, and only its button cancels", async ({ page }) => {
  await offerCancellation("open");
  const sent = await requestCount("ConfirmGuestOrderCancel", CANCELLATION_INPUT);
  const response = await page.goto(CANCELLATION_PATH);
  // The link's key and token never leave in a Referer header.
  expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
  await expect(cancellation(page).getByRole("heading", { level: 1 })).toHaveText(
    account.cancelOrderTitle.replace("{number}", CANCELLATION_NUMBER),
  );
  await expect(
    cancellation(page).getByRole("link", { name: account.cancelOrderKeep }),
  ).toHaveAttribute("href", "/sales/guest/view");
  await hydrated(cancelButton(page));
  expect(await requestCount("ConfirmGuestOrderCancel", CANCELLATION_INPUT)).toBe(sent);

  // No answer: the question stays, and the same button tries again.
  await injectErrors("ConfirmGuestOrderCancel", CANCELLATION_INPUT, [
    { message: "Internal error" },
  ]);
  await cancelButton(page).click();
  await expect(cancellation(page).getByRole("alert")).toHaveText(account.guestCancelFailed);
  await removeInjection("ConfirmGuestOrderCancel", CANCELLATION_INPUT);
  await injectData("ConfirmGuestOrderCancel", CANCELLATION_INPUT, {
    confirmCancelOrder: { error: null, errorV2: null, order: { number: CANCELLATION_NUMBER } },
  });
  await cancelButton(page).click();
  const title = cancellation(page).getByRole("heading", { level: 1 });
  await expect(title).toHaveText(account.guestCancelDoneTitle);
  await expect(title).toBeFocused();
  await expect(cancellation(page).getByRole("status")).toHaveText(
    account.guestCancelDone.replace("{number}", CANCELLATION_NUMBER),
  );
  expect(await requestCount("ConfirmGuestOrderCancel", CANCELLATION_INPUT)).toBe(sent + 2);
});

test("a link Magento refuses, one for a shipped order and a broken one no longer work", async ({
  page,
}) => {
  await offerCancellation("open");
  await page.goto(CANCELLATION_PATH);
  await hydrated(cancelButton(page));
  await removeInjection("ConfirmGuestOrderCancel", CANCELLATION_INPUT);
  await injectErrors("ConfirmGuestOrderCancel", CANCELLATION_INPUT, [
    {
      message: "The order cancellation could not be confirmed.",
      extensions: { category: "graphql-input" },
    },
  ]);
  await cancelButton(page).click();
  await expect(cancellation(page).getByRole("alert")).toHaveText(account.guestCancelRefused);

  await offerCancellation("shipped");
  for (const link of [CANCELLATION_PATH, "/sales/guest/view/?action=cancel"]) {
    await page.goto(link);
    await expect(cancellation(page).getByRole("alert")).toHaveText(account.guestCancelRefused);
    await expect(
      cancellation(page).getByRole("link", { name: account.findGuestOrder }),
    ).toHaveAttribute("href", "/sales/guest/view");
    await expect(cancellation(page).getByRole("button")).toHaveCount(0);
  }
  // A canceled order's link says so.
  await offerCancellation("canceled");
  await page.goto(CANCELLATION_PATH);
  await expect(cancellation(page).getByRole("status")).toHaveText(
    account.guestCancelDone.replace("{number}", CANCELLATION_NUMBER),
  );
});

test("a guest's order offers the request only where Magento does, and says it was sent", async ({
  page,
  context,
}) => {
  const name = account.cancelOrderLabel.replace("{number}", BOARD_ORDER_NUMBER);
  const order = guestMain(page).locator('[data-slot="order"]:not([aria-busy])');
  await holdBoardOrder(context);
  await page.goto(`/sales/guest/view?order=${BOARD_ORDER_NUMBER}&cancel=requested`);
  await expect(order.getByRole("heading", { level: 1 })).toContainText(BOARD_ORDER_NUMBER);
  await expect(order.getByRole("button", { name })).toHaveCount(0);
  await expect(guestMain(page).getByRole("status")).toHaveCount(0);

  await holdBoardOrder(context, { ...boardOrder(), available_actions: ["CANCEL"] });
  await removeInjection("OrderCancellationReasons", {});
  await injectData(
    "OrderCancellationReasons",
    {},
    { storeConfig: { order_cancellation_reasons: [{ description: "Changed my mind" }] } },
    5,
  );
  const input = { input: { token: BOARD_ORDER_TOKEN, reason: "Changed my mind" } };
  await removeInjection("RequestGuestOrderCancel", input);
  await injectData("RequestGuestOrderCancel", input, {
    requestGuestOrderCancel: { error: null, errorV2: null, order: { number: BOARD_ORDER_NUMBER } },
  });
  await page.goto(`/sales/guest/view?order=${BOARD_ORDER_NUMBER}`);
  const request = order.getByRole("button", { name });
  await hydrated(request);
  await request.click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('[data-slot="cancel-reason"]').first().click();
  await dialog.getByRole("button", { name: account.cancelOrderSend }).click();
  await expect(page).toHaveURL(/[?&]cancel=requested$/);
  await expect(guestMain(page).getByRole("status")).toHaveText(account.guestCancelRequested);
  await removeInjection("OrderCancellationReasons", {});
});
