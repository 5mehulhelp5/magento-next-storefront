import type { Page } from "@playwright/test";

import type { DrawerReport } from "./drawers";
import {
  markAnimations,
  MOTION,
  motionFailures,
  reducedMotionFailures,
  runningAnimations,
} from "./motion";

// The CMS blocks that move or open (DS-11, the Home and CmsPage boards; spec 07 §6, spec 11 §1.1):
// the carousel's arrows and the FAQ's answers (the BrandStrip stands still since D-196).

export const CAROUSEL = '[data-block="product-carousel"]';

/**
 * The carousel's arrows (spec 07 §6): Next scrolls the cards by a view and Previous back; each is
 * off at its end; nothing moves by itself. Moving, the scroll is smooth; under reduced motion it is
 * instant. Scrolling is not an animation, so no animation may start either way.
 */
export async function carouselReport(
  page: Page,
  _name: string,
  reduced: boolean,
): Promise<DrawerReport> {
  const failures: string[] = [];
  const carousel = page.locator(CAROUSEL).first();
  await carousel.scrollIntoViewIfNeeded();
  const list = carousel.locator('[data-slot="carousel-list"]');
  const previous = carousel.getByRole("button", { name: "Previous products" });
  const next = carousel.getByRole("button", { name: "Next products" });
  if (!(await next.isVisible())) return { open: [], close: [], failures: ["no arrows shown"] };
  if (await previous.isEnabled()) failures.push("Previous is on at the start");
  const scrollLeft = () => list.evaluate((element) => element.scrollLeft);
  const width = await list.evaluate((element) => element.clientWidth);
  await markAnimations(page);
  await next.click();
  const after = reduced ? await scrollLeft() : null;
  if (reduced && Math.abs((after ?? 0) - width) > 1)
    failures.push(`Next under reduced motion scrolled to ${after}, not at once to ${width}`);
  await page
    .waitForFunction(
      ({ selector, target }) =>
        Math.abs((document.querySelector(selector)?.scrollLeft ?? 0) - target) <= 1,
      { selector: `${CAROUSEL} [data-slot="carousel-list"]`, target: width },
      { timeout: 2000 },
    )
    .catch(() => failures.push(`Next did not scroll the cards by a view (${width} px)`));
  const started = await runningAnimations(page, CAROUSEL, undefined, { since: true });
  failures.push(
    ...(reduced ? reducedMotionFailures(started) : motionFailures(started, MOTION.fast)),
  );
  await next
    .evaluate(
      (button) =>
        new Promise<void>((resolve, reject) => {
          const started = performance.now();
          const check = () => {
            if ((button as HTMLButtonElement).disabled) resolve();
            else if (performance.now() - started > 1000) reject(new Error("still on"));
            else requestAnimationFrame(check);
          };
          check();
        }),
    )
    .catch(() => failures.push("Next is still on at the end"));
  await previous.click();
  await page
    .waitForFunction(
      (selector) => (document.querySelector(selector)?.scrollLeft ?? 1) <= 1,
      `${CAROUSEL} [data-slot="carousel-list"]`,
      { timeout: 2000 },
    )
    .catch(() => failures.push("Previous did not scroll back to the start"));
  return { open: started, close: [], failures };
}

export const FAQ = '[data-block="faq"]';

/**
 * The FAQ (the CmsPage boards): the first answer open; a question opens its answer by click, Enter
 * or Space, the chevron turning over duration-fast and ease-standard, nothing else moving (no
 * height animation); under reduced motion nothing runs longer than 0.01 ms.
 */
export async function faqReport(
  page: Page,
  _name: string,
  reduced: boolean,
): Promise<DrawerReport> {
  const failures: string[] = [];
  const faq = page.locator(FAQ);
  const triggers = faq.locator('[data-slot="accordion-trigger"]');
  if ((await triggers.first().getAttribute("aria-expanded")) !== "true")
    failures.push("the first question is not open");
  const second = triggers.nth(1);
  await markAnimations(page);
  await second.click();
  const opened = await runningAnimations(page, FAQ, undefined, { since: true });
  failures.push(...(reduced ? reducedMotionFailures(opened) : motionFailures(opened, MOTION.fast)));
  if ((await second.getAttribute("aria-expanded")) !== "true")
    failures.push("a click does not open the answer");
  const panel = faq.locator('[data-slot="accordion-content"]').nth(1);
  if (!(await panel.isVisible())) failures.push("the opened answer is not shown");
  await page.waitForTimeout(MOTION.slow);
  await second.press("Enter");
  if ((await second.getAttribute("aria-expanded")) !== "false")
    failures.push("Enter does not close the answer");
  await second.press(" ");
  if ((await second.getAttribute("aria-expanded")) !== "true")
    failures.push("Space does not open the answer");
  return { open: opened, close: [], failures };
}

export const BLOCK_REPORTS = {
  carousel: carouselReport,
  faq: faqReport,
} as const;
