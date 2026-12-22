import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { register, uniqueEmail } from "../support/account";
import { BOARD_ADDRESS } from "../support/checkout";
import { hydrated } from "../support/hydration";
import {
  fixtures,
  graphqlPostErrors,
  ORDER_CANCELLATION_TTL_MS,
  withOrderCancellation,
} from "../support/magento";
import { links, readMail, searchMail } from "../support/mailpit";
import { choose, confirmed, placeButton, toPayment } from "../support/placement";

// The order confirmation and "Find a guest order" against local Magento (P6-9; spec 06 section 7,
// spec 05 section 3): a guest's order placed through the checkout, shown from `sf_guest_order`,
// only its number once the cookie is gone, and found again by number, e-mail and billing last
// name; and a guest's cancellation (D-208), which Magento 2.4.9 ships off
// (`sales/cancellation/enabled`, off in the demo too, the owner, 2026-12-14): Shubo_E2eFixtures'
// switch turns it on for that test alone, with no configuration written (#401). Each test places
// its own order with its own address.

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

// The owner, #71 point 9, only on the proof this test asserts (D-207): Magento compares the e-mail
// and the billing last name before it says an order is a customer's, so a wrong detail of a
// customer's order reads exactly as a number that does not exist.
test("an order of an account says so only when e-mail and last name are right", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("account-order");
  await register(page, email);
  await toPayment(page, null);
  await choose(page, "Bank transfer");
  await placeButton(page).click();
  const number = await confirmed(page);
  const lastname = BOARD_ADDRESS.lastName;

  // Magento itself, asked as the storefront asks it.
  const ask = (variables: { number: string; email: string; lastname: string }) =>
    graphqlPostErrors(
      `query Lookup($number: String!, $email: String!, $lastname: String!) {
        guestOrder(input: { number: $number, email: $email, lastname: $lastname }) { number token }
      }`,
      variables,
    );
  const unknown = await ask({ number: `${number}9`, email, lastname });
  expect(unknown.map((error) => error.category)).toEqual(["graphql-no-such-entity"]);
  expect(await ask({ number, email: uniqueEmail("account-order-other"), lastname })).toEqual(
    unknown,
  );
  expect(await ask({ number, email, lastname: `${lastname}x` })).toEqual(unknown);
  const right = await ask({ number, email, lastname });
  expect(right.map((error) => error.category)).toEqual(["graphql-authorization"]);

  // The form, as a visitor who is not signed in.
  await page.context().clearCookies();
  await page.goto("/sales/guest/view");
  for (const wrong of [
    { number, email: uniqueEmail("account-order-other"), lastName: lastname },
    { number, email, lastName: `${lastname}x` },
  ]) {
    await findOrder(page, wrong);
    await expect(lookup(page).getByRole("alert")).toHaveText(account.lookupNotFound);
  }
  await findOrder(page, { number, email, lastName: lastname });
  const alert = lookup(page).getByRole("alert");
  await expect(alert).toHaveText(account.lookupAccountOrder.replace("{signIn}", account.signIn));
  await alert.getByRole("link", { name: account.signIn }).click();
  await expect(page).toHaveURL(`/sign-in?next=${encodeURIComponent(`/account/orders/${number}`)}`);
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

  test("a guest asks to cancel, and only the button on the e-mail's page cancels the order", async ({
    page,
  }) => {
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

      // Magento e-mails the link; the order stands.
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
      // Opening the link, as a mail scanner does, changes nothing.
      const link = `${href.pathname}${href.search}`;
      const cancellation = page.locator(
        'main[data-template="guest-cancel"] [data-slot="guest-cancellation"]:not([aria-busy])',
      );
      const button = cancellation.getByRole("button", {
        name: account.guestCancelConfirm.replace("{number}", number),
      });
      await page.goto(link);
      await hydrated(button);
      await page.goto(`/sales/guest/view?order=${number}`);
      await expect(guestOrder(page).locator('[data-slot="order-status"]')).not.toHaveText(
        "Canceled",
      );

      // A key Magento did not send cancels nothing.
      const forged = new URL(href);
      forged.searchParams.set("confirmation_key", "x".repeat(32));
      await page.goto(`${forged.pathname}${forged.search}`);
      await hydrated(button);
      await button.click();
      await expect(cancellation.getByRole("alert")).toHaveText(account.guestCancelRefused);

      // The button cancels.
      await page.goto(link);
      await hydrated(button);
      await button.click();
      const done = account.guestCancelDone.replace("{number}", number);
      await expect(cancellation.getByRole("status")).toHaveText(done, { timeout: 30_000 });
      await page.goto(`/sales/guest/view?order=${number}`);
      await expect(guestOrder(page).locator('[data-slot="order-status"]')).toHaveText("Canceled");

      // The link opened again says it is canceled, and offers nothing.
      await page.goto(link);
      await expect(cancellation.getByRole("status")).toHaveText(done);
      await expect(cancellation.getByRole("button")).toHaveCount(0);
    });
  });
});
