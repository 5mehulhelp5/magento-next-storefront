import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { BOARD_ADDRESS, contactForm, fillAddress, fillGuestStep } from "./checkout";
import { hydrated } from "./hydration";

// Placing an order through the checkout against local Magento (P6-7, #69): a product in the cart,
// steps 1 and 2 done, a method chosen with its terms ticked, and the confirmation's number. Shared by
// the placement and the guest order specs (P6-9).

export const paymentStep = (page: Page) =>
  page.locator('[data-slot="checkout-step"][data-step="payment"]');
export const placeButton = (page: Page) => page.locator('[data-slot="checkout-place-order"]');

/** A product in the cart, and the checkout open. */
export async function checkoutWithAProduct(page: Page) {
  await page.goto("/e2e-simple");
  const add = page.locator('[data-slot="add-to-cart"]:visible');
  await expect(add).toBeEnabled();
  await add.click();
  await expect(
    page.locator('[data-slot="cart-drawer"] [data-slot="cart-announcement"]'),
  ).toBeVisible();
  await page.goto("/checkout");
}

/** Steps 1 and 2 done (a guest's e-mail, or a customer's new address), step 3 open. */
export async function toPayment(page: Page, guestEmail: string | null) {
  await checkoutWithAProduct(page);
  const continueButton = page.getByRole("button", { name: en.checkout.continue });
  await hydrated(continueButton);
  if (guestEmail) await fillGuestStep(page, guestEmail);
  else
    await fillAddress(contactForm(page).locator('[data-slot="checkout-address"]'), BOARD_ADDRESS);
  await continueButton.click();
  const delivery = page.locator('[data-slot="checkout-step"][data-step="delivery"]');
  await expect(delivery.getByRole("radio", { name: /Flat rate/ })).toBeChecked();
  await delivery.getByRole("button", { name: en.checkout.continuePayment }).click();
  await expect(paymentStep(page)).toHaveAttribute("data-state", "open");
  await expect(paymentStep(page).getByRole("heading", { level: 2 })).toBeFocused();
}

/** Chooses the method and ticks every agreement Magento lists. */
export async function choose(page: Page, method: string) {
  const step = paymentStep(page);
  await step.getByRole("radio", { name: new RegExp(method) }).check({ force: true });
  const agreements = step.locator('[data-slot="checkout-agreements"]').getByRole("checkbox");
  for (const agreement of await agreements.all()) await agreement.check({ force: true });
}

/** The confirmation's number, from its address. */
export async function confirmed(page: Page, timeout = 15_000): Promise<string> {
  await page.waitForURL(/\/checkout\/confirmation\/[A-Za-z0-9-]+$/, { timeout });
  const number = new URL(page.url()).pathname.split("/").pop()!;
  await expect(page.locator("main")).toContainText(number);
  return number;
}
