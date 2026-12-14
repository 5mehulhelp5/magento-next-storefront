import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { cartCount, setCartCookie } from "../support/cart";
import { Visitor, expectNoLeak, sweep } from "../support/leak";
import { fixtures, recording } from "../support/magento";

// The two-visitor test on the recordings (P5-6, spec 10 section 4 item 1, D-181): the part that
// needs no real session, so every pull request keeps it. Three visitors in separate browser
// contexts, each with its own cart (the fixtures' board carts, under fixed masked IDs) or none,
// load the same shop pages one after the other, each URL started by the next visitor in turn, then
// press Back: each badge shows its own count and the cart page its own lines on every page, and
// every Server Action answer is `no-store`. It searches for no markers: a board cart's product
// names are on public pages too, so only the counts and the cart page's lines tell carts apart. The
// customer half (names, addresses, orders, the wishlist, downloads) needs Magento's answers to a
// real token, which are never recorded (D-057): `magento/leak.spec.ts`.
// The board carts' recordings hold the state their reset writes (#589), so while recording, this
// spec puts its two back first: cart.spec.ts's drawer test adds to `e2e-board-drawer` before it.

test.beforeAll(async () => {
  if (recording()) await fixtures.resetCarts(["e2e-board-cart", "e2e-board-drawer"]);
});

const PAGES = [
  "/",
  "/e2e-cms",
  "/e2e",
  "/e2e/paging?color=4",
  "/e2e-simple",
  "/e2e-config",
  "/e2e-bundle",
  "/e2e-grouped",
  "/e2e-virtual",
  "/e2e-download",
  "/e2e-custom",
  "/search?q=downloadable",
  "/contact",
  "/cart",
  "/sign-in",
  "/register",
  "/forgot-password",
];

/** The cart page's lines, by product name, once the cart is read. */
async function cartLines(page: Page): Promise<string[]> {
  const cart = page.locator('main [data-slot="cart-page"]:visible:not([aria-busy="true"])');
  await expect(cart).toBeVisible();
  return cart.locator('[data-slot="cart-line-name"]').allInnerTexts();
}

async function visitor(
  browser: Browser,
  baseURL: string,
  name: string,
  cartId: string | null,
  /** The cart page's lines, exactly, newest first (the recording's order). */
  lines: string[],
): Promise<{ visitor: Visitor; lines: string[] }> {
  const context = await browser.newContext({ baseURL });
  if (cartId) await setCartCookie(context, cartId, baseURL);
  const page = await context.newPage();
  // Its own cart first, alone: the count and lines every later page must show.
  await page.goto("/cart");
  await page.waitForLoadState("networkidle");
  if (cartId) {
    const read = await cartLines(page);
    expect(read, `${name}'s cart page at setup: ${JSON.stringify(read)}`).toEqual(lines);
  }
  const count = (await cartCount(page).first().textContent()) ?? "";
  const own = new Visitor(name, page, new URL(baseURL).origin, {}, count, async (url) => {
    if (url !== "/cart") return;
    if (lines.length === 0) {
      await expect(
        page.locator('[data-slot="cart-empty"]:visible'),
        `${name}'s cart page`,
      ).toBeVisible();
      return;
    }
    const read = await cartLines(page);
    expect(read, `${name}'s cart page: ${JSON.stringify(read)}`).toEqual(lines);
  });
  return { visitor: own, lines };
}

test("three visitors with their own carts see only their own badge and lines on every page", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  // The board carts share a product, so each is compared exactly: a line of the other's (Linen Wrap
  // Dress, E2E Low stock, Merino Hiking Socks) on a cart page fails it.
  const a = await visitor(browser, baseURL!, "visitor A", "e2e-board-cart", [
    "Linen Wrap Dress",
    "Wool Mini Skirt",
    "E2E Low stock",
  ]);
  const b = await visitor(browser, baseURL!, "visitor B", "e2e-board-drawer", [
    "Wool Mini Skirt",
    "Merino Hiking Socks",
  ]);
  const guest = await visitor(browser, baseURL!, "the guest", null, []);
  // Each badge differs from the others' (A's 4, B's 3, the guest's 0), and the cart pages tell the
  // carts apart line by line.
  expect(new Set([a.visitor.cartCount, b.visitor.cartCount, guest.visitor.cartCount]).size).toBe(3);
  expect(guest.visitor.cartCount).toBe("0");

  const visitors = [a.visitor, b.visitor, guest.visitor];
  await sweep(visitors, PAGES);
  expectNoLeak(visitors, new Map());
  // The badge's summary is a Server Action each visitor called: its answers were checked above.
  for (const each of visitors) {
    expect(
      each.received.some((entry) => entry.action),
      `${each.name}'s summaries`,
    ).toBe(true);
    // Reading pages, the badge's summary included, never writes a cookie (spec 05 section 2).
    expect(each.setCookies, `${each.name}'s Set-Cookie`).toEqual([]);
  }
  // The guest, who never had a cart, ends with no cookie at all: none written by the browser either
  // (spec 05 check 1), after its cart page among the others.
  expect(await guest.visitor.page.context().cookies()).toEqual([]);
  for (const each of visitors) await each.page.context().close();
});
