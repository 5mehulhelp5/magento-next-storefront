import { instant } from "@next/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { setCartCookie } from "./support/cart";

// The reveal check of the loading check (spec 11 section 5.3.1, D-113; DS-12): a click navigates to
// a page with request-time holes while `instant()` holds it at its static stage, so each hole shows
// its fallback; the test records the boxes around the hole, releases the page, waits for the
// content and measures what moved. Over a hole with an exact placeholder nothing in its region may
// move and no layout shift may touch the region (a sum of 0). Over a placeholder whose count is not
// known (a page of cards, a frame, the cart's lines, whose height follows their names), nothing
// above or beside it may move and the page's layout-shift sum stays within the 0.01 budget; what is
// below it may move (D-123).

const TOLERANCE = 1;
/** The page's layout-shift budget over a general-loader reveal (spec 07 section 7). */
const CLS_BUDGET = 0.01;

type Box = { x: number; y: number; width: number; height: number };
type Shift = { time: number; value: number; sources: string[] };

/** Every layout shift from the start, with the `data-slot` path of each source's node. */
function observeShifts(page: Page) {
  return page.addInitScript(() => {
    const shifts: Shift[] = [];
    (window as unknown as { __shifts: Shift[] }).__shifts = shifts;
    const describe = (node: Node | null) => {
      const element = node instanceof Element ? node : (node?.parentElement ?? null);
      const path: string[] = [];
      for (let at = element; at; at = at.parentElement) {
        const slot = at.getAttribute("data-slot");
        if (slot) path.push(slot);
      }
      return path.join("<");
    };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        sources?: { node: Node | null }[];
      })[]) {
        shifts.push({
          time: entry.startTime,
          value: entry.value,
          sources: (entry.sources ?? []).map((source) => describe(source.node)),
        });
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
}

/** The region's box and those of the visible `data-slot` elements in it, by slot and order. */
function boxes(region: Locator): Promise<Record<string, Box>> {
  return region.evaluate((root) => {
    const found: Record<string, Box> = {};
    const add = (key: string, element: Element) => {
      const rect = element.getBoundingClientRect();
      found[key] = {
        x: rect.x + scrollX,
        y: rect.y + scrollY,
        width: rect.width,
        height: rect.height,
      };
    };
    add("region", root);
    const seen: Record<string, number> = {};
    for (const element of root.querySelectorAll("[data-slot]")) {
      if (!(element as HTMLElement).checkVisibility()) continue;
      const slot = element.getAttribute("data-slot")!;
      if (slot === "placeholder") continue;
      const index = (seen[slot] = (seen[slot] ?? -1) + 1);
      add(`${slot}#${index}`, element);
    }
    return found;
  });
}

/** What moved, and what is in only one of the two states (`count`), by slot and order. */
function moved(before: Record<string, Box>, after: Record<string, Box>): string[] {
  const lines: string[] = [];
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const was = before[key];
    const now = after[key];
    if (!was || !now) {
      lines.push(`${key} ${was ? "gone" : "added"}`);
      continue;
    }
    for (const property of ["x", "y", "width", "height"] as const) {
      if (Math.abs(was[property] - now[property]) > TOLERANCE) {
        lines.push(
          `${key} ${property} ${Math.round(was[property])} → ${Math.round(now[property])}`,
        );
      }
    }
  }
  return lines;
}

const now = (page: Page) => page.evaluate(() => performance.now());
const shiftsSince = (page: Page, since: number) =>
  page.evaluate(
    (from) =>
      (window as unknown as { __shifts: Shift[] }).__shifts.filter((shift) => shift.time >= from),
    since,
  );

/**
 * Starts listening to the page's requests; the returned function waits until none has started or
 * ended for a second (some prefetches of the App Shell stay open, so not "none in flight").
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
    page.off("request", touch);
    page.off("requestfinished", touch);
    page.off("requestfailed", touch);
  };
}

/**
 * Hovers `link` (a hover upgrades its prefetch to a full one, spec 02 section 7) and waits for the
 * prefetch; clicks it under `instant()`, waits for `fallback` in `region`, then releases the page and
 * waits for `content` and for the page's requests to settle. Returns what moved in the region (but
 * the `loose` slots: leaves whose content is unknown, inside a line whose box is checked) and the
 * shifts whose sources are in it.
 */
async function reveal(
  page: Page,
  {
    link,
    url,
    region,
    fallback,
    content,
    loose = [],
  }: {
    link: Locator;
    url: (url: URL) => boolean;
    region: (page: Page) => Locator;
    fallback: (page: Page) => Locator;
    content?: (page: Page) => Locator;
    loose?: readonly string[];
  },
) {
  let before: Record<string, Box> = {};
  let released = 0;
  const prefetched = trackRequests(page);
  await link.hover();
  await prefetched();
  let settled = async () => {};
  await instant(page, async () => {
    // Dispatched, not performed with the mouse, so the click does not hover anything on the way.
    await link.dispatchEvent("click");
    await page.waitForURL(url);
    await expect(fallback(page)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    before = await boxes(region(page));
    settled = trackRequests(page);
    released = await now(page);
  });
  if (content) await expect(content(page)).toBeVisible({ timeout: 15_000 });
  await settled();
  // Two frames for the reveal's layout, then a little longer for anything it sets off.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await page.waitForTimeout(500);
  const after = await boxes(region(page));
  const slot = await region(page).getAttribute("data-slot");
  const shifts = (await shiftsSince(page, released)).filter((shift) =>
    shift.sources.some((source) => source.split("<").includes(slot ?? "")),
  );
  const isLoose = (key: string) => loose.includes(key.replace(/#\d+$/, ""));
  return {
    moved: moved(before, after).filter((line) => !isLoose(line.split(" ")[0]!)),
    shifts,
  };
}

const visible = (page: Page, selector: string) => page.locator(selector).filter({ visible: true });

/** Each element's box in page coordinates, by name; an element not on the page is left out. */
async function boxesOf(page: Page, around: Record<string, string>): Promise<Record<string, Box>> {
  const found: Record<string, Box> = {};
  for (const [name, selector] of Object.entries(around)) {
    const element = visible(page, selector).first();
    if ((await element.count()) === 0) continue;
    found[name] = await element.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height };
    });
  }
  return found;
}

/**
 * A general-loader reveal: hovers `link` and waits for its prefetch, clicks it under `instant()`,
 * waits for the loader (`fallback`), records the boxes of what is above and beside the hole
 * (`around`, by name), releases the page and waits for `content` and the page's requests. Returns
 * what moved around the hole and the page's layout-shift sum over the reveal.
 */
async function revealLoader(
  page: Page,
  {
    link,
    url,
    fallback,
    content,
    around,
  }: {
    link: Locator;
    url: (url: URL) => boolean;
    fallback: (page: Page) => Locator;
    content: (page: Page) => Locator;
    around: Record<string, string>;
  },
) {
  let before: Record<string, Box> = {};
  let released = 0;
  const prefetched = trackRequests(page);
  await link.hover();
  await prefetched();
  let settled = async () => {};
  await instant(page, async () => {
    await link.dispatchEvent("click");
    await page.waitForURL(url);
    await expect(fallback(page)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    before = await boxesOf(page, around);
    settled = trackRequests(page);
    released = await now(page);
  });
  await expect(content(page)).toBeVisible({ timeout: 15_000 });
  await settled();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await page.waitForTimeout(500);
  const after = await boxesOf(page, around);
  const shifts = await shiftsSince(page, released);
  return {
    around: Object.keys(before),
    moved: moved(before, after),
    cls: shifts.reduce((sum, shift) => sum + shift.value, 0),
    /** What shifted, for the failure message. */
    shifts: shifts.map((shift) => `${shift.value.toFixed(4)} ${shift.sources.join(", ")}`),
  };
}

/** A placeholder page of cards (`ListingGridPlaceholder`), and the real grid. */
const GRID_PLACEHOLDER = '[data-slot="product-grid"][aria-busy="true"]';
const GRID = '[data-slot="product-grid"]:not([aria-busy])';
const HEADER = '[data-slot="header"]';

test.beforeEach(async ({ page }) => {
  await observeShifts(page);
});

// The stock hole of each kind of buy box (spec 03 section 4). A configurable product's box stays
// "choose the options" once stock is read (no option is chosen), so after the measurement the test
// proves the stock arrived: in `E2E-CONFIG`'s recording Navy in M is out of stock, which only the
// stock hole's answer can tell.
for (const [name, sku, path, known] of [
  ["a simple product", "E2E-SIMPLE", "/e2e-simple", true],
  ["a configurable product", "E2E-CONFIG", "/e2e-config", false],
  ["a bundle", "E2E-BUNDLE", "/e2e-bundle", true],
] as const) {
  test(`the stock hole of ${name} reveals with no box moved and no shift (exact)`, async ({
    page,
  }) => {
    await page.goto("/e2e/types");
    await page.waitForLoadState("networkidle");
    const link = page.locator(`[data-slot="product-card"][data-sku="${sku}"] a`).first();
    const summary = (page: Page) => visible(page, '[data-slot="product-summary"]');
    const result = await reveal(page, {
      link,
      url: (url) => url.pathname === path,
      region: summary,
      fallback: (page) =>
        summary(page).locator('[data-slot="buy-box"][data-stock="unknown"]').first(),
      content: known
        ? (page) =>
            summary(page).locator('[data-slot="buy-box"]:not([data-stock="unknown"])').first()
        : undefined,
      // The stock badge's place is the row's (min-h-5), checked through the buy box's box.
      loose: ["stock-status"],
    });
    expect(result.moved).toEqual([]);
    expect(result.shifts).toEqual([]);
    await expect(summary(page).locator("[data-region-error]")).toHaveCount(0);
    if (!known) {
      // Navy is colour 13, M is size 32 (product-configurable.spec.ts).
      const value = (option: string, id: string) =>
        summary(page).locator(
          `[data-slot="product-option"][data-option="${option}"] [data-slot="option-value"][data-value="${id}"]`,
        );
      await value("color", "13").click();
      await expect(value("size", "32")).toHaveAttribute("data-state", "sold-out");
    }
  });
}

test("a refine view's count reveals with nothing in the toolbar moved and no shift (exact)", async ({
  page,
}) => {
  await page.goto("/e2e/paging");
  await page.waitForLoadState("networkidle");
  const filter = page.locator('aside [data-slot="filter-panel"]').getByRole("link", {
    name: /^Black\b/,
  });
  const toolbar = (page: Page) => visible(page, '[data-slot="listing-toolbar"]');
  const result = await reveal(page, {
    link: filter,
    url: (url) => url.pathname === "/e2e/paging" && url.searchParams.get("color") === "4",
    region: toolbar,
    fallback: (page) => toolbar(page).locator('[data-slot="listing-count-placeholder"]'),
    content: (page) => toolbar(page).locator('[data-slot="listing-count"]', { hasText: "25" }),
    // The count replaces its placeholder, a different element; the row's box is the region's.
    loose: ["listing-count", "listing-count-placeholder"],
  });
  expect(result.moved).toEqual([]);
  expect(result.shifts).toEqual([]);
});

test("the first refine view's grid reveals from its placeholder cards, nothing above or beside it moved", async ({
  page,
}) => {
  await page.goto("/e2e/paging");
  await page.waitForLoadState("networkidle");
  const filter = page.locator('aside [data-slot="filter-panel"]').getByRole("link", {
    name: /^Black\b/,
  });
  const result = await revealLoader(page, {
    link: filter,
    url: (url) => url.pathname === "/e2e/paging" && url.searchParams.get("color") === "4",
    fallback: (page) => visible(page, `main ${GRID_PLACEHOLDER}`),
    content: (page) => visible(page, `[data-view="refine"] ${GRID}`),
    around: {
      header: HEADER,
      title: "main h1",
      toolbar: '[data-slot="listing-toolbar"]',
      filters: 'aside [data-slot="filter-panel"]',
    },
  });
  expect(result.around).toEqual(["header", "title", "toolbar", "filters"]);
  expect(result.moved).toEqual([]);
  expect(result.cls, result.shifts.join("\n")).toBeLessThanOrEqual(CLS_BUDGET);
});

test("search results reveal from their frame's placeholder, nothing above them moved", async ({
  page,
}) => {
  await page.goto("/default/e2e/reveal-links.test");
  await page.waitForLoadState("networkidle");
  const result = await revealLoader(page, {
    link: page.getByRole("link", { name: "Search for linen" }),
    url: (url) => url.pathname === "/search" && url.searchParams.get("q") === "linen",
    fallback: (page) => visible(page, `main ${GRID_PLACEHOLDER}`),
    content: (page) => visible(page, `[data-slot="search-results"] ${GRID}`),
    around: { header: HEADER, form: 'main form[role="search"]' },
  });
  expect(result.around).toContain("header");
  expect(result.moved).toEqual([]);
  expect(result.cls, result.shifts.join("\n")).toBeLessThanOrEqual(CLS_BUDGET);
});

test("an empty cart reveals from its placeholder, nothing above it moved", async ({ page }) => {
  await page.goto("/default/e2e/reveal-links.test");
  await page.waitForLoadState("networkidle");
  const result = await revealLoader(page, {
    link: page.getByRole("link", { name: "Open the cart page" }),
    url: (url) => url.pathname === "/cart",
    // The summary read no cart (no cookie): the empty cart's box, not a line (D-123).
    fallback: (page) =>
      visible(page, 'main [aria-busy="true"] [data-slot="product-card-placeholder"]').first(),
    content: (page) => visible(page, '[data-slot="cart-empty"]'),
    around: { header: HEADER, title: "main h1" },
  });
  expect(result.around).toEqual(["header", "title"]);
  expect(result.moved).toEqual([]);
  expect(result.cls, result.shifts.join("\n")).toBeLessThanOrEqual(CLS_BUDGET);
});

// A board cart with three lines (its recordings are the same from run to run, unlike a new guest
// cart's): the summary the page reads on showing gives the line count, so the cart page's hole
// draws three placeholder lines. `e2e-board-cart` also has a coupon: its discount row and chip are
// not known before the cart is read, so they appear inside the summary when it arrives.
for (const cart of ["e2e-board-cart-nocoupon", "e2e-board-cart"]) {
  test(`a cart with lines reveals them from their placeholders, nothing above them moved (${cart})`, async ({
    page,
    context,
  }) => {
    await setCartCookie(context, cart);
    await page.goto("/default/e2e/reveal-links.test");
    await expect(page.locator('[data-slot="cart-count"]')).toHaveText("4");
    const result = await revealLoader(page, {
      link: page.getByRole("link", { name: "Open the cart page" }),
      url: (url) => url.pathname === "/cart",
      fallback: (page) => visible(page, 'main [data-slot="cart-page"][aria-busy="true"]'),
      content: (page) => visible(page, 'main [data-slot="cart-page"]:not([aria-busy])'),
      around: { header: HEADER, title: "main h1" },
    });
    expect(result.around).toEqual(["header", "title"]);
    expect(result.moved).toEqual([]);
    expect(result.cls, result.shifts.join("\n")).toBeLessThanOrEqual(CLS_BUDGET);
    await expect(page.locator('main [data-slot="cart-line"]')).toHaveCount(3);
  });
}

// The checkout (P6-13): its hole's placeholder is the three steps' heads and the summary's heading,
// whose lines and form follow with the quote; nothing above them moves (the reduced header, the
// heading), and what is below or inside them may.
test("the checkout reveals the quote from its placeholder, nothing above it moved", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  await page.goto("/default/e2e/reveal-links.test");
  await page.waitForLoadState("networkidle");
  const result = await revealLoader(page, {
    link: page.getByRole("link", { name: "Open the checkout" }),
    url: (url) => url.pathname === "/checkout",
    fallback: (page) => visible(page, 'main [data-slot="checkout"][aria-busy="true"]'),
    content: (page) => visible(page, 'main [data-slot="checkout"]:not([aria-busy])'),
    around: { header: HEADER, title: "main h1" },
  });
  expect(result.around).toEqual(["header", "title"]);
  expect(result.moved).toEqual([]);
  expect(result.cls, result.shifts.join("\n")).toBeLessThanOrEqual(CLS_BUDGET);
  await expect(page.locator('main [data-slot="checkout-step"]')).toHaveCount(3);
});

// A full load of the cart (D-123): the browser's last line count (`sf_cart_lines`) makes the
// placeholder streamed before the cart the cart's own: three lines, or the empty cart for none, and
// for a visitor with no cookie at all, who never had a cart (D-181).
for (const [hint, cart] of [
  ["3", "e2e-board-cart-nocoupon"],
  ["0", null],
  [null, null],
] as const) {
  test(`a full load of the cart draws the hinted placeholder (sf_cart_lines=${hint ?? "none"})`, async ({
    page,
    context,
    baseURL,
  }) => {
    if (cart) await setCartCookie(context, cart);
    if (hint !== null) {
      await context.addCookies([{ name: "sf_cart_lines", value: hint, url: baseURL! }]);
    }
    const html = await (await page.request.get("/cart")).text();
    const lines = html.match(
      /data-slot="cart-line-name"[^>]*><span aria-hidden="true" data-slot="placeholder"/g,
    );
    // The static shell's own placeholder (one line: it knows nothing) comes first; the hinted one
    // streams right after it, in the same response, before the cart.
    if (hint !== "3") {
      expect(lines).toHaveLength(1);
      expect(html).toContain('data-slot="product-card-placeholder"');
    } else {
      expect(lines).toHaveLength(1 + 3);
    }
  });
}

// A click to the cart before the badge's summary has answered (a slow connection): the browser's
// last line count draws the placeholder's lines (D-123), not a guess.
test("a click to the cart before the summary answers draws the hinted lines", async ({
  page,
  context,
  baseURL,
}) => {
  await setCartCookie(context, "e2e-board-cart-nocoupon");
  await context.addCookies([{ name: "sf_cart_lines", value: "3", url: baseURL! }]);
  // The summary is a Server Action: hold every action, so it never answers.
  await page.route("**/*", (route) =>
    route.request().method() === "POST" && route.request().headers()["next-action"]
      ? new Promise(() => {})
      : route.fallback(),
  );
  await page.goto("/default/e2e/reveal-links.test");
  const link = page.getByRole("link", { name: "Open the cart page" });
  await link.hover();
  await page.waitForTimeout(1500);
  await instant(page, async () => {
    await link.dispatchEvent("click");
    await page.waitForURL((url) => url.pathname === "/cart");
    const placeholder = visible(page, 'main [data-slot="cart-page"][aria-busy="true"]');
    await expect(placeholder.locator('[data-slot="cart-line"]')).toHaveCount(3);
  });
});
