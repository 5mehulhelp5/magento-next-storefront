import type { Locator, Page } from "@playwright/test";

// The keyboard walkthroughs' steps (spec 07 section 10, check 3; #82).

/** Tab (or Shift+Tab) until the element has the focus; fails when it is not reached. */
export async function tabTo(page: Page, target: Locator, key = "Tab", limit = 80) {
  for (let step = 0; step < limit; step++) {
    await page.keyboard.press(key);
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error(`${target} was not reached in ${limit} presses of ${key}`);
}

/** The focused element shows it: an outline or a ring of its own, or of the control it stands in. */
export const focusShown = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement!;
    const style = getComputedStyle(element);
    return (
      element.matches(":focus-visible") &&
      ((style.outlineStyle !== "none" && style.outlineWidth !== "0px") ||
        style.boxShadow !== "none")
    );
  });
