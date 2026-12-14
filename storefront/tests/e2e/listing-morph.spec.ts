import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// The listing-to-product handoff (spec 07 section 8, spec 02 section 7; #544, D-187), on the
// fixtures' `e2e/paging` grid:
// - after the card's morph the product page's main image is never an empty box: it shows the card's
//   picture at once and its own file once that has loaded;
// - a card one screen below the viewport has its product page prefetched before it is scrolled to,
//   so its morph can run; one three screens down has not.
// The test serves the images itself: the fixture origin's media host does not resolve in the test
// environment, so no image would load at all. Every image requested after the click (the gallery's
// own, larger file) is held back, as a slow network would, so the card's picture has to stand in.

const LISTING = "/e2e/paging";
/** A real JPEG, so the images decode. */
const JPEG = readFileSync(path.join(process.cwd(), "tests/fixtures/media/hero-poster.jpg"));
/** How long the gallery's own file is held back. */
const GALLERY_DELAY_MS = 1500;

/** Serves every image; those requested once `slow()` is true are held back for GALLERY_DELAY_MS. */
async function serveImages(page: Page, slow: () => boolean = () => false) {
  await page.route(
    (url) => /\.(jpe?g|png|webp)$/i.test(url.pathname),
    async (route) => {
      if (slow()) await new Promise((resolve) => setTimeout(resolve, GALLERY_DELAY_MS));
      await route.fulfill({
        status: 200,
        body: JPEG,
        headers: { "content-type": "image/jpeg", "cache-control": "max-age=2678400, public" },
      });
    },
  );
}

/** Whether a successful `_rsc` response for `path` has completed in the page. */
function answered(page: Page, path: string) {
  return page.evaluate(
    (path) =>
      performance.getEntriesByType("resource").some((entry) => {
        const url = new URL(entry.name);
        const timing = entry as PerformanceResourceTiming;
        return (
          url.pathname === path &&
          url.searchParams.has("_rsc") &&
          timing.responseStatus >= 200 &&
          timing.responseStatus < 300
        );
      }),
    path,
  );
}

test("after the morph the product page shows the card's picture at once, then its own", async ({
  page,
  request,
}) => {
  expect((await request.get(LISTING)).ok()).toBe(true);
  let clicked = false;
  await serveImages(page, () => clicked);
  await page.goto(LISTING, { waitUntil: "load" });
  const link = page.locator('main [data-slot="product-grid"] [data-slot="product-card"] a').first();
  const path = (await link.getAttribute("href"))!;
  // Warm, as instant navigation assumes (link-prefetch.spec.ts): a product page never rendered
  // answers its first prefetch with the route's shell only while it renders.
  expect((await request.get(path)).ok()).toBe(true);
  expect((await request.get(path)).ok()).toBe(true);
  await page.reload({ waitUntil: "load" });
  await link.hover();
  await expect.poll(() => answered(page, path)).toBe(true);
  await expect(page.locator('main [data-slot="product-grid"] img').first()).toHaveJSProperty(
    "complete",
    true,
  );

  // Each frame from the click on: is the main image's box empty, or which picture does it show?
  await page.evaluate(() => {
    const w = window as unknown as { __frames: string[]; __transitions: number };
    w.__frames = [];
    w.__transitions = 0;
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((...args: Parameters<typeof start>) => {
      w.__transitions++;
      return start(...args);
    }) as typeof document.startViewTransition;
    const tick = () => {
      const box = document.querySelector(
        'main[data-template="product"] [data-slot="gallery-image"]',
      );
      if (box) {
        const shown = [...box.querySelectorAll("img")].filter(
          (image) =>
            image.complete && image.naturalWidth > 0 && getComputedStyle(image).opacity !== "0",
        );
        const frame =
          shown.length === 0
            ? "empty"
            : shown.some((image) => image.dataset.slot === "gallery-interim")
              ? "card"
              : "own";
        if (w.__frames.at(-1) !== frame) w.__frames.push(frame);
      }
      if (w.__frames.at(-1) !== "own") requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  clicked = true;
  await link.dispatchEvent("click");
  await page.waitForURL((url) => url.pathname === path);
  const box = page.locator('main[data-template="product"] [data-slot="gallery-image"]');
  await expect(box.locator('[data-slot="gallery-interim"]')).toHaveCount(0, {
    timeout: GALLERY_DELAY_MS + 10_000,
  });
  const frames = await page.evaluate(() => (window as unknown as { __frames: string[] }).__frames);
  // The morph ran, and the box went from the card's picture straight to its own image.
  expect(
    await page.evaluate(() => (window as unknown as { __transitions: number }).__transitions),
  ).toBe(1);
  expect(frames).toEqual(["card", "own"]);
  await expect(box.locator("picture img")).not.toHaveClass(/opacity-0/);
});

test("a card one screen below the viewport has its page prefetched before it is scrolled to", async ({
  page,
  request,
}) => {
  expect((await request.get(LISTING)).ok()).toBe(true);
  await serveImages(page);
  // The product page's own segment: an App Shell prefetch carries only the route's tree.
  const pages: string[] = [];
  page.on("requestfinished", (finished) => {
    const segment = finished.headers()["next-router-segment-prefetch"] ?? "";
    if (segment.endsWith("/__PAGE__")) pages.push(new URL(finished.url()).pathname);
  });
  await page.goto(LISTING, { waitUntil: "load" });
  const height = page.viewportSize()!.height;
  const cards = page.locator('main [data-slot="product-grid"] [data-slot="product-card"] a');
  await expect(cards.nth(4)).toBeAttached();
  const tops = await cards.evaluateAll((links) =>
    links.map((link) => link.getBoundingClientRect().top),
  );
  // The first card wholly below next/link's own 200 px margin but within one screen, and one
  // beyond three screens.
  const near = tops.findIndex((top) => top > height + 200 && top < 2 * height);
  const far = tops.findIndex((top) => top > 3 * height);
  expect(near).toBeGreaterThan(0);
  const nearPath = (await cards.nth(near).getAttribute("href"))!;
  await expect.poll(() => pages.includes(nearPath), { timeout: 15_000 }).toBe(true);
  expect(await answered(page, nearPath)).toBe(true);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  if (far !== -1) {
    const farPath = (await cards.nth(far).getAttribute("href"))!;
    expect(pages).not.toContain(farPath);
  }
});
