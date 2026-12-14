import { expect, test } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";

import { RESUME_MARKER } from "../support/static-shell-html";

// What a shopper is shown first, measured in the browser (#564). The static-shell tests
// (static-shell.spec.ts) read the shell with React's out-of-place segments moved into place, on
// D-061's premise that `$RC` shows them before anything else arrives. React 19.3 batches those
// reveals: the first batch waits for an animation frame and each later one until 300 ms after the
// one before (#553), so the boundary's fallback paints first, and without JavaScript the segment
// stays hidden. These tests read neither helper: the prelude as served, and the page as it paints.
//
// The category's frame and the product's section are written out of place today, which is the bug
// #553 describes; whether it changes is the owner's decision there (option 1). So each test is marked
// as failing, with the measurements, right before its one assertion: a broken setup still fails
// the run, and the day the region is in the first paint the test passes and Playwright reports it,
// so the mark is removed. The home and CMS pages hold their content inline (#334) and need no case.
//
// The first-paint case is a returning shopper on a slow connection: the page's stylesheets and
// scripts are cached (a first load), then the document comes at 400 kbit/s with 100 ms latency. Its
// bytes then decide the race, not the CPU: React's first reveal batch (the header's menus) is shown
// on the first frame, and the frame's `$RC` arrives a segment's worth of bytes later, into the hold.
// Measured on the fixture-origin build, four workers, 15 runs a page: /e2e first paint 160–224 ms,
// header and block shown 496–550 ms; /e2e-virtual 172–232 ms and 506–546 ms. With CPU throttling
// instead (Lighthouse's mobile profile, as #553 measured), the inline scripts wait for the
// stylesheets and then run in one burst, and a reveal called before the burst's first animation
// frame joins the first batch: the product won that race in 2 of 20 runs and the category in 2 of
// 15 on four workers, which would make an expected failure flaky.

const PAGES = [
  {
    name: "a category's header and CMS block",
    path: "/e2e",
    regions: ['[data-slot="category-header"]', '[data-slot="category-block"]'],
    hidden: "#553: written out of place, so hidden without JavaScript (both, every run)",
    late:
      "#553: the frame placeholder paints first. 15 runs on four workers: first paint " +
      "160–224 ms, header and block shown 496–550 ms; #553, mobile throttling: 1776 ms against " +
      "2081 ms, 0 of 5 in time",
  },
  {
    name: "a product's section and content block",
    path: "/e2e-virtual",
    regions: ['[data-slot="product-summary"]', '[data-slot="product-content-block"]'],
    hidden: "#553: written out of place, so hidden without JavaScript (both, every run)",
    late:
      "#553: the product placeholder paints first. 15 runs on four workers: first paint " +
      "172–232 ms, section and block shown 506–546 ms; #553, mobile throttling: 1748 ms against " +
      "2077 ms, 0 of 5 in time",
  },
] as const;

/**
 * Requests `path` once, so a page generated on its first request (a parameter generateStaticParams
 * did not list) is judged by its own shell rather than the route's fallback, as `warm: true` does in
 * static-shell.ts. The first request for such a URL is #553's to decide and is not tested here.
 */
async function warm(request: APIRequestContext, path: string) {
  expect((await request.get(path)).status()).toBe(200);
}

for (const target of PAGES) {
  test.describe(target.name, () => {
    test("is visible in the prelude as served, without JavaScript", async ({
      browser,
      request,
    }) => {
      await warm(request, target.path);
      const response = await request.get(target.path);
      expect(response.status()).toBe(200);
      expect(response.headers()["x-nextjs-postponed"]).toBe("1");
      const document = await response.text();
      const cut = document.indexOf(RESUME_MARKER);
      expect(cut, "the prelude ends where the resumed render starts").toBeGreaterThan(0);
      const prelude = document.slice(0, cut);

      const context = await browser.newContext({ javaScriptEnabled: false });
      try {
        const page = await context.newPage();
        await page.route(
          (url) => url.pathname + url.search === target.path,
          (route) => route.fulfill({ status: 200, contentType: "text/html", body: prelude }),
        );
        await page.goto(target.path);
        const visible: Record<string, boolean> = {};
        for (const region of target.regions) {
          // Present in the prelude either way: the question is whether it is shown.
          await expect(page.locator(region)).toHaveCount(1);
          visible[region] = await page.locator(region).isVisible();
        }
        test.fail(true, target.hidden);
        expect(visible, `the regions of ${target.path} without JavaScript`).toEqual(
          Object.fromEntries(target.regions.map((region) => [region, true])),
        );
      } finally {
        await context.close();
      }
    });

    test("is shown at or before the first contentful paint", async ({ page, request }) => {
      await warm(request, target.path);
      // Cached stylesheets and scripts, then a slow document (see above).
      await page.goto(target.path, { waitUntil: "load" });
      await page.goto("about:blank");
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 100,
        downloadThroughput: (400 * 1024) / 8,
        uploadThroughput: (400 * 1024) / 8,
      });
      // When each region is first rendered in the document (a MutationObserver, so
      // the time is the change's, not the next frame's), and Paint Timing's first contentful paint.
      await page.addInitScript((regions: readonly string[]) => {
        const record = {
          fcp: null as number | null,
          shown: Object.fromEntries(regions.map((region) => [region, null as number | null])),
        };
        Object.assign(window, { __firstPaint: record });
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.name === "first-contentful-paint") record.fcp = entry.startTime;
          }
        }).observe({ type: "paint", buffered: true });
        const check = () => {
          for (const region of regions) {
            if (record.shown[region] !== null) continue;
            // Any match rendered (not under `hidden`, `display: none` or `visibility: hidden`).
            const shown = [...document.querySelectorAll(region)].some((element) =>
              element.checkVisibility({ visibilityProperty: true }),
            );
            if (shown) record.shown[region] = performance.now();
          }
        };
        new MutationObserver(check).observe(document, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["hidden", "style"],
        });
      }, target.regions);

      // Not `load`: that would also wait for every image over the slow link.
      await page.goto(target.path, { waitUntil: "domcontentloaded" });
      for (const region of target.regions) await expect(page.locator(region)).toBeVisible();
      const record = await page.evaluate(
        () =>
          (
            window as unknown as {
              __firstPaint: { fcp: number | null; shown: Record<string, number | null> };
            }
          ).__firstPaint,
      );
      expect(record.fcp, "first contentful paint was recorded").not.toBeNull();
      for (const region of target.regions) {
        expect(record.shown[region], `${region} was shown`).not.toBeNull();
      }

      const fcp = Math.round(record.fcp!);
      const late = target.regions
        .filter((region) => record.shown[region]! > record.fcp!)
        .map((region) => `${region} at ${Math.round(record.shown[region]!)} ms`);
      test.fail(true, target.late);
      expect(late, `shown after the first contentful paint, ${fcp} ms, on ${target.path}`).toEqual(
        [],
      );
    });
  });
}
