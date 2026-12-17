import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { hydrated } from "../support/hydration";
import { fixtures } from "../support/magento";

// The contact step against local Magento (P6-13's done-when, spec 06 section 2): a guest enters an
// e-mail address and goes on, and a reload keeps it, because it lives on the Magento quote, not in
// the page. Each test starts with no cookie, so each has its own guest cart.

test.beforeAll(async () => {
  await fixtures.reset();
});

const emailField = (page: Page) =>
  page.locator('[data-slot="checkout-contact"]').getByRole("textbox", { name: en.checkout.email });

test("a guest's e-mail address is kept on the quote across a reload", async ({ page }) => {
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
  await hydrated(emailField(page));
  await expect(emailField(page)).toHaveValue("");

  const email = `e2e-checkout-${Date.now()}@example.com`;
  await emailField(page).fill(email);
  const saved = page.waitForResponse(
    (response) => response.request().method() === "POST" && response.url().endsWith("/checkout"),
  );
  await page.getByRole("button", { name: en.checkout.continue }).click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByRole("button", { name: en.checkout.continue })).toBeEnabled();
  await expect(page.locator('[data-slot="checkout-contact"] [role="alert"]')).toHaveCount(0);

  await page.reload();
  await expect(emailField(page)).toHaveValue(email);
});
