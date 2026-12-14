import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

// The navigation progress line (#553, D-193; approved by the owner in words, no board): a 2 px line
// along the top of the window, shown only while a click waits for its page and only after 200 ms of
// waiting, gone when the page commits, standing still under reduced motion. Against
// `/e2e/paging` of Shubo_E2eFixtures and its parent `/e2e`.

const CATEGORY = "/e2e/paging";
const PARENT = "/e2e";
const HOLD_MS = 1500;
const LINE = '[data-slot="navigation-pending"]';

type Frame = { at: number; line: boolean; transform: string; width: number; heading: string };

// Records every frame from the click on: whether the line is shown (opacity included), its
// transform and width, and which page heading is shown (the previous page stays in the DOM, hidden
// in the router's <Activity>, so only a shown heading counts).
async function recordFrames(page: Page) {
  await page.evaluate((selector) => {
    const w = window as unknown as { __frames: Frame[]; __t0: number };
    w.__frames = [];
    w.__t0 = -1;
    const tick = () => {
      if (w.__t0 >= 0) {
        const line = document.querySelector<HTMLElement>(selector);
        const shown = line?.checkVisibility({ opacityProperty: true }) ?? false;
        const heading = [...document.querySelectorAll<HTMLElement>("main h1")].find((h) =>
          h.checkVisibility(),
        );
        w.__frames.push({
          at: Math.round(performance.now() - w.__t0),
          line: shown,
          transform: line ? getComputedStyle(line).transform : "",
          width: line ? Math.round(line.getBoundingClientRect().width) : 0,
          heading: heading?.textContent?.trim() ?? "",
        });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    document.addEventListener("click", () => (w.__t0 = performance.now()), { capture: true });
  }, LINE);
}

const frames = (page: Page) =>
  page.evaluate(() => (window as unknown as { __frames: Frame[] }).__frames);

// Holds the navigation's own request for a path (not a prefetch) back by HOLD_MS.
async function holdNavigation(page: Page, path: string) {
  await page.route(
    (url) => url.pathname === path && url.searchParams.has("_rsc"),
    async (route) => {
      if (route.request().headers()["next-router-prefetch"] === undefined) {
        await new Promise((resolve) => setTimeout(resolve, HOLD_MS));
      }
      await route.continue();
    },
  );
}

const parentCrumb = (page: Page) =>
  page
    .getByRole("navigation", { name: en.category.breadcrumb })
    .getByRole("link", { name: "E2E fixtures", exact: true });

test.beforeEach(async ({ request }) => {
  expect((await request.get(PARENT)).ok()).toBe(true);
});

test("a click whose page was prefetched shows no line", async ({ page }) => {
  // The hover's full prefetch must carry both page segments, the listing's and the count's. On a
  // server that has not rendered the URL yet it carries only the route's App Shell (#153), and the
  // click then rightly waits, so the hover is tried again on a fresh load until both come.
  const pageSegment = (slot: string) =>
    page
      .waitForResponse(
        (response) => {
          const segment = response.request().headers()["next-router-segment-prefetch"] ?? "";
          return (
            new URL(response.url()).pathname === PARENT &&
            segment.endsWith("/__PAGE__") &&
            segment.includes("/@count/") === (slot === "count")
          );
        },
        { timeout: 5000 },
      )
      .then(() => true)
      .catch(() => false);
  let carried = false;
  for (let attempt = 0; attempt < 3 && !carried; attempt++) {
    const segments = Promise.all([pageSegment("listing"), pageSegment("count")]);
    await page.goto(CATEGORY);
    await parentCrumb(page).hover();
    carried = (await segments).every(Boolean);
  }
  expect(carried, "the hover's prefetch carried the page").toBe(true);
  await recordFrames(page);
  await parentCrumb(page).dispatchEvent("click");
  await expect(page.getByRole("heading", { level: 1, name: "E2E fixtures" })).toBeVisible();
  await page.waitForTimeout(400);
  const seen = await frames(page);
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.filter((frame) => frame.line)).toEqual([]);
});

for (const target of ["category", "product"] as const) {
  test(`a held click on a ${target} link shows the line after 200 ms, until the page commits`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 2400 });
    await page.goto(CATEGORY);
    await page.waitForLoadState("networkidle");
    // Dispatched, not performed with the mouse: no hover, so only the App Shell is prefetched.
    const link =
      target === "category"
        ? parentCrumb(page)
        : page
            .locator('main[data-template="category"] [data-slot="product-grid"] a[href]')
            .filter({ visible: true })
            .nth(10);
    const path = new URL((await link.getAttribute("href"))!, page.url()).pathname;
    const heading =
      target === "category"
        ? page.getByRole("heading", { level: 1, name: "E2E fixtures" })
        : page.locator('main[data-template="product"] h1').filter({ visible: true });
    await holdNavigation(page, path);
    await recordFrames(page);
    await link.dispatchEvent("click");
    await page.waitForURL((url) => url.pathname === path);
    await expect(heading).toBeVisible();
    await page.waitForTimeout(200);
    const seen = await frames(page);
    const firstLine = seen.find((frame) => frame.line);
    expect(firstLine, "the line is shown while the page is held").toBeDefined();
    // Not before 200 ms; then within a few frames of it.
    expect(seen.filter((frame) => frame.line && frame.at < 195)).toEqual([]);
    expect(firstLine!.at).toBeLessThan(400);
    // Shown until the new page is: the frames between show the old page and the line.
    const committed = seen.findIndex(
      (frame) => frame.heading !== "" && frame.heading !== "E2E paging",
    );
    expect(committed).toBeGreaterThan(0);
    expect(seen.slice(seen.indexOf(firstLine!), committed).every((frame) => frame.line)).toBe(true);
    // Gone once the page has committed.
    expect(seen.slice(committed + 1).filter((frame) => frame.line)).toEqual([]);
    await expect(page.locator(LINE)).toHaveCount(0);
    // It moves: its transform changes while it is shown.
    const shown = seen.filter((frame) => frame.line);
    expect(new Set(shown.map((frame) => frame.transform)).size).toBeGreaterThan(1);
  });
}

test("under reduced motion the line stands still across the window", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(CATEGORY);
  await page.waitForLoadState("networkidle");
  await holdNavigation(page, PARENT);
  await recordFrames(page);
  await parentCrumb(page).dispatchEvent("click");
  await page.waitForURL((url) => url.pathname === PARENT);
  await expect(page.getByRole("heading", { level: 1, name: "E2E fixtures" })).toBeVisible();
  const seen = await frames(page);
  const shown = seen.filter((frame) => frame.line);
  expect(shown.length, "the line is shown while the page is held").toBeGreaterThan(0);
  expect(seen.filter((frame) => frame.line && frame.at < 195)).toEqual([]);
  const viewport = page.viewportSize()!.width;
  for (const frame of shown) {
    expect(frame.transform).toBe("none");
    expect(frame.width).toBe(viewport);
  }
});
