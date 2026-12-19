import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// The toast primitive's behaviour (#546; research 20 section 6; the design system's Toast README),
// on the bench page tests/e2e/pages/toasts.test: where toasts sit, how long they stay, how many
// show, how they are announced, that they never take focus, and that a sheet's overlay never hides
// them (the cart drawer and dialogs have no toasts of their own; #546, the owner's second round).
// The region is the shop frame's (`components/ui/toaster.tsx`). Needs no Magento data beyond it.

const BENCH = "/default/e2e/toasts.test";
const PAGE_REGION = '[data-slot="toast-region"]';
const TOAST = '[data-slot="toast"]';

async function open(page: Page) {
  await page.clock.install();
  await page.goto(BENCH);
  await expect(page.getByRole("heading", { name: "Toasts" })).toBeVisible();
}

const ANNOUNCER = '[data-slot="toast-announcer"]';

/** Presses a bench button; the first toast loads the region (`toaster.tsx`). */
async function press(page: Page, name: string) {
  const first = (await page.locator(PAGE_REGION).count()) === 0;
  await page.locator(`[data-test="${name}"]`).click();
  if (first) await expect(page.locator(PAGE_REGION)).toHaveCount(1);
}

const shown = (page: Page) => page.locator(`${PAGE_REGION} ${TOAST}:not([data-limited])`);

test("the live region is in the page from its load; the visible region loads with the first toast", async ({
  page,
}) => {
  await open(page);
  // In the first load: the shop frame's live region, empty. Base UI's toast is not.
  const announcer = page.locator(ANNOUNCER);
  await expect(announcer).toHaveAttribute("role", "status");
  await expect(announcer).toHaveText("");
  await page.mouse.click(1, 1);
  await page.clock.runFor(2000);
  const region = page.locator(PAGE_REGION);
  await expect(region).toHaveCount(0);
  await press(page, "timed");
  await expect(region).toHaveAttribute("aria-label", "Notifications");
  // The visible region is not a second live region: the announcer speaks the toast.
  await expect(region).toHaveAttribute("aria-live", "off");
  await expect(shown(page)).toHaveCount(1);
  await expect(announcer).toHaveText("Saved");
});

test("a toast raised again with the same words is announced again and restarts", async ({
  page,
}) => {
  await open(page);
  await press(page, "board-wishlist");
  await expect(shown(page)).toHaveCount(1);
  const line = page.locator(`${ANNOUNCER} p`);
  await line.evaluate((element) => element.setAttribute("data-first", ""));
  await shown(page)
    .first()
    .evaluate((element) => element.setAttribute("data-first", ""));
  await press(page, "board-wishlist");
  // A new node in the live region (an addition, so it is announced), with the same words.
  await expect(page.locator(`${ANNOUNCER} p[data-first]`)).toHaveCount(0);
  await expect(line).toHaveText(/wishlist/);
  // The toast is a new one in the old one's place: it comes in anew, so it restarts.
  await page.clock.runFor(1000);
  await expect(shown(page)).toHaveCount(1);
  await expect(page.locator(`${PAGE_REGION} ${TOAST}[data-first]`)).toHaveCount(0);
});

test("toasts raised before the region has loaded go in in order, the newest nearest the edge", async ({
  page,
}) => {
  await open(page);
  for (let i = 0; i < 4; i++) await page.locator('[data-test="error"]').click();
  await expect(shown(page)).toHaveCount(3);
  await expect(shown(page).filter({ hasText: "Refused 1" })).toHaveCount(0);
  // The newest is drawn nearest the bottom edge, then the two before it, in order.
  const tops: number[] = [];
  for (const name of ["Refused 2", "Refused 3", "Refused 4"]) {
    tops.push((await shown(page).filter({ hasText: name }).boundingBox())!.y);
  }
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
});

test("when the region's code cannot be loaded, the page stays and the toast is shown and announced plainly", async ({
  page,
}) => {
  await open(page);
  await page.route("**/_next/static/**", (route) => route.abort());
  await page.locator('[data-test="error"]').click();
  await expect(page.getByRole("heading", { name: "Toasts" })).toBeVisible();
  const fallback = page.locator('[data-slot="toast-fallback"]');
  await expect(fallback.locator(TOAST)).toHaveText(/Refused/);
  await expect(page.locator(ANNOUNCER)).toHaveText(/Refused/);
  await fallback.getByRole("button", { name: "Close" }).click();
  await expect(fallback.locator(TOAST)).toHaveCount(0);
  await page.locator('[data-test="only"]').click();
  await expect(fallback.locator(TOAST)).toHaveText("Sent");
});

test("a success the page also shows closes after 6 s, not before, and waits while hovered", async ({
  page,
}) => {
  await open(page);
  await press(page, "timed");
  await expect(shown(page)).toHaveCount(1);
  await page.clock.runFor(5500);
  await expect(shown(page)).toHaveCount(1);
  await page.clock.runFor(1000);
  await expect(shown(page)).toHaveCount(0);

  await press(page, "timed");
  await shown(page).first().hover();
  await page.clock.runFor(10_000);
  await expect(shown(page)).toHaveCount(1);
  await page.mouse.move(0, 0);
  await page.clock.runFor(7000);
  await expect(shown(page)).toHaveCount(0);
});

test("an error and a success that is the only confirmation stay until closed", async ({ page }) => {
  await open(page);
  await press(page, "only");
  await press(page, "error");
  await page.clock.runFor(60_000);
  await expect(shown(page)).toHaveCount(2);
  const error = shown(page).filter({ hasText: "Refused" });
  await expect(error).toHaveAttribute("data-tone", "error");
  // Kept in the accessibility tree (not Base UI's `aria-hidden` high priority): its Close button
  // is found by role, as a screen reader's browse mode finds it.
  await expect(error).not.toHaveAttribute("aria-hidden", "true");
  await error.getByRole("button", { name: "Close" }).click();
  await expect(shown(page)).toHaveCount(1);
  await expect(shown(page)).toHaveText(/Sent/);
});

test("at most three show; a fourth hides the oldest until one closes", async ({ page }) => {
  await open(page);
  for (let i = 0; i < 4; i++) await press(page, "error");
  await expect(shown(page)).toHaveCount(3);
  await expect(page.locator(`${PAGE_REGION} ${TOAST}`)).toHaveCount(4);
  await expect(shown(page).filter({ hasText: "Refused 1" })).toHaveCount(0);
  await shown(page).filter({ hasText: "Refused 4" }).getByRole("button", { name: "Close" }).click();
  await expect(shown(page)).toHaveCount(3);
  await expect(shown(page).filter({ hasText: "Refused 1" })).toHaveCount(1);
});

test("the same id replaces its toast instead of stacking a second", async ({ page }) => {
  await open(page);
  await press(page, "same");
  await press(page, "same");
  await page.clock.runFor(1000);
  await expect(shown(page)).toHaveCount(1);
  await expect(shown(page)).toHaveText(/Added 2/);
});

test("a toast never takes focus; F6 moves into the region; its action works", async ({ page }) => {
  await open(page);
  const button = page.locator('[data-test="undo"]');
  await press(page, "undo");
  await expect(shown(page)).toHaveCount(1);
  await expect(button).toBeFocused();
  await page.keyboard.press("F6");
  await expect
    .poll(() =>
      page.evaluate(() => !!document.activeElement?.closest('[data-slot="toast-region"]')),
    )
    .toBe(true);
  await shown(page).getByRole("button", { name: "Undo" }).click();
  await expect(page.locator('[data-test="undone"]')).toHaveText("1");
});

test("toasts sit outside the page's flow: nothing on the page moves", async ({ page }) => {
  await open(page);
  const before = await page.locator("main").boundingBox();
  for (const name of ["timed", "only", "error"]) await press(page, name);
  await expect(shown(page)).toHaveCount(3);
  expect(await page.locator("main").boundingBox()).toEqual(before);
  const position = await page
    .locator(PAGE_REGION)
    .evaluate((element) => getComputedStyle(element).position);
  expect(position).toBe("fixed");
});

// A toast enters from 8 px below its place (`data-starting-style` in `components/ui/toast.tsx`):
// its box is read once that style has cleared and its transitions have ended (#631). A cancelled
// transition (the toast re-rendered, or its transition replaced) rejects `finished`: also done.
async function settledBox(page: Page) {
  const toast = shown(page).first();
  await expect(toast).toBeVisible();
  await expect(toast).not.toHaveAttribute("data-starting-style");
  await toast.evaluate((element) =>
    Promise.allSettled(element.getAnimations().map((animation) => animation.finished)),
  );
  return toast.boundingBox();
}

test("the page's region: phone gutters and bottom edge, desktop bottom right at 380 px", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await press(page, "error");
  let box = await settledBox(page);
  expect(box).toMatchObject({ x: 16, width: 358 });
  expect(Math.round(box!.y + box!.height)).toBe(844 - 8);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await press(page, "error");
  box = await settledBox(page);
  expect(box).toMatchObject({ x: 1440 - 32 - 380, width: 380 });
  expect(Math.round(box!.y + box!.height)).toBe(900 - 32);
});

test("a toast raised while a sheet is open is drawn above its overlay, not under it", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.locator('[data-test="open"]').click();
  await expect(page.locator('[data-test="sheet"]')).toBeVisible();
  await press(page, "sheet-error");
  const toast = shown(page).first();
  await expect(toast).toBeVisible();
  // The topmost element at the toast's centre is the toast itself, not the sheet's scrim.
  const box = (await toast.boundingBox())!;
  const top = await page.evaluate(
    ([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-slot="toast"]'),
    [box.x + box.width / 2, box.y + box.height / 2],
  );
  expect(top).toBe(true);
});

test("over an open sheet, a toast's Close closes the toast and F6 reaches it; the sheet stays open", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.locator('[data-test="open"]').click();
  const sheet = page.locator('[data-test="sheet"]');
  await expect(sheet).toBeVisible();
  await press(page, "sheet-error");
  await shown(page).first().getByRole("button", { name: "Close" }).click();
  await expect(shown(page)).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await press(page, "sheet-error");
  await expect(shown(page)).toHaveCount(1);
  await page.keyboard.press("F6");
  await expect
    .poll(() =>
      page.evaluate(() => !!document.activeElement?.closest('[data-slot="toast-region"]')),
    )
    .toBe(true);
  await expect(sheet).toBeVisible();
});

test("under reduced motion a toast appears and goes at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await press(page, "only");
  const duration = await shown(page)
    .first()
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  // The global reduced-motion rule cuts every transition to 0.01 ms.
  expect(duration.split(",").every((value) => Number.parseFloat(value) < 0.001)).toBe(true);
});
