import { expect, test } from "@playwright/test";

import { en } from "@/messages/en";

import { E2E_CMS_PAGE, E2E_HERO_TITLE } from "../support/editor";

// The Phase 1 stub templates (P1-13) at their public URLs, through the proxy, against local
// Magento's demo catalogue (Shubo_SampleCatalog, spec 08 section 7). Replaced in Phases 2–3.

// The home page's <h1> is its leading Hero's title (the CMS home page, P3-9; D-108).
const pages: { path: string; template: string; heading: string; level?: number }[] = [
  { path: "/", template: "home", heading: "The Linen Edit" },
  { path: "/women/clothing/dresses", template: "category", heading: "Dresses" },
  { path: "/women/clothing/dresses?color=1", template: "category", heading: "Dresses" },
  { path: "/linen-wrap-dress", template: "product", heading: "Linen Wrap Dress" },
  { path: `/${E2E_CMS_PAGE}`, template: "cms", heading: E2E_HERO_TITLE },
  { path: "/no-such-page-p1-13", template: "not-found", heading: en.notFound.title },
];

for (const { path, template, heading, level = 1 } of pages) {
  test(`${path} renders the ${template} template`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(template === "not-found" ? 404 : 200);
    await expect(page.locator(`main[data-template="${template}"]`)).toBeVisible();
    await expect(page.getByRole("heading", { level, name: heading })).toBeVisible();
  });
}

test("the product page shows its SKU and Magento's price", async ({ page }) => {
  await page.goto("/linen-wrap-dress");
  await expect(page.getByText("W-DRS-01")).toBeVisible();
  // The shown price, and only one. React streams a boundary that completes later as a hidden copy
  // (`<div hidden id="S:n">`) and reveals it up to 300 ms after the first paint, after `load` too
  // (D-112): here the configurable price's selection boundary, a second "From" price (#504).
  const price = page.locator('[data-slot="product-price"]:visible');
  await expect(price).toHaveCount(1);
  await expect(price).toContainText(en.product.priceFrom);
  await expect(price).toContainText(/\$[\d,]+\.\d{2}/);
});

test("a category URL with listing parameters is served by the refine view", async ({ page }) => {
  await page.goto("/women/clothing/dresses?color=1");
  await expect(page.locator('main[data-template="category"] [data-view="refine"]')).toBeVisible();
  await page.goto("/women/clothing/dresses");
  await expect(page.locator('main[data-template="category"] [data-view="default"]')).toBeVisible();
});
