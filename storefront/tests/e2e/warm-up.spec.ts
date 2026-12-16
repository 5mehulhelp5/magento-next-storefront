import { instant } from "@next/playwright";
import { expect, test } from "@playwright/test";

import { readStaticShell } from "./support/static-shell";

// The warm-up (spec 01, section 6; D-080, #553): generateStaticParams lists the menu's categories and
// the products in the first row of each first (then every other category and product), so after a deploy their first request is served from the
// build's prerender, and a category page's full prefetch of a first-row card carries the product
// (#153). Nothing is requested first: an unlisted URL would answer its first request with the
// route's generic App Shell. Sale is a menu category of the demo catalogue (Shubo_SampleCatalog)
// that no other test opens.

const CATEGORY = "/sale";

// Each test uses its own card of the first row: a request for a URL warms it for the next test.

/** The first product card's link in a document. */
function firstCardHref(html: string): string {
  const card = html.indexOf('data-slot="product-card"');
  expect(card, "the category's static shell holds product cards").toBeGreaterThan(-1);
  const href = /<a[^>]* href="(\/[^"?#]+)"/.exec(html.slice(card))?.[1];
  expect(href, "the first card links to its product").toBeDefined();
  return href!;
}

test("a menu category and its first-row products are prerendered", async ({ request }) => {
  const category = await readStaticShell(request, CATEGORY);
  const product = await readStaticShell(request, firstCardHref(category.html));
  expect(product.html).toMatch(/<main[^>]*data-template="product"/);
  expect(product.html).toContain("<h1");
});

test("a first-row card's full prefetch carries its product (#153)", async ({ page }) => {
  const prefetched = new Set<string>();
  page.on("response", (response) => {
    const segment = response.request().headers()["next-router-segment-prefetch"] ?? "";
    if (segment.endsWith("/__PAGE__")) prefetched.add(new URL(response.url()).pathname);
  });
  await page.goto(CATEGORY);
  const card = page.locator('[data-slot="product-card"]').nth(1).getByRole("link");
  const href = await card.getAttribute("href");
  const name = (await card.textContent())?.trim() ?? "";
  expect(href).toMatch(/^\//);
  // A link prefetches once in view; Sale's CMS block (P3-9) puts the grid below the fold.
  await card.scrollIntoViewIfNeeded();
  await expect.poll(() => prefetched.has(href!)).toBe(true);

  await instant(page, async () => {
    await card.dispatchEvent("click");
    await page.waitForURL((url) => url.pathname === href);
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  });
});
