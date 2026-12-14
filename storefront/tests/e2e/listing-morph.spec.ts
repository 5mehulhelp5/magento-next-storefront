import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// The listing-to-product handoff (spec 07 section 8; #544, D-190), from a search result: after the card's morph the product page's main image is never an empty box. It shows the
// card's picture at once and its own file once that has loaded.
// The test serves the images itself: the fixture origin's media host does not resolve in the test
// environment, so no image would load at all. Every image requested after the click (the gallery's
// own, larger file) is held back, as a slow network would, so the card's picture has to stand in.
// Playwright turns the browser's HTTP cache off once `page.route` is in use, so the stand-in here
// comes from the document's memory image cache; the case where neither cache holds the card's file
// (then the stand-in is itself requested) is not exercised.

// The design system's morph check's pair (tests/design/interactions/morph.ts): a search result whose
// card shows the same file as its gallery's first image.
const LISTING = "/search?q=linen";
const PRODUCT = "/linen-wrap-dress";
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
  const link = page.locator(`article[data-slot="product-card"] a[href="${PRODUCT}"]`).first();
  const path = PRODUCT;
  // Warm, as instant navigation assumes (link-prefetch.spec.ts): a product page never rendered
  // answers its first prefetch with the route's shell only while it renders.
  expect((await request.get(path)).ok()).toBe(true);
  expect((await request.get(path)).ok()).toBe(true);
  await page.reload({ waitUntil: "load" });
  // The card's image must be on screen: the link arms the morph only for a visible card.
  await link.scrollIntoViewIfNeeded();
  // The hover's full prefetch, down to the page's own segment: a response for the route's tree alone
  // already counts as answered, and the page would then come too late to join the morph (#593).
  const pageSegment = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === path &&
      (response.request().headers()["next-router-segment-prefetch"] ?? "").endsWith("/__PAGE__"),
  );
  await link.hover();
  await pageSegment;
  await page.waitForLoadState("networkidle");
  expect(await answered(page, path)).toBe(true);
  // The card's copy of its image, laid over it on hover, must have loaded: the morph runs only then.
  await expect(
    page.locator(
      `article[data-slot="product-card"]:has(a[href="${PRODUCT}"]) [data-slot="product-card-image"] span[aria-hidden="true"] img`,
    ),
  ).toHaveJSProperty("complete", true);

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
  // A real click, as the design system's morph check makes: the morph also ran for it there.
  await link.click();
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
