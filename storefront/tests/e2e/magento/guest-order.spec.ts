import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { uniqueEmail } from "../support/account";
import { BOARD_ADDRESS } from "../support/checkout";
import { hydrated } from "../support/hydration";
import { fixtures, ORDER_CANCELLATION_TTL_MS, withOrderCancellation } from "../support/magento";
import { links, readMail, searchMail } from "../support/mailpit";
import { choose, confirmed, placeButton, toPayment } from "../support/placement";

// The order confirmation and "Find a guest order" against local Magento (P6-9; spec 06 section 7,
// spec 05 section 3): a guest's order placed through the checkout, shown from `sf_guest_order`,
// only its number once the cookie is gone, found again by number, e-mail and billing last name, and
// canceled by the link in Magento's e-mail. Magento 2.4.9 ships customers' cancellation off
// (`sales/cancellation/enabled`, off in the demo too, the owner's decision of 2026-12-14):
// Shubo_E2eFixtures' switch turns it on for the cancellation test alone, with no configuration
// written (#401). Each test places its own order with its own address.

const account = en.account;
const checkout = en.checkout;

test.beforeAll(async () => {
  await fixtures.reset();
});

const confirmation = (page: Page) =>
  page.locator('main[data-template="confirmation"] [data-slot="confirmation"]:not([aria-busy])');
const lookup = (page: Page) => page.locator('[data-slot="guest-order-lookup"]:visible');
const guestOrder = (page: Page) =>
  page.locator('main[data-template="guest-order"] [data-slot="order"]:not([aria-busy])');

/** A guest's order with bank transfer, on its confirmation; answers its number. */
async function placeAsGuest(page: Page, email: string): Promise<string> {
  await toPayment(page, email);
  await choose(page, "Bank transfer");
  await placeButton(page).click();
  return confirmed(page);
}

async function findOrder(page: Page, details: { number: string; email: string; lastName: string }) {
  const form = lookup(page);
  const submit = form.getByRole("button", { name: account.lookupSubmit });
  await hydrated(submit);
  await form.getByRole("textbox", { name: account.lookupNumber }).fill(details.number);
  await form.getByRole("textbox", { name: account.email }).fill(details.email);
  await form.getByRole("textbox", { name: account.lookupLastName }).fill(details.lastName);
  await submit.click();
}

test("a guest sees the order, then only its number, and finds it by number, e-mail and last name", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("guest-order");
  const number = await placeAsGuest(page, email);

  // The confirmation, from the order Magento keeps.
  const view = confirmation(page);
  await expect(
    view.getByRole("heading", {
      level: 1,
      name: checkout.confirmationThanks.replace("{name}", BOARD_ADDRESS.firstName),
    }),
  ).toBeVisible();
  await expect(view.locator('[data-slot="confirmation-head"]')).toContainText(email);
  await expect(view.locator('[data-slot="confirmation-payment"]')).toContainText("Bank transfer");
  await expect(view.locator('[data-slot="confirmation-delivery"]')).toContainText(
    BOARD_ADDRESS.street,
  );
  await expect(view.locator('[data-slot="confirmation-billing"]')).toHaveText(
    `${checkout.confirmationBilling}${checkout.confirmationSameAsDelivery}`,
  );
  await expect(view.locator('[data-slot="confirmation-line"]')).toHaveCount(1);
  await expect(view.locator('[data-slot="confirmation-totals"]')).toContainText("$");

  // Once the cookie is gone (it lives 30 minutes): the number, and the way to the lookup.
  await context.clearCookies({ name: "sf_guest_order" });
  await page.reload();
  const numberOnly = page.locator('main[data-template="confirmation"] [data-slot="confirmation"]');
  await expect(
    numberOnly.getByRole("heading", { level: 1, name: checkout.confirmationTitle }),
  ).toBeVisible();
  await expect(numberOnly).toContainText(checkout.confirmationNumber.replace("{number}", number));
  await expect(numberOnly).not.toContainText(email);
  await numberOnly.getByRole("link", { name: account.findGuestOrder }).click();
  await expect(page).toHaveURL(/\/sales\/guest\/view$/);

  // A wrong detail, whichever it is, gets the same answer, and no order.
  for (const wrong of [
    { number, email, lastName: "Bergman" },
    { number, email: uniqueEmail("guest-order-other"), lastName: BOARD_ADDRESS.lastName },
    { number: `${number}9`, email, lastName: BOARD_ADDRESS.lastName },
  ]) {
    await findOrder(page, wrong);
    await expect(lookup(page).getByRole("alert")).toHaveText(account.lookupNotFound);
    await expect(page).toHaveURL(/\/sales\/guest\/view$/);
  }

  await findOrder(page, { number, email, lastName: BOARD_ADDRESS.lastName });
  await expect(page).toHaveURL(new RegExp(`/sales/guest/view\\?order=${number}$`));
  const order = guestOrder(page);
  await expect(order.getByRole("heading", { level: 1 })).toContainText(number);
  await expect(order.locator('[data-slot="order-line"]')).toHaveCount(1);
  // Reorder is a signed-in customer's; the account menu is not drawn.
  await expect(order.getByRole("button", { name: account.reorder })).toHaveCount(0);
  await expect(page.locator('[data-slot="account-nav"]')).toHaveCount(0);

  // The confirmation shows the order again: the lookup's cookie holds it.
  await page.goto(`/checkout/confirmation/${number}`);
  await expect(confirmation(page).locator('[data-slot="confirmation-line"]')).toHaveCount(1);
});

/** The link of Magento's cancellation e-mail to that address (`ConfirmationKeySender`). */
async function cancellationLink(email: string, timeoutMs = 60_000): Promise<string> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    for (const summary of await searchMail(`to:${email}`)) {
      const href = links(await readMail(summary.ID)).find((link) =>
        link.includes("confirmation_key="),
      );
      if (href) return href;
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`no cancellation e-mail to ${email} within ${timeoutMs} ms`);
}

test.describe("a guest's cancellation", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(ORDER_CANCELLATION_TTL_MS + 180_000);

  test("a guest asks to cancel, and the e-mail's link cancels the order", async ({ page }) => {
    const email = uniqueEmail("guest-cancel");
    const number = await placeAsGuest(page, email);

    await withOrderCancellation(async () => {
      // The placement's cookie holds the order: its page shows it.
      await page.goto(`/sales/guest/view?order=${number}`);
      const order = guestOrder(page);
      const cancel = order.getByRole("button", {
        name: account.cancelOrderLabel.replace("{number}", number),
      });
      await hydrated(cancel);
      await cancel.click();
      const dialog = page.getByRole("dialog", {
        name: account.cancelOrderTitle.replace("{number}", number),
      });
      await dialog.locator('[data-slot="cancel-reason"]').first().click();
      await dialog.getByRole("button", { name: account.cancelOrderSend }).click();

      // Magento e-mails the link; the order stands until it is opened.
      await expect(page).toHaveURL(/[?&]cancel=requested/);
      await expect(page.locator('main[data-template="guest-order"] [role="status"]')).toHaveText(
        account.guestCancelRequested,
      );
      await expect(guestOrder(page).locator('[data-slot="order-status"]')).not.toHaveText(
        "Canceled",
      );

      const href = new URL(await cancellationLink(email));
      expect(href.pathname).toMatch(/^\/sales\/guest\/view\/?$/);
      expect(href.searchParams.get("action")).toBe("cancel");
      await page.goto(`${href.pathname}${href.search}`);
      await expect(page).toHaveURL(/\/sales\/guest\/view\?cancel=done/);
      const done = account.guestCancelDone.replace("{number}", number);
      await expect(page.locator('main[data-template="guest-order"] [role="status"]')).toHaveText(
        done,
      );
      await expect(guestOrder(page).locator('[data-slot="order-status"]')).toHaveText("Canceled");

      // Opened again (a second click, a mail scanner first): Magento refuses the used key, and the
      // order says it is canceled.
      await page.goto(`${href.pathname}${href.search}`);
      await expect(page.locator('main[data-template="guest-order"] [role="status"]')).toHaveText(
        done,
      );
    });
  });
});
