import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { revealSteps } from "./support/static-shell-html";

// Optional slots that opened up after first paint (#577; skeleton audit,
// docs/research/19-skeletons.md sections 3.2, 3.3 and 3.6): a boundary with no placeholder, which
// React wrote out of place and revealed later, or a placeholder without the slot's row, moved what
// follows it. The document as served is replayed
// one reveal at a time (React's `$RC` and `$RS` instructions, in document order), each state loaded
// with JavaScript off; whenever what follows the slot is on the page, it must be where it is on the
// page loaded normally. So the slot is in place from the first state that shows its surroundings.

const TOLERANCE = 1;

const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
} as const;

type Viewport = (typeof VIEWPORTS)[keyof typeof VIEWPORTS];
type Selectors = { slot: string; follower: string; after?: string };

/**
 * The category's frame once revealed (its heading; the frame's own placeholder has none). Before
 * that, the layout's `CategoryFramePlaceholder` draws the grid for every view of the category, a
 * filtered one too, since the layout cannot see the URL: that placeholder is #553's, so the chips'
 * cases are checked from the frame's reveal on.
 */
const CATEGORY_FRAME = 'main[data-template="category"] h1';

/**
 * A search's frame once revealed (its results heading). Before that, the query layout's
 * `SearchFramePlaceholder` draws the grid for every search of the query, a filtered one too.
 */
const SEARCH_FRAME = '[data-slot="search-results"] > h2';

const CASES = [
  {
    name: "the product's delivery note",
    path: "/e2e-simple",
    slot: '[data-slot="delivery-note"]',
    follower: '[data-slot="product-description"]',
  },
  {
    name: "the contact details",
    path: "/contact",
    slot: '[data-slot="contact-details"]',
    follower: '[data-slot="footer"]',
  },
  {
    // The filtered refine view's shell reserves the chips' row (#577; the owner's option B).
    name: "the active filter chips",
    path: "/e2e/paging?color=4",
    slot: '[data-slot="active-filters"]',
    follower: '[data-slot="product-grid"]',
    after: CATEGORY_FRAME,
  },
  {
    // A page has no chips, and its refine view reserves no row for them: the grid stays put too.
    name: "a paged listing without chips",
    path: "/e2e/paging?p=2",
    slot: 'ul[data-slot="product-grid"]',
    follower: '[data-slot="product-grid"]',
    after: CATEGORY_FRAME,
  },
  {
    // A filtered search's page placeholder reserves the chips' row too (#592, D-188).
    name: "a filtered search's chips",
    path: "/search?q=paging&color=4",
    slot: '[data-slot="active-filters"]',
    follower: '[data-slot="product-grid"]',
    after: SEARCH_FRAME,
  },
  {
    // The query (`q`) is no filter: an unfiltered search reserves no row.
    name: "a search without chips",
    path: "/search?q=paging&p=2",
    slot: 'ul[data-slot="product-grid"]',
    follower: '[data-slot="product-grid"]',
    after: SEARCH_FRAME,
  },
  {
    // The menu's top categories under the 404 page's search box (#585): their names wrap to a
    // second row on a phone, which the placeholder chips did not.
    name: "the 404 page's category chips",
    path: "/e2e-no-such-page",
    status: 404,
    slot: '[data-slot="top-categories"]:not([aria-busy])',
    follower: '[data-slot="footer"]',
  },
  {
    name: "the search prompt's category chips",
    path: "/search",
    slot: '[data-slot="top-categories"]:not([aria-busy])',
    follower: '[data-slot="footer"]',
  },
  {
    name: "the category chips under no results",
    path: "/search?q=qqzzxx",
    slot: '[data-slot="top-categories"]:not([aria-busy])',
    follower: '[data-slot="footer"]',
    after: '[data-slot="search-empty"]',
  },
] as const;

/**
 * Whether the slot is shown, and the top of what follows it in page coordinates (null: not shown,
 * or `after` is not on the page yet).
 */
function measure(page: Page, { slot, follower, after }: Selectors) {
  return page.evaluate(
    async (query) => {
      await document.fonts.ready;
      const first = (selector: string) =>
        [...document.querySelectorAll(selector)].find((element) =>
          (element as HTMLElement).checkVisibility(),
        );
      const next = query.after && !first(query.after) ? undefined : first(query.follower);
      return {
        slot: first(query.slot) !== undefined,
        follower: next ? next.getBoundingClientRect().top + scrollY : null,
      };
    },
    { slot, follower, after },
  );
}

/** Each reveal state of `path`'s document, measured. */
async function held(
  browser: Browser,
  viewport: Viewport,
  path: string,
  selectors: Selectors,
  status = 200,
) {
  const context = await browser.newContext({ viewport, javaScriptEnabled: false });
  // Twice, so a page generated on its first request is judged by its generated shell.
  await context.request.get(path);
  const response = await context.request.get(path);
  expect(response.status()).toBe(status);
  const steps = revealSteps(await response.text());
  const page = await context.newPage();
  let body = "";
  await page.route(
    (url) => url.pathname + url.search === path,
    (route) => route.fulfill({ status: 200, contentType: "text/html", body }),
  );
  const states = [];
  for (const [index, html] of steps.entries()) {
    body = html;
    await page.goto(path);
    states.push({ step: index, ...(await measure(page, selectors)) });
  }
  await context.close();
  return states;
}

async function loaded(browser: Browser, viewport: Viewport, path: string, selectors: Selectors) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  // Only the page itself: a listing's cards would prefetch product pages, warming entries that the
  // cached-document and hole tests (tests/e2e/fixture-origin/) keep cold.
  const own = new URL(path, "http://localhost").pathname;
  await page.route(
    (url) => url.searchParams.has("_rsc") && url.pathname !== own,
    (route) => route.abort(),
  );
  await page.goto(path);
  await expect(page.locator(selectors.slot).first()).toBeVisible({ timeout: 15_000 });
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await page.waitForTimeout(500);
  const state = await measure(page, selectors);
  await context.close();
  return state;
}

for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  for (const { name, path, slot, follower, ...rest } of CASES) {
    const shownAfter = "after" in rest ? rest.after : undefined;
    const status = "status" in rest ? rest.status : 200;
    test(`${name} moves nothing when the page is revealed (${device})`, async ({ browser }) => {
      const after = await loaded(browser, viewport, path, { slot, follower, after: shownAfter });
      expect(after.follower, "what follows the slot is on the loaded page").not.toBeNull();
      const states = await held(
        browser,
        viewport,
        path,
        { slot, follower, after: shownAfter },
        status,
      );
      const shown = states.filter((state) => state.follower !== null);
      expect(shown.length, "a reveal state that shows what follows the slot").toBeGreaterThan(0);
      const moved = shown
        .filter((state) => Math.abs(state.follower! - after.follower!) > TOLERANCE)
        .map(
          (state) =>
            `step ${state.step}: ${Math.round(state.follower!)} px, slot ${state.slot ? "shown" : "absent"}`,
        );
      expect(
        moved,
        `what follows the slot is at ${Math.round(after.follower!)} px once loaded; in ${shown.length} of ${states.length} reveal states it is shown`,
      ).toEqual([]);
    });
  }
}
