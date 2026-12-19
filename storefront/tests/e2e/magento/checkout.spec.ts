import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { BOARD_ADDRESS, contactForm, fillGuestStep } from "../support/checkout";
import { hydrated } from "../support/hydration";
import { fixtures } from "../support/magento";

// Step 1 against local Magento (P6-13's and P6-5's done-when, spec 06 sections 2 and 3): a guest
// enters an e-mail address and an address and goes on; the step shows done, and a reload keeps it,
// because it lives on the Magento quote, not in the page. Each test starts with no cookie, so each
// has its own guest cart.

test.beforeAll(async () => {
  await fixtures.reset();
});

const emailField = (page: Page) =>
  contactForm(page).getByRole("textbox", { name: en.checkout.email });

async function checkoutWithAProduct(page: Page) {
  await page.goto("/e2e-simple");
  const add = page.locator('[data-slot="add-to-cart"]:visible');
  await expect(add).toBeEnabled();
  await add.click();
  await expect(
    page.locator('[data-slot="cart-drawer"] [data-slot="cart-announcement"]'),
  ).toBeVisible();
  await page.goto("/checkout");
  await expect(page.locator('[data-slot="checkout-step"]')).toHaveCount(3);
  await expect(page.locator('[data-slot="checkout-line"]:visible')).toContainText(["E2E Simple"]);
}

test("a guest's e-mail and address are kept on the quote across a reload", async ({ page }) => {
  await checkoutWithAProduct(page);
  await hydrated(emailField(page));
  await expect(emailField(page)).toHaveValue("");

  const email = `e2e-checkout-${Date.now()}@example.com`;
  await fillGuestStep(page, email);
  await page.getByRole("button", { name: en.checkout.continue }).click();
  const done = page.locator('[data-slot="checkout-contact-done"]');
  await expect(done).toContainText(email);
  await expect(done).toContainText(
    "Anna Berg, 24 Harbour Street, Portland, OR 97204, United States",
  );

  await page.reload();
  await expect(done).toContainText(email);
  const step = page.locator('[data-slot="checkout-step"][data-step="contact"]');
  await hydrated(step.getByRole("button", { name: en.checkout.change }));
  await step.getByRole("button", { name: en.checkout.change }).click();
  await expect(emailField(page)).toHaveValue(email);
  const address = contactForm(page).locator('[data-slot="checkout-address"]');
  await expect(address.getByLabel(en.address.street, { exact: true })).toHaveValue(
    BOARD_ADDRESS.street,
  );
  await expect(address.getByLabel(en.address.state, { exact: true })).toHaveValue("49");
  await expect(contactForm(page).getByLabel(en.checkout.billingSame)).toBeChecked();
});

test("with Magento's own directory data, a US address with no state is refused before it is sent", async ({
  page,
}) => {
  await checkoutWithAProduct(page);
  await hydrated(emailField(page));
  await fillGuestStep(page, `e2e-checkout-state-${Date.now()}@example.com`, {
    ...BOARD_ADDRESS,
    state: null,
  });
  const sent = page.waitForRequest(
    (request) => request.method() === "POST" && request.url().endsWith("/checkout"),
    { timeout: 2_000 },
  );
  await page.getByRole("button", { name: en.checkout.continue }).click();
  await expect(
    contactForm(page).getByText(en.address.stateRequired.replace("{country}", "United States")),
  ).toBeVisible();
  await expect(sent).rejects.toThrow();
});
