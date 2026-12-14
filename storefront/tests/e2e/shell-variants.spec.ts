import { expect, test } from "@playwright/test";

import { en } from "@/messages/en";

// The shop header and footer in states the demo shop does not reach (#270's review): a failed menu
// read, and a shop name too long for a phone. Test pages: tests/e2e/pages/shell-*.test/.

for (const [label, viewport] of [
  ["desktop", { width: 1280, height: 800 }],
  ["narrowest desktop", { width: 1024, height: 768 }],
  ["phone", { width: 390, height: 844 }],
  ["narrow phone", { width: 320, height: 700 }],
] as const) {
  test(`a failed menu read shows one error box in the header (${label})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/default/e2e/shell-failed-menu.test");
    const header = page.getByTestId("failed-menu").locator('header[data-slot="header"]');
    const box = header.locator("[data-region-error]:visible");
    await expect(box).toHaveCount(1);
    await expect(box).toContainText(en.unavailable.region);
    await expect(header.getByRole("button", { name: en.error.retry })).toHaveCount(1);
    // The rest of the header is still there.
    await expect(header.getByRole("link", { name: en.header.cart })).toBeVisible();
    // The box fits the header's 60 px row (#275's review): on phones the compact box, from lg the
    // message on one line.
    expect((await header.locator(":scope > div").boundingBox())?.height).toBe(60);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBe(0);
  });
}

test("a failed menu read shows one error box in the footer's category column (#571)", async ({
  page,
}) => {
  await page.goto("/default/e2e/shell-failed-menu.test");
  const footer = page.getByTestId("failed-menu").locator('footer[data-slot="footer"]');
  const column = footer.getByRole("navigation", { name: en.footer.categories });
  await expect(column.locator("[data-region-error]:visible")).toHaveCount(1);
  await expect(column).toContainText(en.unavailable.region);
  await expect(column.getByRole("button", { name: en.error.retry })).toHaveCount(1);
  // The rest of the footer is still there.
  await expect(column.getByRole("heading", { name: en.footer.categories })).toBeVisible();
  await expect(footer.locator("hr")).toBeVisible();
});

test("a long shop name never makes a 320 px page scroll sideways", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/default/e2e/shell-long-name.test");
  const scope = page.getByTestId("long-name");
  await expect(scope.locator('footer[data-slot="footer"]')).toBeVisible();
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  expect(await overflow()).toBe(0);

  // The drawer keeps its close button inside it.
  await scope.locator('[data-slot="mobile-nav-trigger"]').click();
  const drawer = page.getByRole("dialog", { name: en.header.menu });
  await expect(drawer).toBeVisible();
  const close = drawer.getByRole("button", { name: en.header.closeMenu });
  // Measured where the drawer comes to rest: it slides in from 2.5rem to the left (#535). Base UI
  // removes data-starting-style when the transition starts; then wait for it to finish. A cancelled
  // animation (its element re-rendered or its transition replaced) rejects `finished`: also done.
  await expect(drawer).not.toHaveAttribute("data-starting-style");
  await drawer.evaluate((element) =>
    Promise.allSettled(
      element.getAnimations({ subtree: true }).map((animation) => animation.finished),
    ),
  );
  const [panel, button] = [await drawer.boundingBox(), await close.boundingBox()];
  expect(button!.x + button!.width).toBeLessThanOrEqual(panel!.x + panel!.width);
  expect(await overflow()).toBe(0);
});
