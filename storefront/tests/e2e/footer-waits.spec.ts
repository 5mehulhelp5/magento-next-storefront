import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { loadStaticShell } from "./support/static-shell";

// A full load of a search page (#570) or of the cart with no cart (#576; skeleton audit,
// docs/research/19-skeletons.md sections 3.2 and 3.4): the document's static shell is the response
// held where the search or the cart has not answered, so its placeholders show; the loaded page is
// the same URL once everything has arrived. Neither placeholder can have the content's height (a
// search's answer is unknown, and the shell cannot know the visitor's cart), so the footer waits:
// it keeps its box but is not painted while such a placeholder is on the page (the owner's choice).
// So the footer, which the audit measured moving into view or out of it, either is not painted in
// the held state or is where it is once loaded, and the layout-shift sum of an ordinary full load
// stays within spec 07's 0.01 budget. On the instant fixture origin the reveal sometimes comes
// before first paint, so the boxes are the check that always holds the response.

const TOLERANCE = 1;
const CLS_BUDGET = 0.01;

const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
} as const;

const PAGES = {
  "a search with results": "/search?q=downloadable",
  "a search with no results": "/search?q=qqzzxx",
  "the cart with no cart": "/cart",
  "a cancellation link that no longer works": "/sales/guest/view?action=cancel",
} as const;

type Viewport = (typeof VIEWPORTS)[keyof typeof VIEWPORTS];
type Footer = { top: number; painted: boolean };

/** The footer's top in page coordinates, and whether it is painted. */
function footer(page: Page): Promise<Footer> {
  return page.locator('[data-slot="footer"]').evaluate((element) => ({
    top: element.getBoundingClientRect().top + scrollY,
    painted: getComputedStyle(element).visibility === "visible",
  }));
}

async function held(browser: Browser, viewport: Viewport, path: string) {
  const context = await browser.newContext({ viewport, javaScriptEnabled: false });
  const page = await context.newPage();
  await loadStaticShell(page, context.request, path, { warm: true });
  await expect(page.locator('main [aria-busy="true"]').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const box = await footer(page);
  await context.close();
  return box;
}

async function loaded(browser: Browser, viewport: Viewport, path: string) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const sum = { value: 0 };
    (window as unknown as { __cls: typeof sum }).__cls = sum;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!entry.hadRecentInput) sum.value += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(path);
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await page.waitForTimeout(500);
  const box = await footer(page);
  const cls = await page.evaluate(
    () => (window as unknown as { __cls: { value: number } }).__cls.value,
  );
  await context.close();
  return { box, cls };
}

for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  for (const [name, path] of Object.entries(PAGES)) {
    test(`a full load of ${name} moves nothing in the first viewport (${device})`, async ({
      browser,
    }) => {
      const before = await held(browser, viewport, path);
      const after = await loaded(browser, viewport, path);
      expect(after.box.painted, "the loaded page's footer is painted").toBe(true);
      const inView = Math.min(before.top, after.box.top) < viewport.height;
      expect
        .soft(
          before.painted && inView ? Math.abs(before.top - after.box.top) : 0,
          `the footer's top: ${Math.round(before.top)} px held (${before.painted ? "painted" : "not painted"}), ${Math.round(after.box.top)} px loaded, viewport ${viewport.height} px`,
        )
        .toBeLessThanOrEqual(TOLERANCE);
      expect.soft(after.cls, "the full load's layout-shift sum").toBeLessThanOrEqual(CLS_BUDGET);
    });
  }
}
