import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { loadStaticShell } from "./support/static-shell";

// The 404 and error pages of #232 (canvas page "Search and errors"; spec 02 section 8): the 404 keeps
// the shop's header and footer and offers search and the menu's top categories; an error keeps the
// header and footer, and a failed region shows its own error and retry while the rest stays. Both
// projects: the categories are the demo catalogue's menu (Shubo_SampleCatalog), as in header.spec.ts.

// Magento's route lookup answers null for it (recorded for the fixture origin, as root-files.spec.ts).
const UNKNOWN = "/e2e-no-such-page";

async function expectChrome(page: Page) {
  const header = page.locator('header[data-slot="header"]');
  await expect(header.getByRole("navigation", { name: en.header.navigation })).toBeVisible();
  await expect(header.getByRole("link", { name: en.header.cart })).toBeVisible();
  const footer = page.locator('footer[data-slot="footer"]');
  await expect(
    footer.getByRole("navigation", { name: en.footer.categories }).getByRole("link", {
      name: "Accessories",
    }),
  ).toBeVisible();
}

async function expectSearch(page: Page) {
  const main = page.locator('main[data-template="not-found"]');
  await expect(main.getByRole("heading", { level: 1, name: en.notFound.title })).toBeVisible();
  const search = main.getByRole("search");
  await expect(search.getByRole("searchbox", { name: en.search.label })).toBeVisible();
  await expect(search).toHaveAttribute("action", "/search");
  await expect(search.getByRole("button", { name: en.search.submit })).toBeVisible();
  return main;
}

async function expectNotFoundBody(page: Page) {
  const main = await expectSearch(page);
  await expect(main.getByText(en.notFound.status, { exact: true })).toBeVisible();
  const categories = main.getByRole("navigation", { name: en.notFound.categories });
  for (const [name, href] of [
    ["Women", "/women"],
    ["Accessories", "/accessories"],
    ["Sale", "/sale"],
  ]) {
    await expect(categories.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  }
  // Menu children and categories outside the menu are not offered.
  await expect(categories.getByText("Clothing")).toHaveCount(0);
  await expect(categories.getByText("Collections")).toHaveCount(0);
}

test.describe("the 404 page", () => {
  test("an unknown URL is a 404 with the header, search, the top categories and the footer", async ({
    page,
  }) => {
    const response = await page.goto(UNKNOWN);
    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle(new RegExp(en.notFound.title));
    await expectChrome(page);
    await expectNotFoundBody(page);
  });

  test("the search field is 16 px on phones (iOS focus zoom) and the board's 14 px from md", async ({
    page,
  }) => {
    for (const [width, fontSize] of [
      [390, "16px"],
      [1280, "14px"],
    ] as const) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(UNKNOWN);
      const field = page.locator('main[data-template="not-found"] [data-slot="input"]');
      expect(await field.evaluate((input) => getComputedStyle(input).fontSize)).toBe(fontSize);
      expect((await field.boundingBox())?.height).toBe(36);
    }
  });

  test.describe("static shell", () => {
    test.use({ javaScriptEnabled: false });

    // global-not-found.tsx is prerendered with one request-time part, the cart badge's count
    // (#238, D-111): the same shell for every unknown URL, with the menu from the build's cached
    // read, and the badge's placeholder.
    test("the 404 page's first HTML holds all of it, with a 404 status", async ({
      page,
      request,
    }) => {
      await loadStaticShell(page, request, UNKNOWN, { status: 404, postponed: true });
      await expect(page.locator('[data-slot="cart-count"]')).toHaveClass(/bg-muted/);
      await expectChrome(page);
      await expectNotFoundBody(page);
    });
  });

  // The route boundary is lighter (it is rendered into every shop route): the heading and the
  // search box, no status figure (the first response can be a 200) and no category list (the footer
  // has the categories).
  test("notFound() inside a shop page shows the heading and search inside the shop's layout", async ({
    page,
  }) => {
    await page.goto("/default/e2e/page-not-found.test");
    await expectChrome(page);
    const main = await expectSearch(page);
    await expect(main.getByText(en.notFound.status, { exact: true })).toHaveCount(0);
    await expect(main.getByRole("navigation")).toHaveCount(0);
  });
});

test.describe("errors", () => {
  test("a failed region shows its own error and retry; the rest of the page stays", async ({
    page,
  }) => {
    await page.goto("/default/e2e/holes.test");
    await expectChrome(page);
    await expect(page.getByRole("heading", { level: 1, name: "Holes" })).toBeVisible();
    for (const [region, message] of [
      ["unavailable", en.unavailable.region],
      ["cached-unavailable", en.unavailable.region],
      ["broken", en.error.region],
    ] as const) {
      const failed = page.getByTestId(region).locator("[data-region-error]");
      await expect(failed).toContainText(message);
      await expect(failed.getByRole("button", { name: en.error.retry })).toBeVisible();
    }
    await expect(page.getByTestId("fine")).toBeVisible();
    // A retry renders the region again: the fixture fails again, and only that region shows it.
    await page.getByTestId("broken").getByRole("button", { name: en.error.retry }).click();
    await expect(page.getByTestId("broken")).toContainText(en.error.region);
    await expect(page.getByTestId("fine")).toBeVisible();
  });

  test("an error outside every region keeps the header and footer, with a retry and a way home", async ({
    page,
  }) => {
    await page.goto("/default/e2e/page-error.test");
    await expectChrome(page);
    const main = page.locator('main[data-template="error"]');
    await expect(main.getByRole("heading", { level: 1, name: en.error.title })).toBeVisible();
    await expect(main.getByRole("button", { name: en.error.retry })).toBeVisible();
    await expect(main.getByRole("link", { name: en.error.home })).toHaveAttribute("href", "/");
  });

  test("the error page renders what the design test checks on error-board.test (DS-10)", async ({
    page,
  }) => {
    const read = () =>
      page.locator('main[data-template="error"]').evaluate((main) => ({
        frame: main.className,
        message: main.firstElementChild?.outerHTML,
      }));
    await page.goto("/default/e2e/page-error.test");
    await expect(page.locator('[data-slot="status-label"]')).toHaveText(en.error.label);
    const real = await read();
    await page.goto("/default/e2e/error-board.test");
    await expect(page.locator("[data-region-error]")).toContainText(en.error.region);
    expect(await read()).toEqual(real);
  });
});
