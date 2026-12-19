import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { readFileSync } from "node:fs";
import path from "node:path";

import { setCartCookie } from "../support/cart";
import { injectData, removeInjection } from "../support/fixture-origin";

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

/** The board cart's recorded read: three lines, the dress, the skirt and the low-stock line. */
function boardCart(): { itemsV2: { items: { uid: string }[] } } & Record<string, unknown> {
  const file = path.join(process.cwd(), "tests/fixtures/origin/Cart/8f4ccb9bf2047be2.json");
  return (JSON.parse(readFileSync(file, "utf8")) as { response: { data: { cart: never } } })
    .response.data.cart;
}

/** The board cart without one line, as Magento answers it once the line is removed. */
function withoutLine(uid: string) {
  const cart = boardCart();
  return {
    ...cart,
    itemsV2: { ...cart.itemsV2, items: cart.itemsV2.items.filter((item) => item.uid !== uid) },
  };
}

/**
 * The low-stock line's uid, as the recording has it now (a new recording gives new uids). Read when
 * used, as `boardCart()` is: a recording run rewrites the board cart's recording while it runs, so a
 * uid read when the file loaded would no longer be the injected cart's.
 */
function lowStock(): string {
  const item = (boardCart().itemsV2.items as { uid: string; product: { sku: string } }[]).find(
    (entry) => entry.product.sku === "E2E-LOWSTOCK",
  );
  if (!item) throw new Error("the board cart's recording has no E2E-LOWSTOCK line");
  return item.uid;
}

/**
 * A and B change the cart, so each has a cart of its own that no other spec reads (two workers run
 * in CI), answered by injections: the board cart's recorded lines, then the same without one.
 */
async function ownCart(id: string, cart: unknown) {
  await removeInjection("Cart", { cartId: id });
  await injectData("Cart", { cartId: id }, { cart }, 60);
}

async function forgetOwnCart(id: string) {
  await removeInjection("Cart", { cartId: id });
  await removeInjection("RemoveCartLine", { cartId: id, uid: lowStock() });
}

const knownList = (page: Page, field: "lines" | "removed") =>
  page.evaluate(
    ({ key, name }) =>
      (JSON.parse(localStorage.getItem(key) ?? "null") as Record<string, string[]> | null)?.[
        name
      ] ?? [],
    { key: STORAGE_KEY, name: field },
  );

test("a removal whose answer is lost raises nothing on the next load (#562, A)", async ({
  page,
  context,
}) => {
  const id = "e2e-cart-toasts-a";
  await setCartCookie(context, id);
  await ownCart(id, boardCart());
  try {
    await page.goto("/cart");
    await expect(page.locator(LINES)).toHaveCount(3);
    await expect.poll(() => memoryRead(page)).not.toBeNull();
    // Magento removes the line, and the connection drops before its answer reaches the browser.
    await injectData(
      "RemoveCartLine",
      { cartId: id, uid: lowStock() },
      { removeItemFromCart: { cart: withoutLine(lowStock()) } },
    );
    await page.route("**/*", async (route) => {
      if (route.request().method() !== "POST" || !route.request().headers()["next-action"]) {
        return route.fallback();
      }
      await route.fetch();
      return route.abort();
    });
    await page
      .getByRole("button", { name: en.cart.removeLine.replace("{name}", "E2E Low stock") })
      .click();
    await expect.poll(() => knownList(page, "removed")).toEqual([lowStock()]);
    await page.unrouteAll({ behavior: "wait" });
    await ownCart(id, withoutLine(lowStock()));
    await page.reload();
    await expect(page.locator(LINES)).toHaveCount(2);
    await expect.poll(() => memoryRead(page)).not.toBeNull();
    await page.waitForTimeout(1000);
    await expect(toast(page, en.cart.lineGone)).toHaveCount(0);
  } finally {
    await forgetOwnCart(id);
  }
});

test("a read taken before a removal and shown after it does not teach the line again (#562, B)", async ({
  page,
  context,
}) => {
  const id = "e2e-cart-toasts-b";
  await setCartCookie(context, id);
  await ownCart(id, boardCart());
  const other = await context.newPage();
  try {
    await page.goto("/cart");
    await expect(page.locator(LINES)).toHaveCount(3);
    await expect.poll(() => memoryRead(page)).not.toBeNull();
    // A second tab removes the line, and Magento answers.
    await injectData(
      "RemoveCartLine",
      { cartId: id, uid: lowStock() },
      { removeItemFromCart: { cart: withoutLine(lowStock()) } },
    );
    await other.goto("/cart");
    await expect(other.locator(LINES)).toHaveCount(3);
    await other
      .getByRole("button", { name: en.cart.removeLine.replace("{name}", "E2E Low stock") })
      .click();
    await expect(other.locator(LINES)).toHaveCount(2);
    await ownCart(id, withoutLine(lowStock()));
    // The first tab goes away and comes Back: the page may show its older read again, which still
    // has the line. It must not be learnt again.
    await page.locator("header").getByRole("link").first().click();
    await page.waitForURL((url) => !url.pathname.endsWith("/cart"));
    await page.goBack();
    await expect(page.locator(LINES).first()).toBeVisible();
    await page.waitForTimeout(1000);
    expect(await knownList(page, "lines")).not.toContain(lowStock());
    await page.reload();
    await expect(page.locator(LINES)).toHaveCount(2);
    await page.waitForTimeout(1000);
    await expect(toast(page, en.cart.lineGone)).toHaveCount(0);
  } finally {
    await other.close();
    await forgetOwnCart(id);
  }
});

test("the reorder's message is drawn by the server where its toast will be, for a page that never hydrates", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  // No script of the app loads (its stylesheets do): the page stays as the server streamed it.
  await page.route(
    (url) => url.pathname.startsWith("/_next/static/") && url.pathname.endsWith(".js"),
    (route) => route.abort(),
  );
  await page.goto("/cart?reorder=partial");
  const notice = page.locator('[data-slot="reorder-notice"]');
  await expect(notice).toHaveText(en.cart.reorderPartial);
  await expect(notice).toHaveCSS("position", "fixed");
  // Out of the page's flow, at the window's bottom edge where the toast region sits (desktop: 32 px).
  const height = page.viewportSize()?.height ?? 0;
  await expect
    .poll(
      async () => {
        const box = await notice.boundingBox();
        return box ? Math.round(box.y + box.height) : null;
      },
      { message: "the notice's bottom edge, 32 px above the window's" },
    )
    .toBe(height - 32);
});
