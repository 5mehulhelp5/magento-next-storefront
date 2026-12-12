import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import {
  PASSWORD,
  expectHardNavigation,
  register,
  signIn,
  signOut,
  uniqueEmail,
} from "../support/account";

// The wishlist (P5-7, spec 05 section 5, D-165) against local Magento: each test registers its own
// customer. A customer keeps a product from the product page's heart, finds it on the wishlist page
// and removes it; a guest's heart keeps the product in the browser, and signing in merges it.

const HEART = { name: en.product.addToWishlist };
const STORAGE_KEY = "sf_wishlist";

const heart = (page: Page) =>
  page.locator('[data-slot="buy-box"]:visible').getByRole("button", HEART);
const items = (page: Page) => page.locator('[data-slot="wishlist-item"]:visible');

async function guestList(page: Page): Promise<string[]> {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "[]") as string[],
    STORAGE_KEY,
  );
}

test("a customer keeps a product from its page, sees it on the wishlist page and removes it", async ({
  page,
}) => {
  await register(page, uniqueEmail("wishlist"));

  await page.goto("/e2e-simple");
  await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  expect(await guestList(page)).toEqual([]);

  // Read again from Magento on a new load.
  await page.reload();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");

  await page.goto("/e2e-config");
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");

  await page.goto("/account/wishlist");
  await expect(items(page)).toHaveCount(2);
  const simple = items(page).filter({ hasText: "E2E Simple" });
  await expect(simple.getByRole("button", { name: en.product.addToCart })).toBeVisible();
  const config = page.locator('[data-slot="wishlist-item"][data-sku="E2E-CONFIG"]:visible');
  await expect(
    config.getByRole("link", { name: en.accountPages.wishlistChooseOptions }),
  ).toHaveAttribute("href", "/e2e-config");

  await simple.getByRole("button", { name: en.product.addToCart }).click();
  await expect(
    page.locator('[data-slot="cart-line"]').filter({ hasText: "E2E Simple" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  const remove = (name: string) => en.account.wishlistRemoveLabel.replace("{name}", name);
  await simple.getByRole("button", { name: remove("E2E Simple") }).click();
  await expect(items(page)).toHaveCount(1);
  await config.getByRole("button", { name: remove("E2E Configurable") }).click();
  await expect(page.locator('[data-slot="wishlist-empty"]:visible')).toContainText(
    en.accountPages.wishlistEmptyTitle,
  );

  // Pressed again, the heart takes the product out.
  await page.goto("/e2e-simple");
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
  await page.goto("/account/wishlist");
  await expect(page.locator('[data-slot="wishlist-empty"]:visible')).toBeVisible();
});

test("a guest's wishlist is kept in the browser and merged on sign-in", async ({ page }) => {
  const email = uniqueEmail("wishlist-guest");
  await register(page, email);
  await signOut(page);

  await page.goto("/e2e-simple");
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await page.goto("/e2e-virtual");
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  expect(await guestList(page)).toEqual(["E2E-SIMPLE", "E2E-VIRTUAL"]);

  // A guest's heart survives a reload, and pressed again it lets the product go.
  await page.reload();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
  expect(await guestList(page)).toEqual(["E2E-SIMPLE"]);

  await page.goto("/sign-in");
  await expectHardNavigation(page, () => signIn(page, email, PASSWORD), /\/account$/);
  expect(await guestList(page)).toEqual([]);

  await page.goto("/account/wishlist");
  await expect(items(page)).toHaveCount(1);
  await expect(items(page)).toContainText("E2E Simple");

  await page.goto("/e2e-simple");
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
});

test("the wishlist page is a request-time page, private to the customer", async ({ page }) => {
  await register(page, uniqueEmail("wishlist-cache"));
  const response = await page.goto("/account/wishlist");
  const cacheControl = response?.headers()["cache-control"] ?? "";
  expect(cacheControl).toContain("private");
  expect(cacheControl).toContain("no-store");
});
