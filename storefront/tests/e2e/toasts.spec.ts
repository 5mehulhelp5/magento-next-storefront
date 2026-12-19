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

const shown = (page: Page) => page.locator(`${PAGE_REGION} ${TOAST}:not([data-limited])`);

test("the page's region loads on the first press, a live region mounted empty before the first toast", async ({
  page,
}) => {
  await open(page);
  // Not in the first load: Base UI's toast loads on the first press or key, before any toast.
  await page.clock.runFor(2000);
  const region = page.locator(PAGE_REGION);
  await expect(region).toHaveCount(0);
  await page.mouse.click(1, 1);
  await expect(region).toHaveCount(1);
  await expect(region).toHaveAttribute("aria-label", "Notifications");
  await expect(region.locator(TOAST)).toHaveCount(0);
  await page.locator('[data-test="timed"]').click();
  await expect(shown(page)).toHaveCount(1);
  // Announced politely: the title is in a polite live region.
  const polite = page.locator('[aria-live="polite"]', { hasText: "Saved" });
  await expect(polite.first()).toBeAttached();
});

test("a success the page also shows closes after 6 s, not before, and waits while hovered", async ({
  page,
}) => {
  await open(page);
  await page.locator('[data-test="timed"]').click();
  await expect(shown(page)).toHaveCount(1);
  await page.clock.runFor(5500);
  await expect(shown(page)).toHaveCount(1);
  await page.clock.runFor(1000);
  await expect(shown(page)).toHaveCount(0);

  await page.locator('[data-test="timed"]').click();
  await shown(page).first().hover();
  await page.clock.runFor(10_000);
  await expect(shown(page)).toHaveCount(1);
  await page.mouse.move(0, 0);
  await page.clock.runFor(7000);
  await expect(shown(page)).toHaveCount(0);
});

test("an error and a success that is the only confirmation stay until closed", async ({ page }) => {
  await open(page);
  await page.locator('[data-test="only"]').click();
  await page.locator('[data-test="error"]').click();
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
  for (let i = 0; i < 4; i++) await page.locator('[data-test="error"]').click();
  await expect(shown(page)).toHaveCount(3);
  await expect(page.locator(`${PAGE_REGION} ${TOAST}`)).toHaveCount(4);
  await expect(shown(page).filter({ hasText: "Refused 1" })).toHaveCount(0);
  await shown(page).filter({ hasText: "Refused 4" }).getByRole("button", { name: "Close" }).click();
  await expect(shown(page)).toHaveCount(3);
  await expect(shown(page).filter({ hasText: "Refused 1" })).toHaveCount(1);
});

test("the same id replaces its toast instead of stacking a second", async ({ page }) => {
  await open(page);
  await page.locator('[data-test="same"]').click();
  await page.locator('[data-test="same"]').click();
  await expect(shown(page)).toHaveCount(1);
  await expect(shown(page)).toHaveText(/Added 2/);
});

test("a toast never takes focus; F6 moves into the region; its action works", async ({ page }) => {
  await open(page);
  const button = page.locator('[data-test="undo"]');
  await button.click();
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
  for (const name of ["timed", "only", "error"])
    await page.locator(`[data-test="${name}"]`).click();
  await expect(shown(page)).toHaveCount(3);
  expect(await page.locator("main").boundingBox()).toEqual(before);
  const position = await page
    .locator(PAGE_REGION)
    .evaluate((element) => getComputedStyle(element).position);
  expect(position).toBe("fixed");
});

test("the page's region: phone gutters and bottom edge, desktop bottom right at 380 px", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.locator('[data-test="error"]').click();
  let box = await shown(page).first().boundingBox();
  expect(box).toMatchObject({ x: 16, width: 358 });
  expect(Math.round(box!.y + box!.height)).toBe(844 - 8);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await page.locator('[data-test="error"]').click();
  box = await shown(page).first().boundingBox();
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
  await page.locator('[data-test="sheet-error"]').click();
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

test("under reduced motion a toast appears and goes at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.locator('[data-test="only"]').click();
  const duration = await shown(page)
    .first()
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  // The global reduced-motion rule cuts every transition to 0.01 ms.
  expect(duration.split(",").every((value) => Number.parseFloat(value) < 0.001)).toBe(true);
});
