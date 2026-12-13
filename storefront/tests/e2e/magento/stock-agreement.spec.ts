import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";
import config from "@/next.config";

import { fixtures } from "../support/magento";

// #550 (D-183): the product page's stock badge and the cart line agree, against local Magento.
// - A product on backorder (E2E-BACKORDER: quantity 0, backorders allowed) is "In stock" on its page,
//   and its cart line carries no message: Magento sells it and its quote has no error. Before #550
//   the line showed Magento's `not_available_message`, "Not enough items for sale", which Magento
//   2.4.9 computes from the legacy quantity alone.
// - A product sold out after it went into the cart: the cart line shows Magento's error at once (the
//   cart is never cached), and the page's badge says sold out within the `stock` profile's `expire`
//   (spec 01 section 3.1), the longest a stale badge can live without a webhook. The test server is
//   never the cache bridge's target (as in `stock.spec.ts`), so this measures the lifetime alone.
// E2E-PAGE-47 is a product no other browser test opens, so no other test sees it sold out.

const stock = config("phase-test").cacheLife?.stock;
if (!stock?.expire) throw new Error("next.config.ts has no stock profile");
const EXPIRE_MS = stock.expire * 1000;

const SOLD_LATER = { sku: "E2E-PAGE-47", path: "/e2e-page-47" };

test.beforeAll(async () => {
  await fixtures.reset();
});

// The fallback's box and the streamed one are both in the document until React swaps them.
const buyBox = (page: Page) =>
  page.locator('[data-slot="buy-box"]:visible:not([data-stock="unknown"])');
const lines = (page: Page) => page.locator('[data-slot="cart-line"]');

/** Adds the product at `path` from its buy box, once stock is read, and waits for Magento's answer. */
async function addFromProductPage(page: Page, path: string) {
  await page.goto(path);
  await expect(buyBox(page)).toHaveAttribute("data-stock", "in-stock");
  await expect(buyBox(page).locator('[data-slot="stock-status"]')).toHaveText(en.product.inStock);
  const button = page.locator('[data-slot="add-to-cart"]:visible');
  await expect(button).toBeEnabled();
  await button.click();
  const drawer = page.locator('[data-slot="cart-drawer"]');
  await expect(drawer.locator('[data-slot="cart-announcement"]')).toBeVisible();
  return drawer;
}

/** The buy box's stock state after a reload, or "region-error" when the hole failed. */
async function stockState(page: Page): Promise<string | null> {
  await page.reload();
  const box = buyBox(page);
  const failed = page.locator("[data-region-error]");
  await expect(box.or(failed).first()).toBeVisible({ timeout: 15_000 });
  return (await box.isVisible()) ? box.getAttribute("data-stock") : "region-error";
}

test("a product on backorder is in stock on its page and in the cart", async ({ page }) => {
  const drawer = await addFromProductPage(page, "/e2e-backorder");
  await expect(drawer.locator('[data-slot="cart-announcement"]')).toHaveText(
    en.cart.added.replace("{product}", "E2E Backorder"),
  );
  await expect(drawer.locator('[data-slot="cart-line"]').getByRole("alert")).toHaveCount(0);

  await page.goto("/cart");
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page).first().getByRole("alert")).toHaveCount(0);
  await expect(page.locator('[data-slot="cart-attention"]')).toHaveCount(0);
  await page.reload();
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page).first().getByRole("alert")).toHaveCount(0);
});

test("a product sold out after it was added: the cart says so at once, its page within the stock lifetime", async ({
  page,
}, testInfo) => {
  test.setTimeout(EXPIRE_MS + 90_000);
  await fixtures.setStock(SOLD_LATER.sku, 100);
  try {
    await addFromProductPage(page, SOLD_LATER.path);

    expect((await fixtures.setStock(SOLD_LATER.sku, 0)).is_in_stock).toBe(false);
    const changed = Date.now();

    // The cart is read from Magento on every request: its line carries Magento's own error now,
    // and the cart page holds checkout with its notice.
    await page.goto("/cart");
    await expect(lines(page)).toHaveCount(1);
    await expect(lines(page).first().getByRole("alert")).not.toHaveText("");
    await expect(page.locator('[data-slot="cart-attention"]')).toHaveText(en.cart.attention);

    // The page's badge follows within `expire` of the change.
    await page.goto(SOLD_LATER.path);
    await expect
      .poll(() => stockState(page), {
        timeout: EXPIRE_MS - (Date.now() - changed),
        intervals: [2_000],
      })
      .toBe("sold-out");
    const seconds = Math.round((Date.now() - changed) / 1000);
    testInfo.annotations.push({
      type: "stock",
      description: `page sold out ${seconds} s after the change (expire ${stock.expire} s)`,
    });
    await expect(buyBox(page).locator('[data-slot="stock-status"]')).toHaveText(en.product.soldOut);
  } finally {
    await fixtures.setStock(SOLD_LATER.sku, 100);
  }
});
