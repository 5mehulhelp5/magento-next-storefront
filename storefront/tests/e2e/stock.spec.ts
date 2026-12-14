import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";

import { en } from "@/messages/en";
import config from "@/next.config";

import { injectData, removeInjection } from "./support/fixture-origin";
import { fixtures } from "./support/magento";

// Spec 03 check 5 (P2-6): with stock at zero in Magento, the buy button is disabled within the
// `stock` lifetime, without any cache invalidation arriving. In both projects:
// - "magento": the stock is set through Shubo_E2eFixtures' control route. The test server is never
//   the cache bridge's target (Shubo_NextCache sends to the local dev server on its own port), and
//   under `next start` the remote cache is the server's own memory, so no webhook reaches this
//   entry; P2-6's verification also ran with the bridge's target turned off.
// - "fixture-origin": the origin answers this product's stock document as sold out from the moment
//   of the change (an injected answer), which is what Magento does after a stock save.
// The product is one no other browser test opens, so parallel tests never see it sold out.

const SKU = "E2E-PAGE-46";
const PATH = "/e2e-page-46";
const STOCK_VARIABLES = { sku: SKU };

const stock = config("phase-test").cacheLife?.stock;
if (!stock?.revalidate || !stock.expire) throw new Error("next.config.ts has no stock profile");
// An entry is never served past `expire`; one older than `revalidate` is served once more while it
// is refetched. Either way the change shows within `expire` of the stock save.
const EXPIRE_MS = stock.expire * 1000;

type StockControl = { soldOut(): Promise<void>; restore(): Promise<void> };

function stockControl(testInfo: TestInfo): StockControl {
  if (testInfo.project.name === "magento") {
    return {
      soldOut: async () => {
        expect((await fixtures.setStock(SKU, 0)).is_in_stock).toBe(false);
      },
      restore: async () => {
        expect((await fixtures.setStock(SKU, 100)).is_in_stock).toBe(true);
      },
    };
  }
  return {
    soldOut: () =>
      injectData(
        "ProductStock",
        STOCK_VARIABLES,
        { products: { items: [soldOutItem()] } },
        // Every request until the test takes it back.
        1000,
      ),
    restore: () => removeInjection("ProductStock", STOCK_VARIABLES),
  };
}

/** The recorded answer's shape with the stock at zero, as Magento answers after the save. */
function soldOutItem() {
  // The uid only feeds the entry's cache tags, so any base64 numeric ID will do.
  return { uid: "OTAw", sku: SKU, stock_status: "OUT_OF_STOCK", only_x_left_in_stock: null };
}

/** The availability the page's `Product` JSON-LD gives (#563), or null without one. */
async function structuredAvailability(page: Page): Promise<string | null> {
  const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
  const product = scripts
    .map((text) => JSON.parse(text) as { "@type"?: string; offers?: { availability?: string } })
    .find((item) => item["@type"] === "Product");
  return product?.offers?.availability ?? null;
}

// The fallback's box and the streamed one are both in the document until React swaps them.
const BUY_BOX = '[data-slot="buy-box"]:visible:not([data-stock="unknown"])';

/**
 * Reloads the page and returns the stock state its buy box shows once stock has been read, or
 * "region-error" when the hole failed, so a failing read ends the test with that instead of a hang.
 */
async function stockState(page: Page): Promise<string | null> {
  await page.reload();
  const box = page.locator(BUY_BOX);
  const failed = page.locator("[data-region-error]");
  await expect(box.or(failed).first()).toBeVisible({ timeout: 15_000 });
  // Another hole's error may be on the page too; only a missing buy box means this one failed.
  return (await box.isVisible()) ? box.getAttribute("data-stock") : "region-error";
}

test("a sold-out product's buy button is disabled within the stock lifetime", async ({
  page,
}, testInfo) => {
  test.setTimeout(EXPIRE_MS + 60_000);
  const control = stockControl(testInfo);
  await control.restore();
  try {
    await page.goto(PATH);
    const box = page.locator(BUY_BOX);
    // One button: "Add to cart" in stock, a disabled "Sold out" when sold out (#243).
    const button = box.locator('[data-slot="add-to-cart"]');
    await expect(box).toHaveAttribute("data-stock", "in-stock");
    await expect(box.locator('[data-slot="stock-status"]')).toHaveText(en.product.inStock);
    await expect(button).toBeEnabled();
    // The whole document has loaded, so the JSON-LD hole is in it: the same response, the same entry.
    expect(await structuredAvailability(page)).toBe("https://schema.org/InStock");

    await control.soldOut();
    const changed = Date.now();

    // Right after the change the page still shows the stock entry read a moment ago: the hole is
    // cached, so what follows tests its lifetime, not a read per request.
    expect(await stockState(page)).toBe("in-stock");

    await expect
      .poll(() => stockState(page), {
        timeout: EXPIRE_MS - (Date.now() - changed),
        intervals: [2_000],
      })
      .toBe("sold-out");
    const seconds = Math.round((Date.now() - changed) / 1000);
    testInfo.annotations.push({
      type: "stock",
      description: `sold out shown ${seconds} s after the change (revalidate ${stock.revalidate} s, expire ${stock.expire} s)`,
    });
    await expect(button).toBeDisabled();
    await expect(button).toHaveText(en.product.soldOut);
    await expect(box.locator('[data-slot="stock-status"]')).toHaveText(en.product.soldOut);
    // The structured data in the response that shows sold out follows the same entry, without a
    // webhook either (#563).
    expect(await structuredAvailability(page)).toBe("https://schema.org/OutOfStock");
  } finally {
    await control.restore();
  }
});
