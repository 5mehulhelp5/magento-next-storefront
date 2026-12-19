import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";

// The cart page's two toasts (#579, #562; the CartPage boards "reorder partly added" and "an item
// was removed"), against the fixture origin's recording of the board cart `e2e-board-cart`. The
// board cart is only read here, so the recordings need no reset.

const REGION = '[data-slot="toast-region"]';
const FALLBACK = '[data-slot="toast-fallback"]';
const TOAST = '[data-slot="toast"]';
const LINES = '[data-slot="cart-line"]';
/** Spec 07 section 7's layout-shift budget. */
const CLS_BUDGET = 0.01;
const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
} as const;
const STORAGE_KEY = "sf_cart_known";

/** The cart page read the memory last compared, or null (none yet, or only the summary's). */
const memoryRead = (page: Page) =>
  page.evaluate(
    (key) =>
      (JSON.parse(localStorage.getItem(key) ?? "null") as { read: string | null } | null)?.read ??
      null,
    STORAGE_KEY,
  );

const toast = (page: Page, title: string) =>
  page.locator(`${REGION} ${TOAST}`).filter({ hasText: title });

/** Sums the page's layout shifts from its first paint (as `footer-waits.spec.ts` does). */
async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    const sum = { value: 0 };
    (window as unknown as { __cls: typeof sum }).__cls = sum;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!entry.hadRecentInput) sum.value += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
}

async function settledShifts(page: Page): Promise<number> {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await page.waitForTimeout(500);
  return page.evaluate(() => (window as unknown as { __cls: { value: number } }).__cls.value);
}

async function cartPage(browser: Browser, viewport: { width: number; height: number }) {
  const context = await browser.newContext({ viewport });
  await setCartCookie(context, "e2e-board-cart");
  return { context, page: await context.newPage() };
}

for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  test(`a reorder that partly worked raises its toast once, and nothing in the cart moves (${device})`, async ({
    browser,
  }) => {
    const { context, page } = await cartPage(browser, viewport);
    await watchShifts(page);
    await page.goto("/cart?reorder=partial");
    const raised = toast(page, en.cart.reorderPartial);
    await expect(raised).toBeVisible();
    await expect(raised).toHaveAttribute("data-tone", "error");
    await expect(page.locator(LINES)).toHaveCount(3);
    // The address drops the parameter as the toast is raised, so a reload does not raise it again.
    await expect(page).toHaveURL(/\/cart$/);
    expect(
      await settledShifts(page),
      "the layout-shift sum of /cart?reorder=partial",
    ).toBeLessThanOrEqual(CLS_BUDGET);
    // It stays until closed (an error), and nothing else on the page names it.
    await page.waitForTimeout(7000);
    await expect(raised).toBeVisible();
    await expect(page.locator("main").getByText(en.cart.reorderPartial)).toHaveCount(0);

    await page.reload();
    await expect(page.locator(LINES)).toHaveCount(3);
    await page.waitForTimeout(1000);
    await expect(toast(page, en.cart.reorderPartial)).toHaveCount(0);
    await context.close();
  });
}

test("going back to the reorder's cart page does not raise its toast again", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  await page.goto("/cart?reorder=partial");
  await expect(toast(page, en.cart.reorderPartial)).toBeVisible();
  await page.goto("/");
  await page.goBack();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.locator(LINES)).toHaveCount(3);
  await page.waitForTimeout(1000);
  await expect(toast(page, en.cart.reorderPartial)).toHaveCount(0);
});

test("the reorder's toast shows plainly when the toasts' code cannot be loaded", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  // The toasts' region and Base UI's toast are their own chunk, loaded with the first toast
  // (`toaster.tsx`): refuse any chunk that holds the region's code.
  const blocked: string[] = [];
  await page.route("**/_next/static/chunks/**", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (body.includes("toast-region")) {
      blocked.push(route.request().url());
      return route.abort();
    }
    return route.fulfill({ response, body });
  });
  await page.goto("/cart?reorder=partial");
  const fallback = page.locator(FALLBACK);
  await expect(fallback.locator(TOAST)).toHaveText(en.cart.reorderPartial);
  expect(blocked.length, "the toasts' chunk was asked for and refused").toBeGreaterThan(0);
  await expect(page.locator(LINES)).toHaveCount(3);
  await fallback.getByRole("button", { name: en.toast.close }).click();
  await expect(fallback.locator(TOAST)).toHaveCount(0);
});

test("a line the browser knew that Magento's cart no longer has raises the toast, once", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  await page.goto("/cart");
  await expect(page.locator(LINES)).toHaveCount(3);
  // The first read with no memory raises nothing and leaves the cart's lines known: wait until the
  // memory holds the page's own read (the summary may write it first, with no read).
  await expect.poll(() => memoryRead(page)).not.toBeNull();
  await expect(toast(page, en.cart.lineGone)).toHaveCount(0);

  // A line this browser knew in the same cart: Magento's answer no longer has it, as when its
  // product was disabled or deleted.
  await page.evaluate((key) => {
    const known = JSON.parse(localStorage.getItem(key) ?? "{}") as { lines: string[] };
    localStorage.setItem(
      key,
      JSON.stringify({ ...known, lines: [...known.lines, "MTIzNDU2Nzg="] }),
    );
  }, STORAGE_KEY);
  await page.reload();
  const raised = toast(page, en.cart.lineGone);
  await expect(raised).toBeVisible();
  await expect(raised).toHaveAttribute("data-tone", "error");
  await expect(page.locator(LINES)).toHaveCount(3);

  // Compared once: the memory now holds Magento's lines.
  await page.reload();
  await expect(page.locator(LINES)).toHaveCount(3);
  await page.waitForTimeout(1000);
  await expect(toast(page, en.cart.lineGone)).toHaveCount(0);
});

test("a line known in another cart raises nothing (a guest's cart merged at sign-in)", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  await page.addInitScript((key) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      key,
      JSON.stringify({ cart: "ffffffffffffffff", lines: ["MTIzNDU2Nzg="], read: null }),
    );
  }, STORAGE_KEY);
  await page.goto("/cart");
  await expect(page.locator(LINES)).toHaveCount(3);
  await page.waitForTimeout(1000);
  await expect(toast(page, en.cart.lineGone)).toHaveCount(0);
});
