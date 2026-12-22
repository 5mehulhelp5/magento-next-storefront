import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

import { test as base, expect } from "@playwright/test";
import type { Browser, BrowserContext, Page, TestInfo } from "@playwright/test";

import type { Board, Region } from "@/design/manifest";
import { BOARDS } from "@/design/manifest";
import {
  compareImages,
  compareLayout,
  diffClusters,
  subpixelShift,
} from "@/scripts/design/compare.mjs";
import { connectOptions, MASK_COLOUR } from "@/scripts/design/common.mjs";
import { extractInPage, normaliseLayout, STYLE_PROPERTIES } from "@/scripts/design/extract.mjs";

import { setCartCookie } from "../../e2e/support/cart";
import { ACCOUNT_STATES } from "../interactions/account-states";
import { SETUP } from "../interactions/setup";
import { serveEmail } from "./emails";

// The design tests' shared steps (spec 11, section 5): the browser check, a page in a board's state,
// a region's screenshot and element list, the comparisons, and the result files summary.md is
// written from (scripts/design.mjs). Playwright runs from storefront/ and loads specs as CommonJS,
// so paths start at process.cwd().

export const APP = process.cwd();
export const REFERENCE = path.join(APP, "design/reference");
export const OUT = path.join(APP, "test-results/design");
export const RESULTS = path.join(OUT, "results");
export const DIFFS = path.join(APP, "test-results/design/diffs");

/** Elements whose pixels and text are never compared on the page: images and video. */
const PAGE_SLOTS = ["img", "video", "picture"];

export type Scheme = "light" | "dark";

/**
 * The boards `--board` and `--page` narrow the run to (all of them when neither is given). A
 * `--board <file>@<scheme>` entry narrows that board to one scheme (check:local's smoke set, D-109).
 */
function boardFilters(): { board: string; scheme?: Scheme }[] {
  return (process.env.DESIGN_BOARDS ?? "")
    .split(",")
    .filter(Boolean)
    .map((value) => {
      const [board = "", scheme] = value.split("@");
      return { board, scheme: scheme as Scheme | undefined };
    });
}

const matches = (entry: Board, board: string) =>
  entry.board === board || entry.board === `${board}.dc.html`;

export function selectedBoards(): Board[] {
  const boards = boardFilters();
  const pages = (process.env.DESIGN_PAGES ?? "").split(",").filter(Boolean);
  return BOARDS.filter(
    (entry) =>
      (!boards.length || boards.some(({ board }) => matches(entry, board))) &&
      (!pages.length || pages.includes(entry.page)),
  );
}

/** The boards this run tests region by region: the selected boards that are active. */
export function activeBoards(): Board[] {
  return selectedBoards().filter((entry) => entry.status === "active");
}

/**
 * The schemes a board is tested in: its own, and dark when its export has a dark render; only the
 * scheme a `--board <file>@<scheme>` names, when one does.
 */
export function schemesOf(entry: Board): Scheme[] {
  const dark = existsSync(path.join(referenceDir(entry), "dark/layout.json"));
  const all: Scheme[] = dark && entry.theme === "light" ? ["light", "dark"] : [entry.theme];
  const filters = boardFilters().filter(({ board }) => matches(entry, board));
  if (!filters.length || filters.some(({ scheme }) => !scheme)) return all;
  return all.filter((scheme) => filters.some((filter) => filter.scheme === scheme));
}

export function referenceDir(entry: Board, scheme?: Scheme): string {
  const dir = path.join(REFERENCE, entry.page, entry.board.replace(/\.dc\.html$/, ""));
  return scheme && scheme !== entry.theme ? path.join(dir, scheme) : dir;
}

type Layout = ReturnType<typeof normaliseLayout>;

export function referenceLayout(entry: Board, scheme: Scheme, region: Region): Layout {
  const file = path.join(referenceDir(entry, scheme), "layout.json");
  const layout = JSON.parse(readFileSync(file, "utf8"));
  const list = layout.regions[region.name];
  if (!list) throw new Error(`${file} has no region ${region.name}; run pnpm design:export`);
  return list;
}

/** One result line for summary.md. */
export type Result = {
  board: string;
  title: string;
  scheme?: Scheme;
  region?: string;
  check: string;
  status: string;
  expectedFail?: number;
  pass: boolean;
  details: string[];
  images?: Record<string, string>;
};

export function record(result: Result) {
  mkdirSync(RESULTS, { recursive: true });
  const id = [result.board, result.scheme, result.region, result.check]
    .filter(Boolean)
    .join("--")
    .replace(/[^\w.-]+/g, "_");
  writeFileSync(path.join(RESULTS, `${id}.json`), `${JSON.stringify(result, null, 2)}\n`);
}

/**
 * The test object of the design project: every worker first checks that its browser is the pinned
 * image's Chromium on Linux (scripts/design/browser.mjs), so a macOS render is never compared.
 */
export const test = base.extend<
  object,
  { dockerBrowser: Browser; grayscaleBrowser: () => Promise<Browser> }
>({
  dockerBrowser: [
    async ({ browser }, use) => {
      const expected = String(process.env.DESIGN_CHROMIUM ?? "");
      if (!process.env.DESIGN_WS_ENDPOINT || !expected) {
        throw new Error("the design tests run only through pnpm test:design (the Docker browser)");
      }
      if (browser.version() !== expected) {
        throw new Error(`the browser is Chromium ${browser.version()}, expected ${expected}`);
      }
      const page = await browser.newPage();
      const agent = await page.evaluate(() => navigator.userAgent);
      await page.close();
      if (!/Linux/.test(agent)) throw new Error(`the browser is not the container's (${agent})`);
      await use(browser);
    },
    { scope: "worker", auto: true },
  ],
  // The container's browser launched with GRAYSCALE_ARGS, for boards whose `antialias` is
  // "grayscale" (spec 11, section 3.1); connected on first use.
  grayscaleBrowser: [
    async ({ playwright }, use) => {
      let browser: Browser | undefined;
      await use(async () => {
        browser ??= await playwright.chromium.connect(
          String(process.env.DESIGN_WS_ENDPOINT),
          connectOptions({ grayscale: true }),
        );
        if (browser.version() !== String(process.env.DESIGN_CHROMIUM)) {
          throw new Error(`the grayscale browser is Chromium ${browser.version()}`);
        }
        return browser;
      });
      await browser?.close();
    },
    { scope: "worker" },
  ],
});

/** The browser a board's checks render in: the grayscale one for an overlay board. */
export async function browserFor(
  entry: Board,
  browser: Browser,
  grayscaleBrowser: () => Promise<Browser>,
): Promise<Browser> {
  return entry.antialias === "grayscale" ? grayscaleBrowser() : browser;
}

export { expect };

export type StateOptions = {
  width: number;
  height: number;
  scheme: Scheme;
  reducedMotion?: "reduce" | "no-preference";
  /**
   * false: the router's prefetch requests are refused. The region and interaction checks hover
   * every link, and a hovered link prefetches its page, whose Magento requests the fixture origin
   * has recorded only for the pages the e2e tests visit; prefetching is the e2e tests' to check.
   * A path: only that page's prefetches go through (the card-to-product morph's product).
   */
  prefetch?: boolean | string;
};

export async function newContext(
  browser: Browser,
  testInfo: TestInfo,
  options: StateOptions,
): Promise<BrowserContext> {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    viewport: { width: options.width, height: options.height },
    deviceScaleFactor: 1,
    colorScheme: options.scheme,
    reducedMotion: options.reducedMotion ?? "reduce",
  });
  // The boards draw the shortcut's key cap as on a Mac (⌘K); the container's Chromium is Linux's.
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "platform", { get: () => "MacIntel" });
  });
  if (options.prefetch !== undefined && options.prefetch !== true) {
    const allowed = options.prefetch;
    await context.route("**/*", (route) =>
      route.request().headers()["next-router-prefetch"] &&
      new URL(route.request().url()).pathname !== allowed
        ? route.abort()
        : route.fallback(),
    );
  }
  return context;
}

/** Waits until the page is still: network idle, fonts and images loaded, no finite animation left. */
export async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Lazy images below the fold never load, so their decode() never settles; wait for the rest.
    const pending = [...document.images].filter(
      (image) => !image.complete && image.loading !== "lazy",
    );
    const decoded = Promise.all(pending.map((image) => image.decode().catch(() => null)));
    await Promise.race([decoded, new Promise((resolve) => setTimeout(resolve, 10_000))]);
  });
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.playState !== "running" ||
          animation.effect?.getComputedTiming().endTime === Infinity,
      ),
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

/**
 * The design project runs against the fixture origin only: scripts/design.mjs refuses a run that
 * tests a board marked `magento`, and this stops one reached another way, such as Playwright run
 * directly (#410). Called by every board state and every interaction check.
 */
export function assertFixtureOrigin(entry: Board) {
  if (entry.origin === "magento")
    throw new Error(
      `${entry.board}: origin "magento", but the design tests serve the fixture origin`,
    );
}

/** Opens the board's route in its state (spec 11, section 5.1) and returns the page. */
export async function openState(context: BrowserContext, entry: Board): Promise<Page> {
  assertFixtureOrigin(entry);
  if (entry.cart) await setCartCookie(context, entry.cart);
  if (entry.account) {
    const state = ACCOUNT_STATES[entry.account];
    if (!state) throw new Error(`${entry.board}: no account state named ${entry.account}`);
    await state(context);
  }
  if (entry.email) await serveEmail(context, entry.email);
  const page = await context.newPage();
  await page.goto(entry.route!);
  await settle(page);
  // Move the pointer off every element, so no hover state is in the picture.
  await page.mouse.move(0, 0);
  for (const step of entry.setup ?? []) {
    const run = SETUP[step];
    if (!run) throw new Error(`${entry.board}: no setup step named ${step}`);
    await run(page);
    await settle(page);
  }
  return page;
}

/**
 * Opens the board's state with a region's `omit` applied: the page elements the region leaves out
 * (a decided addition the board does not draw) are hidden, so the rest is compared where the board
 * draws it.
 */
export async function openRegionState(
  context: BrowserContext,
  entry: Board,
  region: Region,
): Promise<Page> {
  const page = await openState(context, entry);
  if (region.omit) {
    const hidden = await page.evaluate(
      ({ root, selectors }) => {
        let count = 0;
        for (const selector of selectors) {
          for (const element of document.querySelectorAll<HTMLElement>(`${root} ${selector}`)) {
            element.style.setProperty("display", "none", "important");
            count += 1;
          }
        }
        return count;
      },
      { root: region.page, selectors: region.omit.page },
    );
    if (hidden === 0) throw new Error(`${region.name}: omit matched nothing (${region.omit.page})`);
    await settle(page);
  }
  return page;
}

/** The page's masked elements in a region: images, the board's masks, the region's own. */
function pageSlots(entry: Board, region: Region): string[] {
  return [...PAGE_SLOTS, ...(entry.mask?.page ?? []), ...(region.mask?.page ?? [])];
}

/**
 * The region's screenshot. With `boardY` (the board region's top, for a region with
 * `alignSubpixel`), the region is first moved by under half a pixel onto the board region's
 * sub-pixel phase (`subpixelShift`), as a relative offset that moves nothing else, and put back
 * right after.
 */
export async function regionScreenshot(
  page: Page,
  entry: Board,
  region: Region,
  boardY?: number,
): Promise<Buffer> {
  const locator = page.locator(region.page).first();
  await expect(locator, `${region.name}: ${region.page} is not on the page`).toBeVisible();
  const options = {
    animations: "disabled" as const,
    caret: "hide" as const,
    mask: pageSlots(entry, region).map((selector) => page.locator(`${region.page} ${selector}`)),
    maskColor: MASK_COLOUR,
  };
  // Clipped to the region's box as the export clips the board (a fractional edge rounds the same
  // way on both sides; an element screenshot would round it outward).
  await locator.scrollIntoViewIfNeeded();
  const before = (await locator.boundingBox())!;
  const shift = boardY === undefined ? 0 : subpixelShift(boardY, before.y);
  const restore =
    shift === 0
      ? null
      : await locator.evaluate((element: HTMLElement, by: number) => {
          const style = getComputedStyle(element);
          if (style.position !== "static" && style.position !== "relative") {
            throw new Error(
              `alignSubpixel needs a static or relative region, not ${style.position}`,
            );
          }
          const saved = { position: element.style.position, top: element.style.top };
          const top = style.position === "relative" ? Number.parseFloat(style.top) || 0 : 0;
          element.style.position = "relative";
          element.style.top = `${top + by}px`;
          return saved;
        }, shift);
  try {
    const box = (await locator.boundingBox())!;
    return await page.screenshot({
      ...options,
      clip: region.crop ? { ...box, height: Math.min(box.height, region.crop.height) } : box,
    });
  } finally {
    if (restore) {
      await locator.evaluate((element: HTMLElement, saved: { position: string; top: string }) => {
        element.style.position = saved.position;
        element.style.top = saved.top;
      }, restore);
    }
  }
}

export async function regionLayout(page: Page, entry: Board, region: Region): Promise<Layout> {
  const own = (region.mask?.page ?? []).map((selector) => `${region.page} ${selector}`);
  const raw = await page.evaluate(extractInPage, {
    root: region.page,
    slots: [...PAGE_SLOTS, ...(entry.mask?.page ?? []), ...own],
    textMasks: [...(entry.mask?.page ?? []), ...own],
    properties: STYLE_PROPERTIES,
  });
  return normaliseLayout(raw);
}

export function saveImage(name: string, buffer: Buffer): string {
  mkdirSync(DIFFS, { recursive: true });
  const file = path.join(DIFFS, name.replace(/[^\w.-]+/g, "_"));
  writeFileSync(file, buffer);
  return path.relative(path.join(APP, "test-results/design"), file);
}

export { compareImages, compareLayout, diffClusters };
