import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/**
 * Waits until React has hydrated the element (it has attached its fiber), so a click or typed text
 * reaches React's state. Before that, a native radio or text box takes the input on its own and
 * React then renders its own state over it: the add sends the default.
 */
export async function hydrated(element: Locator): Promise<void> {
  await expect
    .poll(() =>
      element.evaluate((node) => Object.keys(node).some((key) => key.startsWith("__reactFiber$"))),
    )
    .toBe(true);
}

/**
 * Holds the page's scripts back until the answer is called, so a test can use the page as the
 * server sent it, before React hydrates it. Call it before the navigation, and navigate with
 * `waitUntil: "commit"`: the held scripts hold the load event back too.
 */
export async function holdScripts(page: Page): Promise<() => void> {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await released;
    await route.continue();
  });
  return release;
}
