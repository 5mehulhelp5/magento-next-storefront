import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { en } from "@/messages/en";
import { ACCEPTANCE } from "@/tests/fixtures/cms/acceptance-tree";

import { serveHeroMedia } from "./support/media";

// The two blocks that move (#227; spec 04, section 4.4; spec 07, section 6; spec 11, section 1.1;
// D-087, D-097), in both projects, on the test page that renders the acceptance tree with the live
// renderer: the Hero's background video after its poster, and the BrandStrip, which no longer moves
// (D-196).

const PAGE = "/default/e2e/cms-acceptance.test";
const DESKTOP = { width: 1440, height: 900 };
const m = en.blocks;

function strip(page: Page): Locator {
  return page.locator('[data-block="brand-strip"]');
}

test.describe("BrandStrip", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(DESKTOP);
  });

  test("shows the store's brands from Magento once each, still, linking to its search (D-196)", async ({
    page,
  }) => {
    await page.goto(PAGE);
    await strip(page).scrollIntoViewIfNeeded();
    await expect(strip(page).getByRole("heading", { level: 2 })).toHaveText(
      ACCEPTANCE.brandsHeading,
    );
    const list = strip(page).getByRole("list", { name: m.brandStrip.list });
    await expect(list.getByRole("link")).toHaveText(["Northlane", "Atelier Vale", "Common Thread"]);
    await expect(list.getByRole("link", { name: "Atelier Vale" })).toHaveAttribute(
      "href",
      /^\/search\?q=Atelier%20Vale&brand=\d+$/,
    );
    // Nothing moves, so nothing needs pausing (WCAG 2.2.2).
    expect(
      await strip(page).evaluate((element) => element.getAnimations({ subtree: true }).length),
    ).toBe(0);
    await expect(strip(page).getByRole("button")).toHaveCount(0);
    // Tab reaches each brand once, in order.
    await list.getByRole("link", { name: "Northlane" }).focus();
    await page.keyboard.press("Tab");
    await expect(list.getByRole("link", { name: "Atelier Vale" })).toBeFocused();
  });
});

test.describe("Hero video", () => {
  const video = (page: Page) => page.locator('[data-block="hero"] [data-slot="hero-video"]');
  const poster = (page: Page) => page.locator('[data-block="hero"]').getByRole("img");

  test("plays after the page's load, over the poster, which stays the page's LCP image", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    const requests = await serveHeroMedia(page);
    await page.goto(PAGE);
    await expect(video(page)).toHaveAttribute("data-shown", "");
    await expect.poll(() => video(page).evaluate((v: HTMLVideoElement) => !v.paused)).toBe(true);
    expect(requests).toHaveLength(1);

    const [loopStart, loadStart] = await page.evaluate(() => {
      const loop = performance
        .getEntriesByType("resource")
        .find((entry) => entry.name.endsWith("/hero-loop.webm"));
      const navigation = performance.getEntriesByType(
        "navigation",
      )[0] as PerformanceNavigationTiming;
      return [loop?.startTime ?? -1, navigation.loadEventStart];
    });
    expect(loadStart).toBeGreaterThan(0);
    expect(loopStart).toBeGreaterThanOrEqual(loadStart);

    // After the video shows, so a frame of it could have become a candidate.
    await page.waitForTimeout(500);
    const lcp = await page.evaluate(
      () =>
        new Promise<{ tag: string; url: string }>((resolve) => {
          new PerformanceObserver((list) => {
            const last = list.getEntries().at(-1) as PerformanceEntry & {
              element?: Element;
              url?: string;
            };
            resolve({ tag: last.element?.tagName ?? "", url: last.url ?? "" });
          }).observe({ type: "largest-contentful-paint", buffered: true });
        }),
    );
    expect(lcp).toEqual({ tag: "IMG", url: expect.stringContaining("linen-edit.png") });
  });

  test("its Pause button stops the loop and plays it again (WCAG 2.2.2)", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await serveHeroMedia(page);
    await page.goto(PAGE);
    const pause = page.getByRole("button", { name: m.hero.pauseVideo });
    await pause.click();
    await expect.poll(() => video(page).evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    const play = page.getByRole("button", { name: m.hero.playVideo });
    await page.waitForTimeout(300);
    expect(await video(page).evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    await play.click();
    await expect.poll(() => video(page).evaluate((v: HTMLVideoElement) => !v.paused)).toBe(true);
  });

  test("pauses while off screen", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await serveHeroMedia(page);
    await page.goto(PAGE);
    await expect.poll(() => video(page).evaluate((v: HTMLVideoElement) => !v.paused)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(() => video(page).evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  });

  for (const [what, setUp] of [
    ["on a phone", (page: Page) => page.setViewportSize({ width: 390, height: 844 })],
    [
      "under reduced motion",
      async (page: Page) => {
        await page.setViewportSize(DESKTOP);
        await page.emulateMedia({ reducedMotion: "reduce" });
      },
    ],
  ] as const) {
    test(`never loads ${what}: the poster only`, async ({ page }) => {
      await setUp(page);
      const requests = await serveHeroMedia(page);
      await page.goto(PAGE);
      await page.waitForLoadState("load");
      await expect(poster(page)).toBeVisible();
      await page.waitForTimeout(1000);
      expect(requests).toEqual([]);
      await expect(video(page)).toBeHidden();
      await expect(page.getByRole("button", { name: m.hero.pauseVideo })).toHaveCount(0);
    });
  }
});
