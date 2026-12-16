import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";
import { hydrated } from "./support/hydration";

// The listing as the canvas's Category boards draw it (#225): the card's attributes (the demo lists
// material and fit, D-091), the facets as disclosures with colour swatches, and the drawer's footer. The demo catalogue's `/women` (Shubo_SampleCatalog)
// for the cards and the long colour facet; `/e2e/paging` of Shubo_E2eFixtures (50 products, 25 Black,
// 25 White) for the drawer's counts.

const CATEGORY = "/e2e/paging";
const grid = (page: Page) =>
  page
    .locator('main[data-template="category"] [data-slot="product-grid"]')
    .filter({ visible: true });
const card = (page: Page, sku: string) =>
  grid(page).locator(`[data-slot="product-card"][data-sku="${sku}"]`);
const count = (template: string, n: number) => template.replace("{count}", String(n));
const chips = (page: Page) => page.locator('[data-slot="filter-chip"]').filter({ visible: true });

/** Waits until no request has started or ended for a second, so the recordings hold every prefetch. */
function trackRequests(page: Page) {
  let last = Date.now();
  const touch = () => {
    last = Date.now();
  };
  page.on("request", touch);
  page.on("requestfinished", touch);
  page.on("requestfailed", touch);
  return async () => {
    await expect.poll(() => Date.now() - last >= 1000, { timeout: 15_000 }).toBe(true);
  };
}

test("a card shows the attributes Magento lists for it, and no stock", async ({ page }) => {
  const settled = trackRequests(page);
  await page.goto("/women");
  const details = (sku: string) => card(page, sku).locator('[data-slot="product-card-details"]');
  await expect(details("W-TRS-04")).toHaveText("Linen · Relaxed");
  // Shoes have a material and no fit; the bundle has neither, so it shows no line.
  await expect(details("W-SHO-01")).toHaveText("Leather");
  await expect(details("W-BND-01")).toHaveCount(0);
  // Listings are cached and public; stock is read at request time, so no card names it.
  await expect(grid(page)).not.toContainText(/in stock|out of stock|sold out|only \d+ left/i);
  // Colour swatches as dots: an image swatch (tartan) too, never sizes as text.
  const tartan = card(page, "W-TRS-07").getByRole("list", { name: "Colour" });
  await expect(tartan.getByRole("listitem")).toHaveCount(1);
  await expect(tartan.getByRole("img")).toHaveCount(0);
  await expect(tartan.locator("img")).toHaveCount(1);
  await settled();
});

test("the first five facets start open and a long one folds after eight options", async ({
  page,
}) => {
  const settled = trackRequests(page);
  await page.goto("/women");
  const facets = page.locator('aside [data-slot="filter-panel"] > details[data-facet]');
  // The panel is a hole of its own (the store config formats prices): wait for it.
  await expect(page.locator('aside [data-facet="color"]')).toBeVisible();
  const open = await facets.evaluateAll((all) =>
    all.map((facet) => (facet as HTMLDetailsElement).open),
  );
  expect(open.slice(0, 5)).toEqual([true, true, true, true, true]);
  expect(open.slice(5).every((value) => !value)).toBe(true);
  const colour = page.locator('aside [data-facet="color"]');
  const options = colour.locator('[data-slot="filter-option"]').filter({ visible: true });
  await expect(options).toHaveCount(8);
  const total = await colour.locator('[data-slot="filter-option"]').count();
  const more = colour.locator('[data-slot="facet-more"] > summary');
  await expect(more).toHaveText(count(en.listing.facetMore, total - 8), { useInnerText: true });
  await more.click();
  await expect(options).toHaveCount(total);
  await expect(more).toHaveText(en.listing.facetLess, { useInnerText: true });
  await settled();
});

test("colour options show their swatch beside the name, and other facets none", async ({
  page,
}) => {
  const settled = trackRequests(page);
  await page.goto("/women");
  const colour = page.locator('aside [data-facet="color"]');
  await expect(colour).toBeVisible();
  const black = colour.getByRole("link", { name: /^Black\b/ });
  await expect(black.locator('[data-slot="facet-swatch"]')).toHaveCSS(
    "background-color",
    "rgb(28, 28, 28)",
  );
  // Tartan is an image swatch: its thumbnail through the image loader.
  // It is past the eighth colour, in the folded list.
  const tartan = colour.getByRole("link", { name: /^Tartan\b/, includeHidden: true });
  await expect(tartan.locator("img")).toHaveCount(1);
  // Sizes are text swatches and the price ranges have none: no dot.
  await expect(page.locator('aside [data-facet="size"] [data-slot="facet-swatch"]')).toHaveCount(0);
  await expect(page.locator('aside [data-facet="price"] [data-slot="facet-swatch"]')).toHaveCount(
    0,
  );
  await settled();
});

test("a facet the shopper opened stays open while a filter in it is chosen and removed", async ({
  page,
}) => {
  const settled = trackRequests(page);
  await page.goto("/women");
  const panel = page.locator('aside [data-slot="filter-panel"]');
  await expect(panel.locator('[data-facet="color"]')).toBeVisible();
  const isOpen = (locator: ReturnType<Page["locator"]>) =>
    locator.evaluate((details) => (details as HTMLDetailsElement).open);

  // The sixth facet starts closed: open it, choose its first option, then remove it again.
  // By its code: a refined listing leaves out the facets its products lack, so positions change.
  const code = await panel.locator("> details[data-facet]").nth(5).getAttribute("data-facet");
  const sixth = panel.locator(`> details[data-facet="${code}"]`);
  expect(await isOpen(sixth)).toBe(false);
  await sixth.locator("> summary").click();
  // A facet with an active filter keeps the default listing's options, so the first stays first.
  const option = sixth.locator('[data-slot="filter-option"]').first();
  const href = await option.getAttribute("href");
  // A click before hydration follows the plain link: a full page load, which closes the facet.
  await hydrated(option);
  await option.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === href);
  await expect(option).toHaveAttribute("aria-current", "true");
  await option.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === "/women");
  await expect(option).not.toHaveAttribute("aria-current", "true");
  expect(await isOpen(sixth)).toBe(true);

  // The same inside a facet's "Show N more" list.
  const colour = panel.locator('[data-facet="color"]');
  const more = colour.locator('[data-slot="facet-more"]');
  await more.locator("> summary").click();
  const ninth = more.locator('[data-slot="filter-option"]').first();
  const ninthHref = await ninth.getAttribute("href");
  await ninth.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === ninthHref);
  await expect(ninth).toHaveAttribute("aria-current", "true");
  await ninth.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === "/women");
  expect(await isOpen(more)).toBe(true);
  expect(await isOpen(colour)).toBe(true);
  await settled();
});

test.describe("below lg", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the drawer's footer clears the filters and shows Magento's count", async ({ page }) => {
    const settled = trackRequests(page);
    await page.goto(CATEGORY);
    const trigger = page.locator('[data-slot="filter-drawer-trigger"]');
    await trigger.click();
    const drawer = page.getByRole("dialog", { name: en.listing.filters });
    const show = drawer.locator('[data-slot="filter-drawer-show"]');
    const clear = drawer.locator('[data-slot="filter-drawer-clear"]');
    await expect(show).toHaveText(count(en.listing.showResultsOther, 50));
    await expect(clear).toBeDisabled();

    // A tap applies at once; the drawer stays open and its count follows Magento's total.
    await drawer.getByRole("link", { name: /^Black\b/ }).click();
    await expect(page).toHaveURL((url) => url.pathname + url.search === `${CATEGORY}?color=4`);
    await expect(show).toHaveText(count(en.listing.showResultsOther, 25));
    await expect(page.locator('[data-slot="listing-count"]').filter({ visible: true })).toHaveText(
      count(en.listing.countOther, 25),
    );
    await expect(grid(page).locator('[data-slot="product-card"]')).toHaveCount(24);
    await expect(drawer).toBeVisible();

    // "Clear all" goes back to the whole listing and stays in the drawer.
    await clear.click();
    await expect(page).toHaveURL((url) => url.pathname + url.search === CATEGORY);
    await expect(show).toHaveText(count(en.listing.showResultsOther, 50));
    await expect(clear).toBeDisabled();

    // "Show N products" closes the drawer.
    await show.click();
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();
    await settled();
  });
});

// The Category boards' states (DS-7, #249): Women › Clothing refined by Colour: Black, and by
// Trousers & jeans with Lilac, which Magento counts 0. The design tests (`pnpm test:design --page
// category`) compare them with their boards; these check what the boards cannot.
test.describe("the Category boards' states", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const CLOTHING = "/women/clothing";
  const shownCount = (page: Page) =>
    page.locator('main [data-slot="listing-count"]').filter({ visible: true });

  test("the refine view's count in the server HTML is its listing's, with the app's scripts blocked (#241)", async ({
    page,
  }) => {
    await page.route("**/_next/static/**", (route) =>
      route.request().resourceType() === "script" ? route.abort() : route.continue(),
    );
    await page.goto(`${CLOTHING}?color=4`);
    const cards = grid(page).locator('[data-slot="product-card"]');
    await expect(cards).toHaveCount(16);
    await expect(shownCount(page)).toHaveText("16 products");
    // The default view's count, from its static shell.
    await page.goto(CLOTHING);
    await expect(shownCount(page)).toHaveText("46 products");
    await expect(page.locator('[data-slot="listing-range"]').filter({ visible: true })).toHaveText(
      "1–24 of 46",
    );
  });

  test("a chip is removed by keyboard, and the empty state clears every filter", async ({
    page,
  }) => {
    const settled = trackRequests(page);
    await page.goto(`${CLOTHING}?category_uid=OQ%3D%3D&color=22`);
    await expect(shownCount(page)).toHaveText("0 products");
    await expect(page.locator('[data-slot="listing-empty"]')).toHaveText(en.listing.noResults);
    await expect(page.locator('[data-slot="filter-drawer-trigger"]')).toHaveText(
      en.listing.showFiltersCount.replace("{count}", "2"),
    );
    const lilac = page.getByRole("link", {
      name: en.listing.removeFilter.replace("{filter}", "Colour: Lilac"),
    });
    await lilac.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(
      (url) => url.pathname + url.search === `${CLOTHING}?category_uid=OQ%3D%3D`,
    );
    await expect(shownCount(page)).toHaveText("8 products");
    await expect(chips(page)).toHaveText(["Category: Trousers & jeans"]);
    await settled();
  });
});

test.describe("at 320 px", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("a deep breadcrumb stays on one line inside the page, its crumbs cut, not the page widened", async ({
    page,
  }) => {
    const settled = trackRequests(page);
    await page.goto("/women/clothing/trousers-jeans");
    const trail = page.locator('main nav[aria-label="Breadcrumb"]');
    await expect(trail).toBeVisible();
    // One line (18 px), within the 288 px column. Read the box until it holds: the trail can be
    // rendered again between the visibility check and the read, and then has no box (CI, #435).
    await expect(async () => {
      const box = await trail.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeLessThanOrEqual(18);
      expect(box!.x + box!.width).toBeLessThanOrEqual(320 - 16);
    }).toPass({ timeout: 5_000 });
    for (const link of await trail.getByRole("link").all()) {
      const right = await link.evaluate((element) => element.getBoundingClientRect().right);
      expect(right).toBeLessThanOrEqual(320 - 16);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await settled();
  });
});

test("the toolbar's one live region announces the count after a filter, and only then", async ({
  page,
}) => {
  const settled = trackRequests(page);
  await page.goto(CATEGORY);
  const announcer = page.locator('[data-slot="listing-announcer"]').filter({ visible: true });
  await expect(announcer).toHaveCount(1);
  await expect(announcer).toHaveAttribute("aria-live", "polite");
  await expect(announcer).toHaveText("");
  // The same element after the navigation: a region that mounts anew is not announced.
  await announcer.evaluate((element) => {
    (element as HTMLElement & { __kept?: boolean }).__kept = true;
  });
  const panel = page.locator('aside [data-slot="filter-panel"]');
  const black = panel.getByRole("link", { name: /^Black\b/ });
  // A click before hydration follows the plain link: a full page load, whose new region is silent.
  await hydrated(black);
  await black.click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === `${CATEGORY}?color=4`);
  await expect(announcer).toHaveText(count(en.listing.countOther, 25));
  expect(
    await announcer.evaluate((element) => (element as HTMLElement & { __kept?: boolean }).__kept),
  ).toBe(true);
  await settled();
});
