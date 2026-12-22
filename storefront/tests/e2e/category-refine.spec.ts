import { instant } from "@next/playwright";
import { expect, test } from "@playwright/test";
import type { APIRequestContext, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { hydrated } from "./support/hydration";

// The category's refine view (roadmap P2-3): spec 03 checks 2 and 3 and spec 02 check 6, against
// `/e2e/paging` of Shubo_E2eFixtures: 50 products E2E-PAGE-01..50 in position order, the odd ones
// White (option 5), the even ones Black (option 4), all "One size" (option 35).

const CATEGORY = "/e2e/paging";
const sku = (n: number) => `E2E-PAGE-${String(n).padStart(2, "0")}`;
const range = (from: number, to: number, step = 1) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => sku(from + i * step));

// The router keeps the previous view of the layout in a hidden <Activity>, so look at what is shown.
const grid = (page: Page) =>
  page
    .locator('main[data-template="category"] [data-slot="product-grid"]')
    .filter({ visible: true });
/**
 * The top of the loaded grid (the listing's own `<ul>`) on the page. Asked again only while the node
 * found is no longer shown: React can replace the grid between finding it and measuring it, and a
 * node out of the document, or hidden, measures 0 px (#661). The first shown grid's top is the
 * answer, so a grid that loads in the wrong place and then moves is still seen there.
 */
async function loadedGridTop(page: Page): Promise<number> {
  let top: number | null = null;
  await expect
    .poll(async () => {
      top = await grid(page).evaluate((node) =>
        node.tagName === "UL" && node.isConnected && node.checkVisibility()
          ? node.getBoundingClientRect().top + scrollY
          : null,
      );
      return top;
    }, "the loaded grid is shown")
    .not.toBeNull();
  return top!;
}
const panel = (page: Page) => page.locator('aside [data-slot="filter-panel"]');
const chips = (page: Page) => page.locator('[data-slot="filter-chip"]').filter({ visible: true });
const pagination = (page: Page) =>
  page.getByRole("navigation", { name: en.listing.pages }).filter({ visible: true });

/**
 * Waits until no request has started or ended on the page for a second. With the bundle, product
 * cards in view prefetch their pages; a test that ends before they finish would leave them out of
 * the recordings when recording and ask for them when replaying (CI is slower). Activity, not
 * requests in flight: some App Shell prefetches (of `/`) stay open.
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
async function expectListing(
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
  await expect(grid(page).locator('[data-slot="product-card"]')).toHaveCount(expected.skus.length);
  const skus = await grid(page)
    .locator('[data-slot="product-card"]')
    .evaluateAll((cards) => cards.map((card) => card.getAttribute("data-sku")));
  expect(skus).toEqual(expected.skus);
  await expect(chips(page)).toHaveText(expected.chips.map((chip) => chip));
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

test.describe("without the app's JavaScript bundle (spec 03 check 2; D-062)", () => {
  test.beforeEach(async ({ page }) => {
    // JavaScript stays on, so the inline scripts run (React's $RC and $RS reveal the content it
    // wrote out of place); only the app's scripts are aborted. Stylesheets and fonts still load.
    await page.route("**/_next/static/**", (route) =>
      route.request().resourceType() === "script" ? route.abort() : route.continue(),
    );
  });

  test("filter, page and chip links are full page loads that reflect their URL", async ({
    page,
  }) => {
    const scripts: string[] = [];
    page.on("requestfailed", (request) => {
      if (request.resourceType() === "script") scripts.push(request.url());
    });

    await page.goto(CATEGORY);
    await expect(grid(page)).toBeVisible();
    expect(scripts.length).toBeGreaterThan(0);

    // A panel filter link: rendered by the layout from the default state.
    await Promise.all([
      page.waitForEvent("load"),
      panel(page)
        .getByRole("link", { name: /^Black\b/ })
        .click(),
    ]);
    await expectListing(page, {
      url: `${CATEGORY}?color=4`,
      skus: range(2, 48, 2),
      chips: ["Colour: Black"],
      currentPage: 1,
      pageLinks: { [en.listing.pageLabel.replace("{page}", "2")]: `${CATEGORY}?color=4&p=2` },
    });
    // Below the page links, the products this page shows, from the server HTML.
    await expect(page.locator('[data-slot="listing-range"]').filter({ visible: true })).toHaveText(
      "1–24 of 25",
    );

    // A page link keeps the filter.
    await Promise.all([
      page.waitForEvent("load"),
      pagination(page).getByRole("link", { name: en.listing.nextLabel }).click(),
    ]);
    await expectListing(page, {
      url: `${CATEGORY}?color=4&p=2`,
      skus: [sku(50)],
      chips: ["Colour: Black"],
      currentPage: 2,
    });

    // A chip's remove link keeps the other filters and the sort.
    await page.goto(`${CATEGORY}?size=35&color=4&dir=desc&sort=name`);
    await expectListing(page, {
      url: `${CATEGORY}?size=35&color=4&dir=desc&sort=name`,
      skus: range(4, 50, 2).reverse(),
      chips: ["Colour: Black", "Size: One size"],
      currentPage: 1,
    });
    await Promise.all([
      page.waitForEvent("load"),
      page
        .getByRole("link", { name: en.listing.removeFilter.replace("{filter}", "Size: One size") })
        .click(),
    ]);
    await expectListing(page, {
      url: `${CATEGORY}?color=4&sort=name&dir=desc`,
      skus: range(4, 50, 2).reverse(),
      chips: ["Colour: Black"],
      currentPage: 1,
      pageLinks: {
        [en.listing.nextLabel]: `${CATEGORY}?color=4&sort=name&dir=desc&p=2`,
      },
    });
  });

  test("the sort control opens and its links load the sorted listing", async ({ page }) => {
    await page.goto(CATEGORY);
    const sort = page.locator('[data-slot="sort-control"]');
    // A <details> disclosure: it opens without any script.
    await sort.locator("summary").click();
    const label = en.listing.sortDescending.replace("{field}", "Product Name");
    await Promise.all([page.waitForEvent("load"), sort.getByRole("link", { name: label }).click()]);
    await expectListing(page, {
      url: `${CATEGORY}?sort=name&dir=desc`,
      skus: range(27, 50).reverse(),
      chips: [],
      currentPage: 1,
      pageLinks: { [en.listing.nextLabel]: `${CATEGORY}?sort=name&dir=desc&p=2` },
    });
  });
});

test.describe("with the app's bundle", () => {
  // Tall enough that the whole grid and its pagination are in view: product links prefetch when
  // they enter the viewport, so the set of requests does not depend on scrolling (recordings).
  test.use({ viewport: { width: 1280, height: 6000 } });
  let settled: () => Promise<void> = async () => {};
  test.beforeEach(({ page }) => {
    settled = trackRequests(page);
  });
  test.afterEach(async () => {
    await settled();
  });

  test("tracking parameters keep the static view; a filter switches to the refine view in place (spec 03 check 3, spec 02 check 6)", async ({
    page,
  }) => {
    await page.goto(`${CATEGORY}?utm_source=x`);
    await expect(
      page.locator('main[data-template="category"] [data-view="default"]'),
    ).toBeVisible();
    await expect(page.locator('[data-slot="listing-count"]').filter({ visible: true })).toHaveText(
      "50 products",
    );

    // Marks that a full page load or a remount would lose.
    await page.evaluate(() => {
      const marked = window as unknown as { __noReload?: boolean };
      marked.__noReload = true;
      for (const selector of ['header[data-slot="header"]', 'aside [data-slot="filter-panel"]']) {
        const element = document.querySelector(selector) as (Element & { __kept?: boolean }) | null;
        if (element) element.__kept = true;
      }
    });

    await panel(page)
      .getByRole("link", { name: /^Black\b/ })
      .click();
    await expect(page.locator('main[data-template="category"] [data-view="refine"]')).toBeVisible();
    await expectListing(page, {
      url: `${CATEGORY}?color=4`,
      skus: range(2, 48, 2),
      chips: ["Colour: Black"],
      currentPage: 1,
    });
    await expect(page.locator('[data-slot="listing-count"]').filter({ visible: true })).toHaveText(
      "25 products",
    );
    await expect(panel(page).getByRole("link", { name: /^Black\b/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    // The colour facet keeps its other values, so a second colour can be added.
    await expect(panel(page).getByRole("link", { name: /^White\b/ })).toHaveAttribute(
      "href",
      `${CATEGORY}?color=4,5`,
    );

    const kept = await page.evaluate(() => ({
      noReload: (window as unknown as { __noReload?: boolean }).__noReload === true,
      header: (document.querySelector('header[data-slot="header"]') as { __kept?: boolean } | null)
        ?.__kept,
      panel: (
        document.querySelector('aside [data-slot="filter-panel"]') as { __kept?: boolean } | null
      )?.__kept,
    }));
    expect(kept).toEqual({ noReload: true, header: true, panel: true });
  });

  test("while a refine request is pending the grid stays visible and dimmed", async ({ page }) => {
    await page.goto(`${CATEGORY}?color=4`);
    await expect(grid(page)).toBeVisible();

    // Hold the next navigation's server response, so the pending state can be seen.
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      (url) => url.pathname === CATEGORY && url.searchParams.has("_rsc"),
      async (route) => {
        await held;
        await route.continue();
      },
    );

    await pagination(page).getByRole("link", { name: en.listing.nextLabel }).click();
    const results = page.locator('[data-slot="listing-results"]').filter({ visible: true });
    await expect(results).toHaveAttribute("data-pending", "");
    await expect(grid(page).locator('[data-slot="product-card"]')).toHaveCount(24);
    await expect(
      page.locator('[data-view="refine"] [aria-busy="true"] [data-slot="product-card"]'),
    ).toHaveCount(24);

    release();
    await expectListing(page, {
      url: `${CATEGORY}?color=4&p=2`,
      skus: [sku(50)],
      chips: ["Colour: Black"],
      currentPage: 2,
    });
    await expect(results).not.toHaveAttribute("data-pending", "");
  });

  // #577, D-188: a page and a filter are the same refine view, so adding the first filter to a paged
  // listing keeps its grid on screen, dimmed, as a page link does; no placeholder replaces it. Its
  // cards' prefetches are refused: they would warm product pages that the cached-document and hole
  // tests (tests/e2e/fixture-origin/) keep cold.
  test("adding a filter to a paged listing keeps the grid visible and dimmed", async ({ page }) => {
    await page.route(
      (url) => url.pathname.startsWith("/e2e-page-"),
      (route) => route.abort(),
    );
    await page.goto(`${CATEGORY}?p=2`);
    await expect(grid(page).locator('[data-slot="product-card"]')).toHaveCount(24);
    const black = panel(page).getByRole("link", { name: /^Black\b/ });
    // A filter starts its result set on page 1.
    await expect(black).toHaveAttribute("href", `${CATEGORY}?color=4`);
    await hydrated(black);

    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      (url) => url.pathname === CATEGORY && url.searchParams.has("_rsc"),
      async (route) => {
        await held;
        await route.continue();
      },
    );

    await black.click();
    const results = page.locator('[data-slot="listing-results"]').filter({ visible: true });
    await expect(results).toHaveAttribute("data-pending", "");
    await expect(grid(page).locator('[data-slot="product-card"]')).toHaveCount(24);
    // Not the placeholder's grid (a busy <div>): the shown grid is the listing's own list.
    await expect(
      page.locator('div[aria-busy="true"][data-slot="product-grid"]').filter({ visible: true }),
    ).toHaveCount(0);
    await expect(grid(page)).toHaveJSProperty("tagName", "UL");

    release();
    await expectListing(page, {
      url: `${CATEGORY}?color=4`,
      skus: range(2, 48, 2),
      chips: ["Colour: Black"],
      currentPage: 1,
    });
    await expect(results).not.toHaveAttribute("data-pending", "");
  });

  // #577, D-188: the first filter from the default view shows the refine view's placeholder, which
  // keeps the chips' row free, so the grid is already where the chips will push it.
  test("a filter from the default view reserves the chips' row in its placeholder", async ({
    page,
  }) => {
    await page.goto(CATEGORY);
    await page.waitForLoadState("networkidle");
    const black = panel(page).getByRole("link", { name: /^Black\b/ });
    await hydrated(black);
    let held = 0;
    await instant(page, async () => {
      await black.dispatchEvent("click");
      await page.waitForURL((url) => url.search === "?color=4");
      const placeholder = page
        .locator('div[aria-busy="true"][data-slot="product-grid"]')
        .filter({ visible: true });
      await expect(placeholder).toBeVisible();
      await expect(
        page.locator('[data-slot="active-filters-space"]').filter({ visible: true }),
      ).toBeVisible();
      held = await placeholder.evaluate((node) => node.getBoundingClientRect().top + scrollY);
    });
    await expect(chips(page)).toHaveText(["Colour: Black"]);
    await expect(grid(page)).toHaveJSProperty("tagName", "UL");
    const loaded = await loadedGridTop(page);
    expect(
      Math.abs(loaded - held),
      `the grid's top: ${held} px held, ${loaded} px loaded`,
    ).toBeLessThanOrEqual(1);
  });

  // Navigation between two categories (#296). Since #553 (D-193) the category's frame is written in
  // place with no boundary, so the route's App Shell holds no frame: a click whose link had only the
  // App Shell prefetched keeps the current page until the destination is ready, then shows it whole,
  // never a frame placeholder. Once the link is hovered, its full prefetch carries the destination's
  // cached heading and count, and the click commits from it at once (the second test).
  // `/e2e/paging` links to its parent `/e2e` ("E2E fixtures") in its breadcrumb trail. `/e2e` is not
  // a warm-up category, so each test requests it once first: a URL never rendered answers its first
  // per-link prefetch with the shell only, which would make the result depend on the order of the
  // run (as link-prefetch.spec.ts notes).
  const parentCrumb = (page: Page) =>
    page
      .getByRole("navigation", { name: en.category.breadcrumb })
      .getByRole("link", { name: "E2E fixtures", exact: true });
  const shownCount = (page: Page) =>
    page.locator('[data-slot="listing-count"]').filter({ visible: true });
  const PARENT = "/e2e";
  const warmParent = async (request: APIRequestContext) => {
    expect((await request.get(PARENT)).ok()).toBe(true);
  };

  test("a click without a full prefetch keeps the page until the category is ready (#296, D-193)", async ({
    page,
    request,
  }) => {
    await warmParent(request);
    await page.goto(CATEGORY);
    await page.waitForLoadState("networkidle");
    // A slow destination: the navigation's own request (not a prefetch) is held back, so a frame
    // the router could commit from would show meanwhile.
    await page.route(
      (url) => url.pathname === PARENT && url.searchParams.has("_rsc"),
      async (route) => {
        if (route.request().headers()["next-router-prefetch"] === undefined) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        await route.continue();
      },
    );
    // Each frame from the click on: which heading is shown, or none (a placeholder). Only a shown
    // heading counts: the previous view stays in the DOM, hidden in the router's <Activity>.
    await page.evaluate(() => {
      const w = window as unknown as { __headings: string[] };
      w.__headings = [];
      const tick = () => {
        const heading = [
          ...document.querySelectorAll<HTMLElement>('main[data-template="category"] h1'),
        ].find((h) => h.checkVisibility());
        const text = heading?.textContent?.trim() ?? "none";
        if (w.__headings.at(-1) !== text) w.__headings.push(text);
        if (text !== "E2E fixtures") requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    // Dispatched, not performed with the mouse, so the click does not hover the link.
    await parentCrumb(page).dispatchEvent("click");
    await page.waitForURL((url) => url.pathname === PARENT);
    await expect(page.getByRole("heading", { level: 1, name: "E2E fixtures" })).toBeVisible();
    await expect(shownCount(page)).toHaveText(/^\d[\d,]* products?$/);
    // From the old page's heading straight to the new one: no frame without a heading between.
    // Polled: the recorder sees the new heading on the frame after it is shown.
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __headings: string[] }).__headings))
      .toEqual(["E2E paging", "E2E fixtures"]);
  });

  test("a hovered category link's full prefetch carries its heading and count (#296)", async ({
    page,
    request,
  }) => {
    await warmParent(request);
    const prefetched = page.waitForResponse((response) => {
      const segment = response.request().headers()["next-router-segment-prefetch"] ?? "";
      return new URL(response.url()).pathname === PARENT && segment.endsWith("/__PAGE__");
    });
    await page.goto(CATEGORY);
    await page.waitForLoadState("networkidle");
    await parentCrumb(page).hover();
    await prefetched;
    let count = "";
    await instant(page, async () => {
      await parentCrumb(page).dispatchEvent("click");
      await page.waitForURL((url) => url.pathname === PARENT);
      await expect(page.getByRole("heading", { level: 1, name: "E2E fixtures" })).toBeVisible();
      await expect(shownCount(page)).toHaveText(/^\d[\d,]* products?$/);
      count = (await shownCount(page).textContent()) ?? "";
      await shownCount(page).evaluate((element) => element.setAttribute("data-kept", ""));
    });
    // The prefetched count is the one that stays: no element replaces it once the rest streams in,
    // and the live region is still there.
    await expect(page.locator('[data-slot="listing-count"][data-kept]')).toBeVisible();
    await expect(shownCount(page)).toHaveText(count);
    await expect(
      page.locator('[data-slot="listing-announcer"]').filter({ visible: true }),
    ).toHaveCount(1);
  });
});

test("a filtered page is noindex; an unfiltered page after the first is canonical to itself (spec 03, 3.3)", async ({
  page,
}) => {
  const settled = trackRequests(page);
  await page.goto(`${CATEGORY}?color=4`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");

  await settled();
  await page.goto(`${CATEGORY}?p=2&foo=1`);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`${CATEGORY.replace("/", "\\/")}\\?p=2$`),
  );
  await settled();
});
