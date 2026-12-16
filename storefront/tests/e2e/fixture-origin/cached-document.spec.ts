import { expect, test } from "@playwright/test";

import { injectError, requestCount } from "../support/fixture-origin";

// Spec 01 check 2, against `next build && next start` with the fixture origin: a cached document is
// not requested again for the next page load, and a response with errors[] is not cached. Product
// pages are built in advance since the warm-up lists every product (#553, D-198), so their own
// render reads nothing on a request; the test page `cached-document.test` reads the same cached
// `getProduct` at request time instead. The build reads every listed product, so the first test
// counts only what a second load adds, and the second uses a URL key no product has, which the build
// never reads.

const PAGE = "/default/e2e/cached-document.test";

test("requesting the same page twice asks the origin once for its cached document", async ({
  page,
}) => {
  const variables = { urlKey: "e2e-page-47" };
  await page.goto(`${PAGE}?key=e2e-page-47`);
  await expect(page.locator('[data-state="found"]')).toHaveText("E2E Paging 47");
  const afterFirst = await requestCount("Product", variables);
  await page.goto(`${PAGE}?key=e2e-page-47`);
  await expect(page.locator('[data-state="found"]')).toHaveText("E2E Paging 47");
  expect(await requestCount("Product", variables)).toBe(afterFirst);

  // The proxy's route cache: one `route` request for two loads of the product's own URL (spec 02
  // section 6; #129). The proxy resolves the URL on each request, built in advance or not.
  await page.goto("/e2e-page-47");
  await expect(page.getByRole("heading", { level: 1, name: "E2E Paging 47" })).toBeVisible();
  await page.goto("/e2e-page-47");
  await expect(page.getByRole("heading", { level: 1, name: "E2E Paging 47" })).toBeVisible();
  expect(await requestCount("Route", { url: "e2e-page-47" })).toBe(1);
});

test("a response with errors[] is requested again on the next page load", async ({ page }) => {
  const variables = { urlKey: "e2e-cached-document-none" };
  await injectError("Product", variables);
  await page.goto(`${PAGE}?key=e2e-cached-document-none`);
  await expect(page.locator('[data-state="failed"]')).toHaveCount(1);
  const afterError = await requestCount("Product", variables);
  expect(afterError).toBeGreaterThanOrEqual(1);

  await page.goto(`${PAGE}?key=e2e-cached-document-none`);
  await expect(page.locator('[data-state="none"]')).toHaveCount(1);
  expect(await requestCount("Product", variables)).toBe(afterError + 1);
});
