import { expect, test } from "@playwright/test";
import type { APIRequestContext, Page } from "@playwright/test";

import { RESUME_MARKER } from "../support/static-shell-html";

// The category's frame and the product's section are written in place in the static shell (#553,
// D-193): the document as served, cut where the request-time render starts, shows them with
// JavaScript off. No segment is moved into place here, unlike `loadStaticShell`: React writes a
// completed boundary over 500 bytes out of place, hidden until a batched script reveals it, so
// content that only shows once moved is not painted in the first frame (#564).

test.use({ javaScriptEnabled: false });

/** The prelude of `path`'s document, as served, loaded into `page` at its own URL. */
async function loadPrelude(page: Page, request: APIRequestContext, path: string) {
  expect((await request.get(path)).status()).toBe(200);
  const response = await request.get(path);
  expect(response.status()).toBe(200);
  expect(response.headers()["x-nextjs-postponed"]).toBe("1");
  const document = await response.text();
  const cut = document.indexOf(RESUME_MARKER);
  expect(cut).toBeGreaterThan(0);
  const prelude = document.slice(0, cut);
  await page.route(
    (url) => url.pathname + url.search === path,
    (route) => route.fulfill({ status: 200, contentType: "text/html", body: prelude }),
  );
  await page.goto(path);
  return prelude;
}

test("a category's header and CMS block are in place in its first bytes", async ({
  page,
  request,
}) => {
  await loadPrelude(page, request, "/e2e");
  const main = page.locator('main[data-template="category"]');
  await expect(main.getByRole("heading", { level: 1, name: "E2E fixtures" })).toBeVisible();
  const block = main.locator('[data-slot="category-block"]');
  await expect(block).toHaveAttribute("data-identifier", "e2e-category-block");
  await expect(block.getByRole("heading", { level: 2, name: "E2E category block" })).toBeVisible();
  await expect(main.locator('[data-slot="listing-toolbar"]')).toBeVisible();
});

test("a category whose block leads with an image has it in place, with its preload", async ({
  page,
  request,
}) => {
  await loadPrelude(page, request, "/sale");
  const block = page.locator('main[data-template="category"] [data-slot="category-block"]');
  await expect(block).toBeVisible();
  await expect(block.locator("img").first()).toBeVisible();
  await expect(page.locator('link[rel="preload"][as="image"]')).toHaveCount(1);
});

test("a product's section and its content block are in place in its first bytes", async ({
  page,
  request,
}) => {
  await loadPrelude(page, request, "/e2e-virtual");
  const product = page.locator('main[data-template="product"] [data-slot="product"]');
  await expect(product).toBeVisible();
  await expect(product.getByRole("heading", { level: 1 })).toBeVisible();
  const block = page.locator('[data-slot="product-content-block"]');
  await expect(block).toHaveAttribute("data-identifier", "e2e-product-block");
  await expect(
    block.getByRole("heading", { level: 2, name: "E2E product content block" }),
  ).toBeVisible();
});
