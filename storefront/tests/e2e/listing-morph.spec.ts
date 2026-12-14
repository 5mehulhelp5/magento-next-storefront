import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { PNG } from "pngjs";

// The listing-to-product handoff (spec 07 section 8; #544, D-190), from a search result: after the
// card's morph the product page's main image is never an empty box. It shows the card's picture at
// once and its own file once that has loaded and decoded, with no painted frame between the two
// (#606: removed at the file's `load`, the card's picture left one frame without either picture).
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
/**
 * The gallery's own file: a large picture of noise, so that it differs from the card's on screen
 * and takes a while to decode, as a phone takes with the real file. Its `load` then comes frames
 * before it can be painted (#606).
 */
const OWN = noise(1600, 2000);
/** How long the gallery's own file is held back. */
const GALLERY_DELAY_MS = 2500;
/** Two frames of the box differ by at most this much (mean of the absolute grey differences). */
const SAME = 4;

/** A PNG of seeded grey noise. */
function noise(width: number, height: number): Buffer {
  const png = new PNG({ width, height });
  let seed = 606;
  for (let i = 0; i < png.data.length; i += 4) {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    const grey = seed % 256;
    png.data[i] = grey;
    png.data[i + 1] = grey;
    png.data[i + 2] = grey;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

type Box = { x: number; y: number; width: number; height: number };
/** One painted frame of the box: grey levels on a grid over its middle, and when it was painted. */
type Frame = { at: number; grey: number[] };

/**
 * Records every frame the browser paints (CDP's screencast) until `stop`, which keeps of each the
 * grey levels on a 24 × 30 grid over the middle of `box` (CSS pixels, the viewport's).
 */
async function recordPaints(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const shots: { at: number; data: string }[] = [];
  cdp.on("Page.screencastFrame", (frame) => {
    shots.push({ at: frame.metadata.timestamp ?? 0, data: frame.data });
    void cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
  const viewport = page.viewportSize();
  return {
    async stop(box: Box | null): Promise<Frame[]> {
      await cdp.send("Page.stopScreencast");
      await cdp.detach();
      if (!box || !viewport) throw new Error("no box to read the frames in");
      return shots.map(({ at, data }) => {
        const png = PNG.sync.read(Buffer.from(data, "base64"));
        const scale = png.width / viewport.width;
        const grey: number[] = [];
        for (let row = 0; row < 30; row++) {
          for (let column = 0; column < 24; column++) {
            const x = Math.round((box.x + box.width * (0.2 + (0.6 * column) / 23)) * scale);
            const y = Math.round((box.y + box.height * (0.2 + (0.6 * row) / 29)) * scale);
            const i = (Math.min(y, png.height - 1) * png.width + Math.min(x, png.width - 1)) * 4;
            grey.push((png.data[i]! + png.data[i + 1]! + png.data[i + 2]!) / 3);
          }
        }
        return { at, grey };
      });
    },
  };
}

function difference(a: Frame, b: Frame): number {
  return a.grey.reduce((sum, grey, i) => sum + Math.abs(grey - b.grey[i]!), 0) / a.grey.length;
}

/** A frame for the failure message: when, its mean grey level and how much it varies. */
function describeFrame(frame: Frame): string {
  const mean = frame.grey.reduce((sum, grey) => sum + grey, 0) / frame.grey.length;
  const spread = Math.sqrt(
    frame.grey.reduce((sum, grey) => sum + (grey - mean) ** 2, 0) / frame.grey.length,
  );
  return `${frame.at.toFixed(3)}: mean ${mean.toFixed(1)}, spread ${spread.toFixed(1)}`;
}

/** Serves every image; those requested once `slow()` is true are held back for GALLERY_DELAY_MS. */
async function serveImages(page: Page, slow: () => boolean = () => false) {
  await page.route(
    (url) => /\.(jpe?g|png|webp)$/i.test(url.pathname),
    async (route) => {
      const held = slow();
      if (held) await new Promise((resolve) => setTimeout(resolve, GALLERY_DELAY_MS));
      await route.fulfill({
        status: 200,
        body: held ? OWN : JPEG,
        headers: {
          "content-type": held ? "image/png" : "image/jpeg",
          "cache-control": "max-age=2678400, public",
        },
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

test("after the morph the product page shows the card's picture at once, then its own, with no frame between", async ({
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

  // The morph is counted, and its end noted, so the record below starts once the card's picture
  // stands in the box.
  await page.evaluate(() => {
    const w = window as unknown as { __transitions: number; __morphDone: boolean };
    w.__transitions = 0;
    w.__morphDone = false;
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((...args: Parameters<typeof start>) => {
      w.__transitions++;
      const transition = start(...args);
      void transition.finished.finally(() => (w.__morphDone = true));
      return transition;
    }) as typeof document.startViewTransition;
  });
  clicked = true;
  // A real click, as the design system's morph check makes: the morph also ran for it there.
  await link.click();
  await page.waitForURL((url) => url.pathname === path);
  const box = page.locator('main[data-template="product"] [data-slot="gallery-image"]');
  await expect(box.locator('[data-slot="gallery-interim"]')).toHaveCount(1);
  await page.waitForFunction(() => (window as unknown as { __morphDone: boolean }).__morphDone);
  expect(
    await page.evaluate(() => (window as unknown as { __transitions: number }).__transitions),
  ).toBe(1);

  // From here until the gallery's own file has replaced the card's picture: every frame the browser
  // paints (its screencast, #606) and, each animation frame, the box's size and which images show.
  const painted = await recordPaints(page);
  await page.evaluate(() => {
    const w = window as unknown as { __states: string[] };
    w.__states = [];
    const tick = () => {
      const box = document.querySelector(
        'main[data-template="product"] [data-slot="gallery-image"]',
      );
      if (box) {
        const { width, height } = box.getBoundingClientRect();
        const shown = [...box.querySelectorAll("img")]
          .map((image) => `${image.dataset.slot ?? "own"}@${getComputedStyle(image).opacity}`)
          .join(",");
        const state = `${Math.round(width)}x${Math.round(height)} ${shown}`;
        if (w.__states.at(-1) !== state) w.__states.push(state);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await expect(box.locator('[data-slot="gallery-interim"]')).toHaveCount(0, {
    timeout: GALLERY_DELAY_MS + 10_000,
  });
  // A few frames more, so the frame after the swap is in the record.
  await page.waitForTimeout(500);
  const frames = await painted.stop(await box.boundingBox());
  const states = await page.evaluate(() => (window as unknown as { __states: string[] }).__states);
  // The box keeps its size, and the gallery's image is transparent until the card's picture goes.
  const size = states[0]?.split(" ")[0];
  expect(size).toMatch(/^\d+x\d+$/);
  expect(states).toEqual([`${size} gallery-interim@1,own@0`, `${size} own@1`]);
  // Every painted frame of the box is the card's picture (the first) or the gallery's own (the
  // last), never anything between: no frame without a picture, and no fade.
  expect(frames.length).toBeGreaterThanOrEqual(2);
  const first = frames[0]!;
  const last = frames.at(-1)!;
  expect(difference(first, last)).toBeGreaterThan(SAME);
  const between = frames.filter(
    (frame) => difference(frame, first) > SAME && difference(frame, last) > SAME,
  );
  expect(between.map((frame) => describeFrame(frame))).toEqual([]);
  await expect(box.locator("picture img")).not.toHaveClass(/opacity-0/);
});
