import type { Page } from "@playwright/test";

import { colourDistance, toOklab } from "@/scripts/design/colour.mjs";
import { TOLERANCE } from "@/scripts/design/compare.mjs";

import {
  MOTION,
  motionFailures,
  reducedMotionFailures,
  markAnimations,
  runningAnimations,
  transitionAllFailures,
} from "./motion";

// The interaction checks every region with controls gets (spec 11, section 5.3): Tab order, the
// focus ring, hover and press motion against the tokens, touch targets, and reduced motion. Each
// returns the departures as messages that name the element; an empty list passes.

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * `moving`: inside an endless animation (the BrandStrip's track, DS-11), which is never still for
 * Playwright's stability check; it is hovered without that check, and the hover stops the loop.
 */
type Control = { index: number; label: string; tag: string; moving: boolean };

/**
 * The visible focusable elements of `root`, in DOM order, tagged with data-design-control. With
 * `tabbable`, only those Tab reaches: not a `tabindex="-1"` element (a combobox's options, which
 * focus never enters: the field names the active one with aria-activedescendant, DS-9), and not a
 * disabled one. Base UI's Button keeps `tabindex="0"` on a natively disabled `<button>`, so the
 * selector's `[tabindex]` matches it, but Tab skips it: the cart drawer's Checkout while a line
 * updates, drawn `disabled` by its board (#376).
 */
async function controls(page: Page, root: string, tabbable = false): Promise<Control[]> {
  return page.evaluate(
    ({ root, selector, tabbable }) => {
      const scope = document.querySelector(root);
      if (!scope) return [];
      return [...scope.querySelectorAll<HTMLElement>(selector)]
        .filter((element) => {
          if (tabbable && element.getAttribute("tabindex") === "-1") return false;
          if (tabbable && element.matches(":disabled")) return false;
          // A closed <details> hides its content from Tab and the pointer, though Chrome still lays
          // it out (`content-visibility: hidden`): only its summary is a control (the account
          // menu's row on phones, P5-4).
          const closed = element.closest("details:not([open])");
          if (closed && element.closest("summary")?.parentElement !== closed) return false;
          const rect = element.getBoundingClientRect();
          return (
            rect.width > 1 && rect.height > 1 && getComputedStyle(element).visibility !== "hidden"
          );
        })
        .map((element, index) => {
          element.dataset.designControl = String(index);
          const label =
            element.getAttribute("aria-label") ||
            (element as HTMLInputElement).labels?.[0]?.textContent ||
            element.textContent ||
            "";
          let moving = false;
          for (let node: HTMLElement | null = element; node; node = node.parentElement) {
            const endless = node
              .getAnimations()
              .some((animation) => animation.effect?.getTiming().iterations === Infinity);
            if (endless) moving = true;
          }
          return {
            index,
            label: label.trim().slice(0, 40),
            tag: element.tagName.toLowerCase(),
            moving,
          };
        });
    },
    { root, selector: FOCUSABLE, tabbable },
  );
}

const name = (control: Control) => `${control.tag} "${control.label}"`;

/**
 * Where the pointer rests between hovers: the top-left corner, or the point a board's setup chose
 * (an open menu stays open only while the pointer is on it; setup.ts).
 */
async function rest(page: Page) {
  const point = await page.evaluate(
    () => (window as unknown as { __designRest?: { x: number; y: number } }).__designRest,
  );
  await page.mouse.move(point?.x ?? 0, point?.y ?? 0);
}
const at = (index: number) => `[data-design-control="${index}"]`;

/** Tab moves through the region's controls in DOM order, each with the solid ink focus ring. */
export async function focusFailures(page: Page, root: string): Promise<string[]> {
  const list = await controls(page, root, true);
  if (!list.length) return [];
  const failures: string[] = [];
  const ring = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--ring)";
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.locator("body").focus();
  const order: number[] = [];
  for (let presses = 0; presses < 200 && order.length < list.length; presses++) {
    await page.keyboard.press("Tab");
    // A dialog's focus guard hands focus on a frame later (Base UI's focus trap when Tab wraps).
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const index = await page.evaluate(() => {
      const value = (document.activeElement as HTMLElement | null)?.dataset.designControl;
      return value === undefined ? null : Number(value);
    });
    // Focus outside the region (an open menu's panel between two entries) is skipped; a control
    // reached twice means Tab has gone round.
    if (index === null) continue;
    if (order.includes(index)) break;
    order.push(index);
    const outline = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement!);
      return {
        style: style.outlineStyle,
        width: style.outlineWidth,
        offset: style.outlineOffset,
        colour: style.outlineColor,
      };
    });
    const control = list[index]!;
    if (outline.style !== "solid" || outline.width !== "2px" || outline.offset !== "2px") {
      failures.push(
        `${name(control)} focus ring ${outline.style} ${outline.width} offset ${outline.offset} → solid 2px offset 2px`,
      );
    }
    if (colourDistance(toOklab(outline.colour), toOklab(ring)) > TOLERANCE.colour) {
      failures.push(`${name(control)} focus ring colour ${outline.colour} → ${ring} (--ring)`);
    }
  }
  // In a dialog Tab wraps round its controls, starting where focus was: compare from there.
  // Anywhere else the order starts at the region's first control.
  const inDialog = await page.evaluate(
    (selector) => Boolean(document.querySelector(selector)?.closest('[role="dialog"]')),
    root,
  );
  const first = list.findIndex((control) => control.index === order[0]);
  const start = inDialog ? Math.max(0, first) : 0;
  const expected = [...list.slice(start), ...list.slice(0, start)].map((control) => control.index);
  if (order.join(",") !== expected.join(",")) {
    failures.push(
      `Tab order ${order.map((i) => name(list[i]!)).join(" → ")} differs from the DOM order ${list.map(name).join(" → ")}`,
    );
  }
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  return failures;
}

/**
 * The controls the pointer reaches: not one with `pointer-events: none`, such as an `aria-disabled`
 * button while it sends (#82), which has no hover or press, as a `disabled` one has none. Tab still
 * reaches it, so the focus check keeps it.
 */
async function pointerControls(page: Page, root: string): Promise<Control[]> {
  const list = await controls(page, root);
  const taking = await Promise.all(
    list.map((control) =>
      page
        .locator(at(control.index))
        .evaluate((element) => getComputedStyle(element).pointerEvents !== "none"),
    ),
  );
  return list.filter((_, index) => taking[index]);
}

/** Hover and press each control: what animates uses duration-fast and ease-standard. */
export async function stateMotionFailures(page: Page, root: string): Promise<string[]> {
  const list = await pointerControls(page, root);
  const failures = await transitionAllFailures(page, root);
  for (const control of list) {
    const locator = page.locator(at(control.index));
    await markAnimations(page);
    await locator.hover({ force: control.moving });
    failures.push(
      ...motionFailures(
        await runningAnimations(page, root, undefined, { since: true }),
        MOTION.fast,
      ).map((m) => `hover: ${m}`),
    );
    if (control.tag === "button" || control.tag === "a") {
      await markAnimations(page);
      await page.mouse.down();
      failures.push(
        ...motionFailures(
          await runningAnimations(page, root, undefined, { since: true }),
          MOTION.fast,
        ).map((m) => `press: ${m}`),
      );
      // Release away from the control, so the press activates nothing.
      await rest(page);
      await page.mouse.up();
    }
    await rest(page);
    await settledWithin(page, MOTION.slow);
  }
  return [...new Set(failures)];
}

/**
 * Base UI's hover intent: a navigation menu opens and closes 50 ms after the pointer moves (its
 * default `delay` and `closeDelay`), so a close may not have started at once. With timer slack.
 */
const INTENT_MS = 100;

/**
 * After a control's hover and press: the wait before the next control (#289). At least INTENT_MS,
 * so a delayed close has started; then until no finite animation runs anywhere in the document
 * (a popup outside the region included); never longer than `ms`, the fixed wait this replaced. It
 * is shorter only when nothing is moving.
 */
async function settledWithin(page: Page, ms: number) {
  const started = Date.now();
  await page.waitForTimeout(INTENT_MS);
  await page
    .waitForFunction(
      () =>
        document.getAnimations().every((animation) => {
          const effect = animation.effect as KeyframeEffect | null;
          if (effect?.getTiming().iterations === Infinity) return true;
          return animation.playState !== "running";
        }),
      undefined,
      { polling: "raf", timeout: Math.max(1, ms - (Date.now() - started)) },
    )
    .catch(() => undefined);
}

/** The same states under reduced motion: nothing runs longer than 0.01 ms. */
export async function reducedStateFailures(page: Page, root: string): Promise<string[]> {
  const list = await pointerControls(page, root);
  const failures: string[] = [];
  for (const control of list) {
    await markAnimations(page);
    await page.locator(at(control.index)).hover({ force: control.moving });
    failures.push(
      ...reducedMotionFailures(await runningAnimations(page, root, undefined, { since: true })),
    );
    await rest(page);
  }
  return [...new Set(failures)];
}

type Box = { x: number; y: number; width: number; height: number };

const TARGET = 24;

/** Whether a circle at (cx, cy) with radius r intersects a box. */
function circleMeetsBox(cx: number, cy: number, r: number, box: Box): boolean {
  const nx = Math.max(box.x, Math.min(cx, box.x + box.width));
  const ny = Math.max(box.y, Math.min(cy, box.y + box.height));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r ** 2;
}

/**
 * Which controls fail WCAG 2.5.8 (target size, minimum): a target smaller than 24 × 24 px passes
 * only by its spacing exception, a 24 px circle centred on it intersecting no other target and no
 * other undersized target's circle. The boards' text links (20 px rows 8 or 10 px apart) pass by
 * spacing; two small targets side by side do not. Exported for its unit test.
 */
export function undersizedTargets(boxes: Box[]): number[] {
  const small = boxes.map((box) => box.width < TARGET || box.height < TARGET);
  const centre = (box: Box) => [box.x + box.width / 2, box.y + box.height / 2] as const;
  const r = TARGET / 2;
  return boxes.flatMap((box, i) => {
    if (!small[i]) return [];
    const [cx, cy] = centre(box);
    const crowded = boxes.some((other, j) => {
      if (j === i) return false;
      if (circleMeetsBox(cx, cy, r, other)) return true;
      if (!small[j]) return false;
      const [ox, oy] = centre(other);
      return Math.hypot(cx - ox, cy - oy) < 2 * r;
    });
    return crowded ? [i] : [];
  });
}

/**
 * Every control meets WCAG 2.5.8: 24 × 24 px, or spaced as its exception allows (section 5.3).
 * `waived`: element keys (`link "All Women"`) whose target size the manifest waives, with what
 * holds them.
 */
export async function targetFailures(
  page: Page,
  root: string,
  waived: readonly string[] = [],
): Promise<string[]> {
  const list = await controls(page, root);
  const boxes: Box[] = [];
  for (const control of list) {
    boxes.push(
      (await page.locator(at(control.index)).boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 },
    );
  }
  const key = (control: Control) =>
    `${control.tag === "a" ? "link" : control.tag} "${control.label}"`;
  const failing = undersizedTargets(boxes).filter((i) => !waived.includes(key(list[i]!)));
  return failing.map((i) => {
    const box = boxes[i]!;
    return `${name(list[i]!)} target ${Math.round(box.width)} × ${Math.round(box.height)} → at least 24 × 24, or 24 px apart`;
  });
}
