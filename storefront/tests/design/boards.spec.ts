import { readFileSync } from "node:fs";
import path from "node:path";

import type { Browser, BrowserContext, Page, TestInfo } from "@playwright/test";

import type { Board, Region } from "@/design/manifest";

import {
  activeBoards,
  browserFor,
  compareImages,
  compareLayout,
  diffClusters,
  expect,
  newContext,
  openRegionState,
  record,
  referenceDir,
  referenceLayout,
  regionLayout,
  regionScreenshot,
  saveImage,
  schemesOf,
  test,
} from "./support/design";
import type { Result, Scheme } from "./support/design";
import { axeFailures } from "./interactions/axe";
import { errorFailures } from "./interactions/errors";
import {
  focusFailures,
  reducedStateFailures,
  stateMotionFailures,
  targetFailures,
} from "./interactions/controls";

// The tests of every active board (spec 11, section 5), per scheme and region: the visual
// comparison (5.1), layout and style (5.2), interaction and motion (5.3) and axe (5.4). An enforced
// region gets the four checks as tests of their own; an expected-fail region gets one test that runs
// all four and is marked test.fail() with the issue that owns it, so the run stays green while the
// region differs and fails as soon as it matches (then the fixing pull request flips it to enforced).

type Check = "visual" | "layout" | "interaction" | "axe";
const CHECKS: Check[] = ["visual", "layout", "interaction", "axe"];

async function visual(page: Page, entry: Board, scheme: Scheme, region: Region) {
  // A region with `alignSubpixel` is shot on its board region's sub-pixel phase (spec 11 §6).
  const boardY = region.alignSubpixel ? referenceLayout(entry, scheme, region).origin.y : undefined;
  const actual = await regionScreenshot(page, entry, region, boardY);
  const reference = readFileSync(path.join(referenceDir(entry, scheme), `${region.name}.png`));
  const result = compareImages(reference, actual);
  const id = `${entry.board}-${scheme}-${region.name}`;
  const details = [
    `${result.different} of ${result.size.reference[0] * result.size.reference[1]} pixels differ (${(result.ratio * 100).toFixed(3)} %)`,
  ];
  if (!result.sizeOk) {
    details.push(`size ${result.size.reference.join(" × ")} → ${result.size.actual.join(" × ")}`);
  }
  if (!result.pass) details.push(...whereDifferent(result.diff, entry, scheme, region));
  // DESIGN_SAVE_ACTUAL=1 keeps the page's crop of a passing region too (for a pull request's
  // before-and-after pictures).
  const images: Record<string, string> | undefined = result.pass
    ? process.env.DESIGN_SAVE_ACTUAL === "1"
      ? { actual: saveImage(`${id}-actual.png`, actual) }
      : undefined
    : {
        actual: saveImage(`${id}-actual.png`, actual),
        diff: saveImage(`${id}-diff.png`, result.diff),
      };
  return { pass: result.pass, details, images, ratio: result.ratio };
}

type Box = { x: number; y: number; width: number; height: number };

/**
 * Where a failing region's pixels differ, as text the job's log carries (#497: a cloud session
 * cannot download the diff image): the box of them all and of each cluster, in the region's
 * coordinates, each with the reference's layout elements it overlaps (smallest first). A
 * diagnostic only: it changes no outcome.
 */
function whereDifferent(diff: Buffer, entry: Board, scheme: Scheme, region: Region): string[] {
  const where = diffClusters(diff);
  if (!where.all) return [];
  const show = (box: Box) => `${box.x},${box.y} ${box.width}×${box.height}`;
  let elements: { key: string; box: Box }[] = [];
  try {
    elements = referenceLayout(entry, scheme, region).elements;
  } catch {
    // No layout for this region: the boxes alone.
  }
  const overlapping = (box: Box) =>
    elements
      .filter(
        (element) =>
          element.box.x < box.x + box.width &&
          box.x < element.box.x + element.box.width &&
          element.box.y < box.y + box.height &&
          box.y < element.box.y + element.box.height,
      )
      .toSorted((a, b) => a.box.width * a.box.height - b.box.width * b.box.height)
      .slice(0, 3)
      .map((element) => element.key);
  return [
    `differing pixels at ${show(where.all)}, in ${where.clusters.length + where.more} cluster(s):`,
    ...where.clusters.map(
      (cluster: Box & { count: number }) =>
        `  ${cluster.count} px at ${show(cluster)}${overlapping(cluster).length ? ` in ${overlapping(cluster).join(", ")}` : ""}`,
    ),
    ...(where.more ? [`  and ${where.more} smaller cluster(s)`] : []),
  ];
}

/** A cropped region compares only the elements that start within its crop, on both sides. */
function cropped<T extends { elements: { box: { y: number } }[] }>(list: T, region: Region): T {
  if (!region.crop) return list;
  const height = region.crop.height;
  return { ...list, elements: list.elements.filter((element) => element.box.y < height) };
}

async function layout(page: Page, entry: Board, scheme: Scheme, region: Region) {
  const stats = { maxBoxPx: 0, maxColour: 0 };
  const failures = compareLayout(
    cropped(referenceLayout(entry, scheme, region), region),
    cropped(await regionLayout(page, entry, region), region),
    {
      pairs: [...(entry.pairs ?? []), ...(region.pairs ?? [])],
      extra: [...(entry.extra ?? []), ...(region.extra ?? [])],
      waived: [...(entry.waived ?? []), ...(region.waived ?? [])],
      stats,
    },
  );
  const measured = `largest box difference ${stats.maxBoxPx.toFixed(2)} px, largest colour distance ${stats.maxColour.toFixed(5)}`;
  return { pass: failures.length === 0, details: [...failures, measured] };
}

async function interaction(
  browser: Browser,
  testInfo: TestInfo,
  entry: Board,
  scheme: Scheme,
  region: Region,
) {
  const size = { width: entry.width, height: entry.height, scheme, prefetch: false };
  const moving = await newContext(browser, testInfo, { ...size, reducedMotion: "no-preference" });
  const still = await newContext(browser, testInfo, { ...size, reducedMotion: "reduce" });
  try {
    // Both states load at once; the reduced-motion page is used only after the moving checks.
    const [page, stillPage] = await Promise.all([
      openRegionState(moving, entry, region),
      openRegionState(still, entry, region),
    ]);
    // The error states first: tabbing and pressing through the region could clear a drawn error.
    const failures = [
      ...(await errorFailures(page, region.page)),
      ...(await focusFailures(page, region.page)),
      ...(await stateMotionFailures(page, region.page)),
      ...(await targetFailures(
        page,
        region.page,
        [...(entry.waived ?? []), ...(region.waived ?? [])]
          .filter((waiver) => waiver.property === "target")
          .map((waiver) => waiver.element),
      )),
      ...(await reducedStateFailures(stillPage, region.page)),
    ];
    return { pass: failures.length === 0, details: failures };
  } finally {
    await moving.close();
    await still.close();
  }
}

async function axe(page: Page, region: Region) {
  const failures = await axeFailures(page, [region.page]);
  return { pass: failures.length === 0, details: failures };
}

async function runCheck(
  check: Check,
  browser: Browser,
  testInfo: TestInfo,
  entry: Board,
  scheme: Scheme,
  region: Region,
  states: StillStates,
): Promise<{ pass: boolean; details: string[]; images?: Record<string, string> }> {
  if (check === "interaction") return interaction(browser, testInfo, entry, scheme, region);
  const page = await states.page(browser, testInfo, entry, scheme, region);
  if (check === "visual") return await visual(page, entry, scheme, region);
  if (check === "layout") return await layout(page, entry, scheme, region);
  return await axe(page, region);
}

/** What a fresh load of a board's state leaves, recorded right after it loads. */
type Fresh = {
  /** Where the board's setup rests the pointer (an open menu stays open only under it). */
  rest?: { x: number; y: number };
};

type FreshInPage = {
  scroll: Map<Element, [number, number]>;
  focus: Element | null;
  x: number;
  y: number;
};

/**
 * Records, in the page (no attribute is added, so the DOM the checks read is unchanged), the
 * window's scroll, the scroll of every scrolled or scrollable element, and which element holds
 * focus (a drawer board's setup leaves it in the dialog).
 */
const RECORD_FRESH = (): Fresh => {
  const scroll = new Map<Element, [number, number]>();
  for (const element of document.querySelectorAll("*")) {
    if (
      element.scrollTop ||
      element.scrollLeft ||
      element.scrollHeight > element.clientHeight ||
      element.scrollWidth > element.clientWidth
    )
      scroll.set(element, [element.scrollTop, element.scrollLeft]);
  }
  const fresh: FreshInPage = {
    scroll,
    focus: document.activeElement,
    x: window.scrollX,
    y: window.scrollY,
  };
  (window as unknown as { __designFresh: FreshInPage }).__designFresh = fresh;
  return { rest: (window as unknown as { __designRest?: { x: number; y: number } }).__designRest };
};

/** Puts every scroll position back; says whether focus is still where the fresh load left it. */
const RESTORE_FRESH = (): boolean => {
  const fresh = (window as unknown as { __designFresh: FreshInPage }).__designFresh;
  for (const element of document.querySelectorAll("*")) {
    const [top, left] = fresh.scroll.get(element) ?? [0, 0];
    if (element.scrollTop !== top) element.scrollTop = top;
    if (element.scrollLeft !== left) element.scrollLeft = left;
  }
  window.scrollTo(fresh.x, fresh.y);
  return document.activeElement === fresh.focus;
};

type Still = { context: BrowserContext; ready: Promise<{ page: Page; fresh: Fresh }> };

/**
 * The visual, layout and axe checks only read the page, so the regions of one board and scheme
 * share one loaded state (#289) instead of loading it once per check. Right after it loads, what a
 * fresh load leaves is recorded: the window's and every element's scroll, which element holds focus
 * (a drawer board's setup leaves it in the dialog), and the pointer's rest point. Before each check
 * the scroll positions are put back (a check scrolls its region into view, inner containers
 * included) and the pointer returned to rest; if focus is no longer where the fresh load left it,
 * the state is discarded and loaded again. A region that hides elements (`omit`) gets a state of
 * its own. One instance per board's describe block, closed after it (no module-level state).
 */
class StillStates {
  private readonly byBrowser = new Map<Browser, Map<string, Still>>();

  async page(
    browser: Browser,
    testInfo: TestInfo,
    entry: Board,
    scheme: Scheme,
    region: Region,
  ): Promise<Page> {
    const states = this.byBrowser.get(browser) ?? new Map<string, Still>();
    this.byBrowser.set(browser, states);
    const key = `${scheme}|${region.omit ? region.name : ""}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      let state = states.get(key);
      if (state && state.context.pages().length === 0) {
        states.delete(key);
        await state.context.close().catch(() => undefined);
        state = undefined;
      }
      if (!state) {
        const context = await newContext(browser, testInfo, {
          width: entry.width,
          height: entry.height,
          scheme,
          prefetch: false,
        });
        const ready = openRegionState(context, entry, region).then(async (page) => ({
          page,
          fresh: await page.evaluate(RECORD_FRESH),
        }));
        state = { context, ready };
        states.set(key, state);
      }
      const current = state;
      const { page, fresh } = await current.ready.catch(async (error: Error) => {
        states.delete(key);
        await current.context.close().catch(() => undefined);
        throw error;
      });
      if (await page.evaluate(RESTORE_FRESH)) {
        await page.mouse.move(fresh.rest?.x ?? 0, fresh.rest?.y ?? 0);
        return page;
      }
      states.delete(key);
      await current.context.close().catch(() => undefined);
    }
    throw new Error(`${entry.board}: focus moved in a freshly loaded state`);
  }

  async close() {
    for (const states of this.byBrowser.values())
      for (const state of states.values()) await state.context.close().catch(() => undefined);
    this.byBrowser.clear();
  }
}

function report(
  entry: Board,
  scheme: Scheme,
  region: Region,
  check: string,
  outcome: Omit<Result, "board" | "title" | "check" | "status">,
) {
  record({
    board: entry.board,
    title: entry.title,
    scheme,
    region: region.name,
    check,
    status: region.status,
    ...(region.issue ? { expectedFail: region.issue } : {}),
    ...outcome,
  });
}

for (const entry of activeBoards()) {
  test.describe(`${entry.board} (${entry.title})`, () => {
    const states = new StillStates();
    test.afterAll(() => states.close());
    for (const scheme of schemesOf(entry)) {
      for (const region of entry.regions ?? []) {
        if (region.status === "enforced") {
          for (const check of CHECKS) {
            test(`${scheme} › ${region.name} › ${check}`, async ({
              browser: shared,
              grayscaleBrowser,
            }, testInfo) => {
              const browser = await browserFor(entry, shared, grayscaleBrowser);
              // A check that throws (a missing reference, a region not on the page) is recorded as
              // failing, so summary.md agrees with the run's exit code.
              const outcome = await runCheck(
                check,
                browser,
                testInfo,
                entry,
                scheme,
                region,
                states,
              ).catch((error: Error) => ({
                pass: false,
                details: [`the check failed: ${error.message}`],
              }));
              report(entry, scheme, region, check, outcome);
              expect(outcome.pass, `${region.name} ${check}: ${outcome.details.join("; ")}`).toBe(
                true,
              );
            });
          }
        } else {
          test(`${scheme} › ${region.name} › all checks (expected to fail until #${region.issue})`, async ({
            browser: shared,
            grayscaleBrowser,
          }, testInfo) => {
            const browser = await browserFor(entry, shared, grayscaleBrowser);
            test.fail(true, `region ${region.name} is owned by #${region.issue}`);
            const outcomes: string[] = [];
            let all = true;
            for (const check of CHECKS) {
              const outcome = await runCheck(
                check,
                browser,
                testInfo,
                entry,
                scheme,
                region,
                states,
              ).catch((error: Error) => ({
                pass: false,
                details: [`the check failed: ${error.message}`],
              }));
              report(entry, scheme, region, check, outcome);
              all &&= outcome.pass;
              if (!outcome.pass) outcomes.push(`${check}: ${outcome.details.length} departures`);
            }
            expect(all, outcomes.join("; ")).toBe(true);
          });
        }
      }
    }
  });
}
