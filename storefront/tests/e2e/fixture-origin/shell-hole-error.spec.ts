import { expect, test } from "@playwright/test";

import { injectError, removeInjection, requestCount } from "../support/fixture-origin";
import { productTagOf, revalidateTags } from "../support/revalidate";
import { readStaticShell } from "../support/static-shell";

// #189, against `next build && next start` with the fixture origin: a hole of the product page's
// static shell whose cached read answers errors[] while the page is rendered again. Before #189 that
// render failed and every later request (and a crawler's blocking render) answered 500. The warm-up
// builds every product page in advance (#553, D-198), so the case arises when a built page is
// refreshed: the test invalidates the product's tag through the signed webhook, as a save in Magento
// would, with the hole's read failing, and the refreshed page must answer 200 with that region's
// error. Each test uses its own fixture product, one that no other test opens or shows.

const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

const CASES = [
  { hole: "rails", path: "/e2e-page-29", name: "E2E Paging 29", operation: "ProductRails" },
  { hole: "price", path: "/e2e-page-31", name: "E2E Paging 31", operation: "ProductPrices" },
] as const;

for (const { hole, path, name, operation } of CASES) {
  test(`the product page answers 200 while its ${hole} hole's read fails`, async ({
    page,
    request,
  }) => {
    const sku = name.replace("E2E Paging ", "E2E-PAGE-");
    const variables = { sku };
    // The origin's counts are never reset, and the build read this product's holes: count from here.
    const before = await requestCount(operation, variables);
    await injectError(operation, variables, 100);
    try {
      // The product's own tag is on both holes' entries (lib/catalog/server.ts).
      await revalidateTags(request, [productTagOf(sku)]);
      for (let i = 0; i < 4; i++) expect((await request.get(path)).status()).toBe(200);
      // The refresh's read really reached the origin, so the hole really failed.
      await expect.poll(() => requestCount(operation, variables)).toBeGreaterThan(before);
      const bot = await request.get(path, { headers: { "user-agent": GOOGLEBOT } });
      expect(bot.status()).toBe(200);

      // The shell has the product; the failing hole is left to request time.
      const shell = await readStaticShell(request, path);
      expect(shell.html).toContain(name);

      // The 200s above may all be the stale page's: this one is the refreshed page's, with the error.
      await expect(async () => {
        const response = await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
        await expect(page.locator('[data-region-error="error"]')).toBeVisible({ timeout: 1000 });
        expect(response?.status()).toBe(200);
      }).toPass({ timeout: 15_000 });
    } finally {
      await removeInjection(operation, variables);
    }
  });
}
