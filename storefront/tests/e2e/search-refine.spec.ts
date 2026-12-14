import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { hydrated } from "./support/hydration";

// The search's filters, sort and pagination (#187; spec 03, sections 3.2 and 5), in both projects.
// The query "paging" matches the 50 products E2E-PAGE-01..50 of Shubo_E2eFixtures, the odd ones
// White (option 4 is Black, 5 White). Without a sort Magento orders them by relevance, which ties
// here and falls back to the newest first: 50 down to 1.

const SEARCH = "/search?q=paging";
const sku = (n: number) => `E2E-PAGE-${String(n).padStart(2, "0")}`;
const skus = (from: number, to: number, step = 1) =>
  Array.from({ length: Math.floor((from - to) / step) + 1 }, (_, i) => sku(from - i * step));

const main = (page: Page) => page.locator('main[data-template="search"]');
// After a client navigation the router may keep the previous view in a hidden <Activity>.
const grid = (page: Page) =>
  main(page).locator('[data-slot="product-grid"]').filter({ visible: true });
const panel = (page: Page) => main(page).locator('aside [data-slot="filter-panel"]');
const chips = (page: Page) =>
  main(page).locator('[data-slot="filter-chip"]').filter({ visible: true });
const pagination = (page: Page) =>
  main(page).getByRole("navigation", { name: en.listing.pages }).filter({ visible: true });
const box = (page: Page) => main(page).getByRole("searchbox", { name: en.search.label });

/**
 * Waits until no request has started or ended for a second, so the product pages the cards
 * prefetch are recorded (as in `category-refine.spec.ts`).
 */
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

/** Checks the loaded page against its URL: the tiles, the chips and the pagination. */
async function expectResults(
  page: Page,
  expected: {
    url: string;
    skus: readonly string[];
    chips: readonly string[];
    currentPage: number | null;
    pageLinks?: Readonly<Record<string, string>>;
  },
) {
  await expect(page).toHaveURL((url) => url.pathname + url.search === expected.url);
  const cards = grid(page).locator('[data-slot="product-card"]');
  await expect(cards).toHaveCount(expected.skus.length);
  expect(
    await cards.evaluateAll((all) => all.map((card) => card.getAttribute("data-sku"))),
  ).toEqual(expected.skus);
  await expect(chips(page)).toHaveText([...expected.chips]);
  if (expected.currentPage === null) {
    await expect(pagination(page)).toHaveCount(0);
  } else {
    await expect(pagination(page).locator('[aria-current="page"]')).toHaveText(
      String(expected.currentPage),
    );
  }
  for (const [label, href] of Object.entries(expected.pageLinks ?? {})) {
    await expect(pagination(page).getByRole("link", { name: label, exact: true })).toHaveAttribute(
      "href",
      href,
    );
  }
}

const nameDescending = en.listing.sortDescending.replace("{field}", "Product Name");

test.describe("without the app's JavaScript bundle (spec 03 check 2; D-062)", () => {
  test.beforeEach(async ({ page }) => {
    // JavaScript stays on, so React's inline scripts reveal the streamed results; only the app's
    // scripts are aborted.
    await page.route("**/_next/static/**", (route) =>
      route.request().resourceType() === "script" ? route.abort() : route.continue(),
    );
  });

  test("filter, page, sort and chip links are full page loads that keep the query", async ({
    page,
  }) => {
    await page.goto(SEARCH);
    await expectResults(page, {
      url: SEARCH,
      skus: skus(50, 27),
      chips: [],
      currentPage: 1,
      pageLinks: { [en.listing.nextLabel]: `${SEARCH}&p=2` },
    });

    // A panel filter link: rendered by the query's layout from the unrefined search.
    await Promise.all([
      page.waitForEvent("load"),
      panel(page)
        .getByRole("link", { name: /^Black\b/ })
        .click(),
    ]);
    await expectResults(page, {
      url: `${SEARCH}&color=4`,
      skus: skus(50, 4, 2),
      chips: ["Colour: Black"],
      currentPage: 1,
      pageLinks: { [en.listing.nextLabel]: `${SEARCH}&color=4&p=2` },
    });

    // A page link keeps the filter.
    await Promise.all([
      page.waitForEvent("load"),
      pagination(page).getByRole("link", { name: en.listing.nextLabel }).click(),
    ]);
    await expectResults(page, {
      url: `${SEARCH}&color=4&p=2`,
      skus: [sku(2)],
      chips: ["Colour: Black"],
      currentPage: 2,
    });

    // A chip's remove link keeps the query and the sort.
    await page.goto(`${SEARCH}&color=4&sort=name&dir=desc`);
    await expectResults(page, {
      url: `${SEARCH}&color=4&sort=name&dir=desc`,
      skus: skus(50, 4, 2),
      chips: ["Colour: Black"],
      currentPage: 1,
    });
    await Promise.all([
      page.waitForEvent("load"),
      page
        .getByRole("link", { name: en.listing.removeFilter.replace("{filter}", "Colour: Black") })
        .click(),
    ]);
    await expectResults(page, {
      url: `${SEARCH}&sort=name&dir=desc`,
      skus: skus(50, 27),
      chips: [],
      currentPage: 1,
      pageLinks: { [en.listing.nextLabel]: `${SEARCH}&sort=name&dir=desc&p=2` },
    });
  });

  test("the sort control opens and its links load the sorted search", async ({ page }) => {
    await page.goto(`${SEARCH}&p=2`);
    // A <details> disclosure: it opens without any script.
    const sort = main(page).locator('[data-slot="sort-control"]');
    await sort.locator("summary").click();
    await Promise.all([
      page.waitForEvent("load"),
      sort.getByRole("link", { name: nameDescending }).click(),
    ]);
    await expectResults(page, {
      url: `${SEARCH}&sort=name&dir=desc`,
      skus: skus(50, 27),
      chips: [],
      currentPage: 1,
      pageLinks: { [en.listing.nextLabel]: `${SEARCH}&sort=name&dir=desc&p=2` },
    });
  });
});

test.describe("with the app's bundle", () => {
  // Tall enough that the whole grid is in view, so the cards' prefetches do not depend on scrolling.
  test.use({ viewport: { width: 1280, height: 6000 } });
  let settled: () => Promise<void> = async () => {};
  test.beforeEach(({ page }) => {
    settled = trackRequests(page);
  });
  test.afterEach(async () => {
    await settled();
  });

  test("filter, sort and page links navigate in place and the box keeps the query", async ({
    page,
  }) => {
    await page.goto(SEARCH);
    await expect(box(page)).toHaveValue("paging");
    await expect(main(page).locator('[data-slot="listing-count"]')).toHaveText("50 products");
    // The panel streamed in (not its hole's placeholder, which the real one replaces), and its first
    // link hydrated: a click before that is the browser's own full page load (#539).
    await expect(panel(page)).not.toHaveAttribute("aria-busy", "true");
    await hydrated(panel(page).getByRole("link", { name: /^Black\b/ }));
    // Marks that a full page load or a remount would lose.
    await page.evaluate(() => {
      (window as unknown as { __noReload?: boolean }).__noReload = true;
      for (const selector of [
        'main[data-template="search"] aside [data-slot="filter-panel"]',
        'main[data-template="search"] input[type="search"]',
      ]) {
        const element = document.querySelector(selector) as (Element & { __kept?: boolean }) | null;
        if (element) element.__kept = true;
      }
    });

    await panel(page)
      .getByRole("link", { name: /^Black\b/ })
      .click();
    await expectResults(page, {
      url: `${SEARCH}&color=4`,
      skus: skus(50, 4, 2),
      chips: ["Colour: Black"],
      currentPage: 1,
    });
    await expect(main(page).locator('[data-slot="listing-count"]')).toHaveText("25 products");
    // The colour facet keeps its other value, so a second colour can be added.
    await expect(panel(page).getByRole("link", { name: /^White\b/ })).toHaveAttribute(
      "href",
      `${SEARCH}&color=4,5`,
    );

    const sort = main(page).locator('[data-slot="sort-control"]');
    await sort.locator("summary").click();
    await sort.getByRole("link", { name: nameDescending }).click();
    await expectResults(page, {
      url: `${SEARCH}&color=4&sort=name&dir=desc`,
      skus: skus(50, 4, 2),
      chips: ["Colour: Black"],
      currentPage: 1,
    });

    await pagination(page).getByRole("link", { name: en.listing.nextLabel }).click();
    await expectResults(page, {
      url: `${SEARCH}&color=4&sort=name&dir=desc&p=2`,
      skus: [sku(2)],
      chips: ["Colour: Black"],
      currentPage: 2,
    });

    await expect(box(page)).toHaveValue("paging");
    // The panel is the query layout's, the box the search layout's: neither was remounted.
    const kept = await page.evaluate(() => {
      const marked = (selector: string) =>
        (document.querySelector(selector) as { __kept?: boolean } | null)?.__kept === true;
      return {
        noReload: (window as unknown as { __noReload?: boolean }).__noReload === true,
        panel: marked('main[data-template="search"] aside [data-slot="filter-panel"]'),
        box: marked('main[data-template="search"] input[type="search"]'),
      };
    });
    expect(kept).toEqual({ noReload: true, panel: true, box: true });
    await expect(panel(page).getByRole("link", { name: /^Black\b/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  test("while the next page loads the results stay visible and dimmed", async ({ page }) => {
    await page.goto(`${SEARCH}&color=4`);
    await expect(grid(page)).toBeVisible();

    // Hold the navigation's server response, so the pending state can be seen.
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      (url) => url.pathname === "/search" && url.searchParams.has("_rsc"),
      async (route) => {
        await held;
        await route.continue();
      },
    );

    await pagination(page).getByRole("link", { name: en.listing.nextLabel }).click();
    const results = main(page).locator('[data-slot="listing-results"]').filter({ visible: true });
    await expect(results).toHaveAttribute("data-pending", "");
    await expect(
      main(page).locator('[aria-busy="true"] [data-slot="product-card"]').filter({ visible: true }),
    ).toHaveCount(24);

    release();
    await expectResults(page, {
      url: `${SEARCH}&color=4&p=2`,
      skus: [sku(2)],
      chips: ["Colour: Black"],
      currentPage: 2,
    });
    await expect(results).not.toHaveAttribute("data-pending", "");
  });
});

test.describe("below lg", () => {
  test.use({ viewport: { width: 390, height: 3000 } });

  test("the filter drawer stays open while filters are chosen", async ({ page }) => {
    const settled = trackRequests(page);
    await page.goto(SEARCH);
    const trigger = main(page).locator('[data-slot="filter-drawer-trigger"]');
    await trigger.click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("link", { name: /^Black\b/ }).click();
    await expect(page).toHaveURL((url) => url.pathname + url.search === `${SEARCH}&color=4`);
    await expect(drawer.getByRole("link", { name: /^Black\b/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(drawer).toBeVisible();
    await expect(trigger).toHaveText(en.listing.showFiltersCount.replace("{count}", "1"));
    await settled();
  });
});

test("a filtered or sorted search is noindex, follow, without a canonical URL", async ({
  request,
}) => {
  // The HTML alone: an opened page would prefetch product links in the background.
  const html = await (await request.get(`${SEARCH}&color=4&sort=name`)).text();
  expect(html).toMatch(/<meta name="robots" content="noindex, follow"\/>/);
  expect(html).not.toMatch(/rel="canonical"/);
});

test("a query with % is searched for exactly as typed", async ({ request }) => {
  // The proxy puts the query in the route's path (D-078); a stray or encoded `%` must survive it.
  for (const query of ["100%", "a%2541"]) {
    const response = await request.get(`/search?q=${encodeURIComponent(query)}`);
    expect(response.status()).toBe(200);
    const html = await response.text();
    const shown = [en.search.noResults, en.search.resultsFor].map((message) =>
      message.replace("{query}", query),
    );
    expect(shown.some((text) => html.includes(text))).toBe(true);
  }
});
