import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "./support/cart";
import { hydrated } from "./support/hydration";

// The navigation progress line (#553, D-193; approved by the owner in words, no board): a 2 px line
// along the top of the window, shown only while a click waits for its page and only after 200 ms of
// waiting, gone when the page commits, standing still under reduced motion. Against
// `/e2e/paging` of Shubo_E2eFixtures and its parent `/e2e`.

const CATEGORY = "/e2e/paging";
const PARENT = "/e2e";
const PRODUCT = "/e2e-page-01";
const HOLD_MS = 1500;
const LINE = '[data-slot="navigation-pending"]';
/** The line's delay (`--animate-navigation-pending`, tokens.css). */
const DELAY_MS = 200;
/** The appearance after it takes 1 ms (`loader-appear`), and its clock stands still from then on. */
const APPEARED_MS = DELAY_MS + 1;
/** 200 ms of frames at the 60 a second a headless browser draws (a faster display allows less). */
const START_FRAMES = 12;

type Frame = {
  at: number;
  line: boolean;
  /** How long the line has waited, on its own clock: its animation's time; -1 without a line. */
  waited: number;
  /** When that animation started, after the click, both on the document's clock; -1 without a line. */
  started: number;
  /** The line's animations as they are, for a failure's message: name, start time, time, state. */
  animations: string;
  transform: string;
  width: number;
  heading: string;
  path: string;
  /** The history holds another entry or state than at the click: Next.js has committed the page. */
  recorded: boolean;
};

// Records every frame from the click on: whether the line is shown (opacity included), its
// transform and width, and which page heading is shown (the previous page stays in the DOM, hidden
// in the router's <Activity>, so only a shown heading counts). The line's delay is read from its own
// animation, not from `at`: an animation starts on the document's clock, which stands at a frame's
// time and was 7 to 86 ms behind `performance.now()` at the click (60 runs on a loaded machine), so
// 200 ms of the line's waiting can read as 192 ms after the click (#643).
async function recordFrames(page: Page) {
  await page.evaluate((selector) => {
    const w = window as unknown as {
      __frames: Frame[];
      __t0: number;
      __entry: unknown;
      __clock: number;
    };
    w.__frames = [];
    w.__t0 = -1;
    const tick = () => {
      if (w.__t0 >= 0) {
        const line = document.querySelector<HTMLElement>(selector);
        const animations = line?.getAnimations() ?? [];
        const animation = animations[0];
        const shown = line?.checkVisibility({ opacityProperty: true }) ?? false;
        const heading = [...document.querySelectorAll<HTMLElement>("main h1")].find((h) =>
          h.checkVisibility(),
        );
        w.__frames.push({
          at: Math.round(performance.now() - w.__t0),
          line: shown,
          waited: Number(animation?.currentTime ?? -1),
          started: animation?.startTime == null ? -1 : Number(animation.startTime) - w.__clock,
          animations: animations
            .map((a) =>
              [
                (a as CSSAnimation).animationName,
                a.startTime,
                a.currentTime,
                a.pending ? "pending" : a.playState,
              ].join(" "),
            )
            .join(", "),
          transform: line ? getComputedStyle(line).transform : "",
          width: line ? Math.round(line.getBoundingClientRect().width) : 0,
          heading: heading?.textContent?.trim() ?? "",
          path: location.pathname,
          recorded: history.state !== w.__entry,
        });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    document.addEventListener(
      "click",
      () => {
        w.__entry = history.state;
        w.__t0 = performance.now();
        w.__clock = Number(document.timeline.currentTime);
      },
      { capture: true },
    );
  }, LINE);
}

/** The frames that show the line before it has waited 200 ms from the click on. */
const early = (seen: Frame[]) =>
  seen.filter((frame) => frame.line && (frame.waited < DELAY_MS || frame.started < 0));

/**
 * The first of the wrong frames and the frame before it, on one line, or "" without any: a failed
 * run's log keeps only its last lines, and the cause of #658 was lost with the rest. With the frame
 * that first shows the new page, when given.
 */
function firstOf(seen: Frame[], wrong: Frame[], committed?: Frame): string {
  if (wrong.length === 0) return "";
  const at = seen.indexOf(wrong[0]!);
  return JSON.stringify({
    wrong: wrong.length,
    of: seen.length,
    before: seen[at - 1] ?? null,
    first: wrong[0],
    committed,
  });
}

/**
 * The line shows as soon as it may: it starts to wait within `START_FRAMES` frames of the click,
 * shows within as many again, and no frame hides it once it has waited its delay out. In the page's
 * own frames and the line's own clock, since a loaded machine draws frames late, not wrongly (#658).
 */
function expectPrompt(seen: Frame[]) {
  const waiting = seen.findIndex((frame) => frame.waited >= 0);
  expect(waiting, "the line waits from the click on").toBeGreaterThanOrEqual(0);
  expect(waiting, "frames until the line starts to wait").toBeLessThanOrEqual(START_FRAMES);
  const shown = seen.findIndex((frame) => frame.line);
  expect(shown, "frames until the line shows").toBeLessThanOrEqual(2 * START_FRAMES);
  const hidden = seen.find((frame) => frame.waited >= APPEARED_MS && !frame.line);
  expect(hidden && JSON.stringify(hidden), "the line hidden after its delay").toBeUndefined();
}

/**
 * No line for a page that does not wait for the server. It commits within the line's 200 ms, so none
 * shows; a browser too slow for that (its CPU slowed 4 times, it took 434 to 561 ms) rightly shows
 * one, after its 200 ms and until the commit (#658). The caller checks that the server was not
 * waited for.
 */
function expectNoWait(seen: Frame[], committed: number) {
  expect(committed, "the page committed").toBeGreaterThanOrEqual(0);
  expect(firstOf(seen, early(seen), seen[committed])).toBe("");
  const after = seen.slice(committed + 1).filter((frame) => frame.line);
  expect(firstOf(seen, after, seen[committed])).toBe("");
}

const frames = (page: Page) =>
  page.evaluate(() => (window as unknown as { __frames: Frame[] }).__frames);

// Holds the navigation's own request for a path (not a prefetch) back, by HOLD_MS or `until` told.
async function holdNavigation(
  page: Page,
  path: string,
  until = () => new Promise<void>((resolve) => setTimeout(resolve, HOLD_MS)),
) {
  await page.route(
    (url) => url.pathname === path && url.searchParams.has("_rsc"),
    async (route) => {
      if (route.request().headers()["next-router-prefetch"] === undefined) {
        await until();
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

// Whether a prefetch of PARENT brings a segment, arrived in full, within 5 s from now on.
const segment = (page: Page, matches: (name: string) => boolean) =>
  page
    .waitForResponse(
      (response) =>
        new URL(response.url()).pathname === PARENT &&
        matches(response.request().headers()["next-router-segment-prefetch"] ?? ""),
      { timeout: 5000 },
    )
    .then(async (response) => (await response.finished()) === null)
    .catch(() => false);
const layoutSegment = (page: Page) => segment(page, (name) => name.endsWith("/x-category/$d$uid"));
/** The page segments of the listing and of its count. */
const pageSegments = (page: Page) => [
  segment(page, (name) => name.endsWith("/__PAGE__") && !name.includes("/@count/")),
  segment(page, (name) => name.endsWith("/__PAGE__") && name.includes("/@count/")),
];

// From a product: from another category the hover's prefetch lacks the layout (#660, the test after
// this one).
test("a click whose page was prefetched shows no line", async ({ page }) => {
  // The hover's full prefetch must carry the layout and both page segments, the listing's and the
  // count's, arrived in full. On a server that has not rendered the URL yet it carries only the
  // route's App Shell (#153), and the click then rightly waits, so the hover is tried again on a
  // fresh load until all come.
  const link = page.locator(`main a[href="${PARENT}"]`).filter({ visible: true }).first();
  let carried = false;
  for (let attempt = 0; attempt < 3 && !carried; attempt++) {
    const segments = Promise.all([layoutSegment(page), ...pageSegments(page)]);
    await page.goto(PRODUCT);
    await link.hover();
    carried = (await segments).every(Boolean);
  }
  expect(carried, "the hover's prefetch carried the page").toBe(true);
  // The server's answer to the click is held to the end, so a page that commits did not wait for it.
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await holdNavigation(page, PARENT, () => released);
  await recordFrames(page);
  await link.dispatchEvent("click");
  await expect(page.getByRole("heading", { level: 1, name: "E2E fixtures" })).toBeVisible();
  await page.waitForTimeout(400);
  const seen = await frames(page);
  release();
  await page.unrouteAll({ behavior: "wait" });
  expectNoWait(
    seen,
    seen.findIndex((frame) => frame.heading === "E2E fixtures"),
  );
});

// Expected to fail until #660 is fixed: once a category page has settled, a hover on a link to another
// category never prefetches the target's layout, so the click waits for the server. When this test
// "passes unexpectedly", the gap is closed: remove `test.fail()`. It is called last, so a failure
// before the click still fails the run.
test("a category's prefetched link to another category does not wait for the server (#660)", async ({
  page,
}) => {
  // Settled: the link's own first prefetch, for being in view, has come and been worked through.
  const inView = segment(page, (name) => name === "/_tree");
  await page.goto(CATEGORY);
  expect(await inView, "the link in view prefetched its route").toBe(true);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1000);
  const segments = Promise.all(pageSegments(page));
  await parentCrumb(page).hover();
  expect(await segments, "the hover's prefetch carried the page segments").toEqual([true, true]);
  await page.waitForTimeout(500);
  await holdNavigation(page, PARENT, () => new Promise(() => {}));
  await parentCrumb(page).dispatchEvent("click");
  test.fail(true, "#660: the layout is not prefetched");
  await expect(page.getByRole("heading", { level: 1, name: "E2E fixtures" })).toBeVisible({
    timeout: 3000,
  });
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
    await hydrated(link);
    await link.dispatchEvent("click");
    await page.waitForURL((url) => url.pathname === path);
    await expect(heading).toBeVisible();
    await page.waitForTimeout(200);
    const seen = await frames(page);
    const firstLine = seen.find((frame) => frame.line);
    expect(firstLine, "the line is shown while the page is held").toBeDefined();
    // Not before 200 ms; then at once.
    expect(firstOf(seen, early(seen))).toBe("");
    expectPrompt(seen);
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
  await hydrated(parentCrumb(page));
  await parentCrumb(page).dispatchEvent("click");
  await page.waitForURL((url) => url.pathname === PARENT);
  await expect(page.getByRole("heading", { level: 1, name: "E2E fixtures" })).toBeVisible();
  const seen = await frames(page);
  const shown = seen.filter((frame) => frame.line);
  expect(shown.length, "the line is shown while the page is held").toBeGreaterThan(0);
  expect(firstOf(seen, early(seen))).toBe("");
  const viewport = page.viewportSize()!.width;
  for (const frame of shown) {
    expect(frame.transform).toBe("none");
    expect(frame.width).toBe(viewport);
  }
});

/** The line shows once it has waited 200 ms, on every frame until the page commits, then no more. */
async function expectLineUntil(page: Page, seen: Frame[], committed: number) {
  expect(committed, "the page committed").toBeGreaterThan(0);
  const firstLine = seen.findIndex((frame) => frame.line);
  expect(firstLine, "the line is shown while the page is held").toBeGreaterThanOrEqual(0);
  expect(firstOf(seen, early(seen))).toBe("");
  expectPrompt(seen);
  expect(seen.slice(firstLine, committed).every((frame) => frame.line)).toBe(true);
  expect(seen[committed - 1]!.at, "the page was held").toBeGreaterThan(HOLD_MS - 100);
  expect(seen.slice(committed + 1).filter((frame) => frame.line)).toEqual([]);
  await expect(page.locator(LINE)).toHaveCount(0);
}

// A link inside an overlay that closes on its click: the overlay, and the link with it, are gone
// while the page is still on its way, and the line must stay until the page commits (#603).
async function expectLineUntilCommit(page: Page, path: string) {
  await page.waitForURL((url) => url.pathname === path);
  await page.waitForTimeout(200);
  const seen = await frames(page);
  await expectLineUntil(
    page,
    seen,
    seen.findIndex((frame) => frame.path === path),
  );
}

async function openMenuDrawer(page: Page) {
  await page.locator('[data-slot="mobile-nav-trigger"]').click();
  const drawer = page.getByRole("dialog", { name: en.header.menu });
  await expect(drawer).toBeVisible();
  return drawer;
}

// The link clicked in an overlay is gone from the document once the overlay has closed.
async function expectUnmounted(page: Page, link: ReturnType<Page["locator"]>) {
  const handle = await link.elementHandle();
  return async () => {
    await expect.poll(() => handle!.evaluate((element) => element.isConnected)).toBe(false);
  };
}

// A navigation that ends on the address it started from (the page's own link, a redirect back to
// it): the line shows while it waits and goes with the frame that records it in the history, well
// before its 15 s limit. Not a time after the hold: how long the server then takes to answer is the
// machine's, not the line's (#646).
async function expectLineWhileHeld(page: Page) {
  const committed = (seen: Frame[]) => seen.findIndex((frame) => frame.recorded);
  await expect
    .poll(async () => committed(await frames(page)), { timeout: 10_000 })
    .toBeGreaterThan(0);
  await page.waitForTimeout(200);
  const seen = await frames(page);
  await expectLineUntil(page, seen, committed(seen));
}

test.describe("a link in an overlay that closes on its click", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the menu drawer on a phone", async ({ page }) => {
    await page.goto(CATEGORY);
    const drawer = await openMenuDrawer(page);
    // "New In" is also listed under a closed category; the top-level row is the shown one.
    const link = drawer.locator('a[href="/new-in"]').filter({ visible: true }).first();
    await expect(link).toBeVisible();
    const unmounted = await expectUnmounted(page, link);
    await holdNavigation(page, "/new-in");
    await recordFrames(page);
    // Dispatched: no hover or touch, so the drawer's links (prefetch on hover) are not prefetched.
    await link.dispatchEvent("click");
    await expect(drawer).toBeHidden();
    await unmounted();
    await expectLineUntilCommit(page, "/new-in");
  });

  // The page's own link in the drawer: Next.js commits it from its cache within about 60 ms, with no
  // request, while the drawer's closing still holds the link, so the line ends the ordinary way and
  // is not shown. Not a regression test for the orphaned line: the two after it are (a removed
  // link whose same-address navigation asks the server, and a redirect back); both fail when the
  // line waits only for the address to change (#603's third review).
  test("the menu drawer's link to the page it is on", async ({ page }) => {
    await page.goto("/new-in");
    const drawer = await openMenuDrawer(page);
    const link = drawer.locator('a[href="/new-in"]').filter({ visible: true }).first();
    const unmounted = await expectUnmounted(page, link);
    const asked: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname !== "/new-in" || !url.searchParams.has("_rsc")) return;
      if (request.headers()["next-router-prefetch"] === undefined) asked.push(url.href);
    });
    await recordFrames(page);
    await link.dispatchEvent("click");
    await expect(drawer).toBeHidden();
    await unmounted();
    await page.waitForTimeout(1000);
    const seen = await frames(page);
    expect(asked, "the click asks the server for nothing").toEqual([]);
    expectNoWait(
      seen,
      seen.findIndex((frame) => frame.recorded),
    );
    await expect(page.locator(LINE)).toHaveCount(0);
    await expect(page).toHaveURL(/\/new-in$/);
  });

  // A link to the page it is on that is gone at the click, on a page with a request-time part: the
  // navigation asks the server and ends on the same address. Next.js records it in the history's
  // state, and the line ends with it; waiting only for the address to change, it stood for 15 s.
  test("a removed link to the page it is on, whose navigation asks the server", async ({
    page,
  }) => {
    const path = "/default/e2e/orphan-link.test";
    await page.goto(path);
    const before = await page.getByTestId("rendered-at").textContent();
    await holdNavigation(page, path);
    await recordFrames(page);
    const again = page.getByRole("link", { name: "This page again" });
    await hydrated(again);
    await again.dispatchEvent("click");
    await expect(page.getByTestId("link-gone")).toBeVisible();
    await expect(page.getByTestId("rendered-at")).not.toHaveText(before!, { timeout: 5000 });
    await expectLineWhileHeld(page);
    await expect(page).toHaveURL(new RegExp(`${path.replace(".", "\\.")}$`));
  });

  test("a menu drawer link whose page redirects back to the one it is on", async ({ page }) => {
    await page.goto("/new-in");
    const drawer = await openMenuDrawer(page);
    const link = drawer.locator('a[href="/sale"]').filter({ visible: true }).first();
    const unmounted = await expectUnmounted(page, link);
    // The navigation's request answers, after the hold, with a redirect to the page already shown.
    await page.route(
      (url) => url.pathname === "/sale" && url.searchParams.has("_rsc"),
      async (route) => {
        if (route.request().headers()["next-router-prefetch"] !== undefined) {
          return route.continue();
        }
        await new Promise((resolve) => setTimeout(resolve, HOLD_MS));
        const target = new URL(route.request().url());
        target.pathname = "/new-in";
        return route.fulfill({ status: 307, headers: { location: target.toString() } });
      },
    );
    await recordFrames(page);
    await link.dispatchEvent("click");
    await expect(drawer).toBeHidden();
    await unmounted();
    await expectLineWhileHeld(page);
    await expect(page).toHaveURL(/\/new-in$/);
  });

  test("the cart drawer", async ({ page, context }) => {
    // A board cart, whose add and cart page the fixture origin has recorded (cart.spec.ts).
    await setCartCookie(context, "e2e-board-drawer");
    await page.goto("/linen-wrap-dress?color=10&size=31");
    const add = page.locator('[data-slot="add-to-cart"]:visible');
    await expect(add).toBeEnabled();
    await add.click();
    const drawer = page.locator('[data-slot="cart-drawer"]');
    await expect(drawer.locator('[data-slot="cart-line"][data-pending]')).toHaveCount(0);
    const view = drawer.getByRole("link", { name: en.cart.viewCart });
    await expect(view).toBeVisible();
    const unmounted = await expectUnmounted(page, view);
    await holdNavigation(page, "/cart");
    await recordFrames(page);
    await view.dispatchEvent("click");
    await expect(drawer).toBeHidden();
    await unmounted();
    await expectLineUntilCommit(page, "/cart");
  });

  // The line sits above the drawers and their overlay (z-index 60 against their 50).
  test("the line shows above an open drawer", async ({ page }) => {
    await page.goto(CATEGORY);
    await holdNavigation(page, PARENT);
    // Before that the browser follows the link itself, with a full load and no line.
    await hydrated(parentCrumb(page));
    await parentCrumb(page).dispatchEvent("click");
    await expect(page.locator(LINE)).toHaveCount(1);
    await openMenuDrawer(page);
    await page.waitForTimeout(300);
    // Hit-testing finds no element with `pointer-events: none`, so the line takes them for the probe.
    const top = await page.evaluate(() => {
      const line = document.querySelector<HTMLElement>('[data-slot="navigation-pending"]');
      if (!line) return "no line";
      line.style.pointerEvents = "auto";
      // Near the left edge: the line grows from there, a tenth of the width at first.
      return document.elementFromPoint(4, 1)?.getAttribute("data-slot") ?? "";
    });
    expect(top).toBe("navigation-pending");
  });
});

// A site path that answers with a file to save: the browser downloads it and the page stays, while
// Next.js keeps the link pending for good. The line stops at its limit (`NAVIGATION_PENDING_LIMIT_MS`,
// 15 s; the clock is run forward here) instead of staying at nine tenths (#603).
test("a link whose page is a download stops showing the line at its limit", async ({ page }) => {
  await page.clock.install();
  await page.route(
    (url) => url.pathname === "/media/e2e-attachment.pdf",
    (route) =>
      route.fulfill({
        status: 200,
        headers: {
          "content-type": "application/pdf",
          "content-disposition": 'attachment; filename="care-guide.pdf"',
        },
        body: "%PDF-1.4\n%%EOF\n",
      }),
  );
  await page.goto("/default/e2e/attachment-link.test");
  const guide = page.getByRole("link", { name: "The care guide" });
  await hydrated(guide);
  const download = page.waitForEvent("download");
  await guide.dispatchEvent("click");
  await download;
  await page.clock.runFor(1_000);
  await expect(page.locator(LINE)).toHaveCount(1);
  await expect(page).toHaveURL(/\/e2e\/attachment-link\.test$/);
  await page.clock.runFor(15_000);
  await expect(page.locator(LINE)).toHaveCount(0);
});
