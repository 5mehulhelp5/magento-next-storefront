import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { register, uniqueEmail } from "../support/account";
import { fixtures, ORDER_CANCELLATION_TTL_MS, withOrderCancellation } from "../support/magento";

// An order's cancellation from the order detail (#401, spec 05 section 5) against local Magento.
// Magento 2.4.9 ships customers' cancellation off (`sales/cancellation/enabled`): Shubo_E2eFixtures'
// switch turns it on for these tests alone, with no configuration written (`withOrderCancellation`
// switches it off, also on a failure, and waits while another run holds it). Each test registers its
// own customer; the orders come from the control route, unshipped (pending) or invoiced and shipped.

const account = en.account;
const pages = en.accountPages;

const view = (page: Page) => page.locator('[data-slot="order"]:not([aria-busy]):visible');
const cancelButton = (page: Page, number: string) =>
  view(page).getByRole("button", { name: account.cancelOrderLabel.replace("{number}", number) });

test.describe.configure({ mode: "serial" });
test.setTimeout(ORDER_CANCELLATION_TTL_MS + 120_000);

test("a customer cancels an unshipped order with one of the store's reasons", async ({ page }) => {
  const email = uniqueEmail("cancel");
  await register(page, email);
  const number = await fixtures.placeOrder(email, false);

  // No check that the button is absent before the switch: another run in a parallel worktree may
  // hold the switch, or a stopped run left it on until it lapses (the review of #534); an order
  // Magento does not offer to cancel is the next test's and `fixture-origin/order-cancel.spec.ts`'s.
  await withOrderCancellation(async () => {
    await page.goto(`/account/orders/${number}`);
    await cancelButton(page, number).click();
    const dialog = page.getByRole("dialog", {
      name: account.cancelOrderTitle.replace("{number}", number),
    });
    const reasons = dialog.getByRole("radio");
    // Magento's default reasons (`sales/cancellation/reasons`), at least one.
    await expect(reasons.first()).toBeVisible();
    // The radio is visually hidden (the drawn dot is the control): its label chooses it.
    await dialog.locator('[data-slot="cancel-reason"]').first().click();
    await expect(reasons.first()).toBeChecked();
    await dialog.getByRole("button", { name: account.cancelOrderSend }).click();

    await expect(page).toHaveURL(new RegExp(`/account/orders/${number}\\?cancel=sent$`));
    await expect(view(page).getByRole("status")).toHaveText(pages.orderCancelDone);
    await expect(view(page).locator('[data-slot="order-status"]')).toHaveText("Canceled");
    await expect(cancelButton(page, number)).toHaveCount(0);
  });

  // The order list reads Magento's status too.
  await page.goto("/account/orders");
  const row = page
    .locator('main[data-template="account"]:visible [data-slot="order-row"]')
    .filter({ hasText: number });
  await expect(row.locator('[data-slot="order-status"]')).toHaveText("Canceled");
});

test("a paid, unshipped order is canceled by Magento's refund, and the page says so", async ({
  page,
}) => {
  const email = uniqueEmail("refund");
  await register(page, email);
  const number = await fixtures.placeOrder(email, false, true);
  await withOrderCancellation(async () => {
    await page.goto(`/account/orders/${number}`);
    await cancelButton(page, number).click();
    const dialog = page.getByRole("dialog", {
      name: account.cancelOrderTitle.replace("{number}", number),
    });
    await dialog.locator('[data-slot="cancel-reason"]').first().click();
    await dialog.getByRole("button", { name: account.cancelOrderSend }).click();

    // Magento refunds a paid order (offline for Check / Money order) rather than cancelling its
    // items: whichever it did, the page confirms from the order Magento now gives.
    await expect(page).toHaveURL(new RegExp(`/account/orders/${number}\\?cancel=sent$`));
    await expect(view(page).getByRole("status")).toHaveText(pages.orderCancelDone);
    await expect(cancelButton(page, number)).toHaveCount(0);
  });
});

test("a shipped order offers no cancellation, even with cancellation on", async ({ page }) => {
  const email = uniqueEmail("shipped");
  await register(page, email);
  const number = await fixtures.placeOrder(email);
  await withOrderCancellation(async () => {
    await page.goto(`/account/orders/${number}`);
    await expect(
      view(page).getByRole("button", { name: account.reorderLabel.replace("{number}", number) }),
    ).toBeVisible();
    await expect(cancelButton(page, number)).toHaveCount(0);
  });
});
