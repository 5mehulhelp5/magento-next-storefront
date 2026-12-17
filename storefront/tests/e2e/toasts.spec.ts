import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// The toast primitive's behaviour (#546; research 20 section 6; the design system's Toast README),
// on the bench page tests/e2e/pages/toasts.test: where toasts sit, how long they stay, how many
// show, how they are announced, that they never take focus, and how a modal's toasts behave.
// Needs no Magento data beyond the shop frame.

const BENCH = "/default/e2e/toasts.test";
const PAGE_REGION = '[data-slot="toast-region"]:not([data-modal])';
const MODAL_REGION = '[data-slot="toast-region"][data-modal]';
const TOAST = '[data-slot="toast"]';
// An urgent toast is `aria-hidden` and announced through Base UI's own `role="alert"` copy, so its
// close button is found by its slot, not by role.
const CLOSE = '[data-slot="toast-close"]';

async function open(page: Page) {
  await page.clock.install();
  await page.goto(BENCH);
  await expect(page.getByRole("heading", { name: "Toasts" })).toBeVisible();
}

const shown = (page: Page, region = PAGE_REGION) =>
  page.locator(`${region} ${TOAST}:not([data-limited])`);

test("the page's region is a live region, mounted empty before the first toast", async ({
  page,
}) => {
  await open(page);
  const region = page.locator(PAGE_REGION);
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
  // Announced urgently: Base UI's high priority puts the error in an assertive live region.
  await expect(
    page.locator('[role="alert"], [aria-live="assertive"]', { hasText: "Refused" }).first(),
  ).toBeAttached();
  await error.locator(CLOSE).click();
  await expect(shown(page)).toHaveCount(1);
  await expect(shown(page)).toHaveText(/Sent/);
});

test("at most three show; a fourth hides the oldest until one closes", async ({ page }) => {
  await open(page);
  for (let i = 0; i < 4; i++) await page.locator('[data-test="error"]').click();
  await expect(shown(page)).toHaveCount(3);
  await expect(page.locator(`${PAGE_REGION} ${TOAST}`)).toHaveCount(4);
  await expect(shown(page).filter({ hasText: "Refused 1" })).toHaveCount(0);
  await shown(page).filter({ hasText: "Refused 4" }).locator(CLOSE).click();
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

test("in an open sheet, toasts sit in its region, can be pressed and keep the sheet open", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.locator('[data-test="open"]').click();
  const sheet = page.locator('[data-test="sheet"]');
  await expect(sheet).toBeVisible();
  await page.locator('[data-test="sheet-error"]').click();
  const inSheet = shown(page, MODAL_REGION);
  await expect(inSheet).toHaveCount(1);
  await expect(shown(page)).toHaveCount(0);
  // Below the title row: 61 px, plus 8 px.
  const sheetBox = (await sheet.boundingBox())!;
  const toastBox = (await inSheet.boundingBox())!;
  expect(Math.round(toastBox.y - sheetBox.y)).toBe(69);
  expect(Math.round(toastBox.x - sheetBox.x)).toBe(8);

  // Escape on a focused toast closes the toast, not the sheet.
  await inSheet.focus();
  await page.keyboard.press("Escape");
  await expect(inSheet).toHaveCount(0);
  await expect(sheet).toBeVisible();

  // Its close button can be pressed without closing the sheet.
  await page.locator('[data-test="sheet-error"]').click();
  await inSheet.locator(CLOSE).click();
  await expect(inSheet).toHaveCount(0);
  await expect(sheet).toBeVisible();
});

test("closing the sheet moves its open toasts to the page with their time left", async ({
  page,
}) => {
  await open(page);
  await page.locator('[data-test="open"]').click();
  await page.locator('[data-test="sheet-error"]').click();
  await page.locator('[data-test="sheet-timed"]').click();
  await expect(shown(page, MODAL_REGION)).toHaveCount(2);
  await page.clock.runFor(2000);
  await page.getByRole("button", { name: "Close sheet" }).click();
  // The sheet's exit runs on the installed clock's frames.
  await page.clock.runFor(1000);
  await expect(page.locator('[data-test="sheet"]')).toHaveCount(0);
  await expect(shown(page)).toHaveCount(2);
  // The success had 3 s left when the sheet unmounted; the error stays.
  await page.clock.runFor(3500);
  await expect(shown(page)).toHaveCount(1);
  await expect(shown(page)).toHaveText(/Refused/);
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
