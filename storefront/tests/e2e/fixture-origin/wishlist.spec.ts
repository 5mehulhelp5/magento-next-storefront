import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { injectData as inject, removeInjection, requestCount } from "../support/fixture-origin";
import { setSessionCookie } from "../support/session";
import { customerWishlist, expectHeart, WISHLIST_PAGE, wishlistData } from "../support/wishlist";
import type { WishlistProduct } from "../support/wishlist";

// The wishlist (P5-7, spec 05 section 5, D-165) against the fixture origin, as CI runs it: a guest's
// heart keeps the product in the browser and calls no Magento; a customer's heart, wishlist page and
// Remove send the wishlist's documents with the session's token, whose answers the origin gives from
// an injection (Magento's answers to a customer token are never recorded, D-057); and a guest's list
// is merged once the visitor is signed in. The real Magento's side is `magento/wishlist.spec.ts`.

test.describe.configure({ mode: "serial" });

const STORAGE_KEY = "sf_wishlist";
const HEART = { name: en.product.addToWishlist };
const heart = (page: Page) =>
  page.locator('[data-slot="buy-box"]:visible').getByRole("button", HEART);
const guestList = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]") as string[], STORAGE_KEY);

const SIMPLE: WishlistProduct = {
  id: "7",
  sku: "E2E-SIMPLE",
  name: "E2E Simple",
  urlKey: "e2e-simple",
  price: 25,
};
const CONFIG: WishlistProduct = {
  id: "8",
  sku: "E2E-CONFIG",
  name: "E2E Configurable",
  urlKey: "e2e-config",
  type: "ConfigurableProduct",
  price: 50,
  maximum: 55,
};

/** What this file injected, taken back after each test so no answer is left for the next. */
const injected: [string, Record<string, unknown>][] = [];

async function injectData(
  operation: string,
  variables: Record<string, unknown>,
  data: unknown,
  times = 1,
) {
  injected.push([operation, variables]);
  await inject(operation, variables, data, times);
}

test.afterEach(async () => {
  for (const [operation, variables] of injected.splice(0)) {
    await removeInjection(operation, variables);
  }
});

test("a guest's heart keeps the product in this browser", async ({ page }) => {
  await page.goto("/e2e-simple");
  await expectHeart(heart(page), false);
  await heart(page).click();
  await expectHeart(heart(page), true);
  expect(await guestList(page)).toEqual(["E2E-SIMPLE"]);

  await page.reload();
  await expectHeart(heart(page), true);
  await heart(page).click();
  await expectHeart(heart(page), false);
  expect(await guestList(page)).toEqual([]);
});

test("a customer's heart shows what is kept and adds with the session's token", async ({
  page,
  baseURL,
}) => {
  await setSessionCookie(page.context(), baseURL);
  await injectData("CustomerWishlistEntries", WISHLIST_PAGE, customerWishlist([]), 5);
  await page.goto("/e2e-simple");
  await expect
    .poll(() => requestCount("CustomerWishlistEntries", WISHLIST_PAGE))
    .toBeGreaterThan(0);
  await expectHeart(heart(page), false);

  const add = { wishlistId: "0", items: [{ sku: "E2E-SIMPLE", quantity: 1 }], ...WISHLIST_PAGE };
  await injectData("AddProductsToWishlist", add, {
    addProductsToWishlist: { wishlist: wishlistData([SIMPLE]), user_errors: [] },
  });
  await heart(page).click();
  await expectHeart(heart(page), true);
  expect(await requestCount("AddProductsToWishlist", add)).toBe(1);
  expect(await guestList(page)).toEqual([]);

  const remove = { wishlistId: "0", ids: ["7"], ...WISHLIST_PAGE };
  await injectData("RemoveProductsFromWishlist", remove, {
    removeProductsFromWishlist: { wishlist: wishlistData([]), user_errors: [] },
  });
  await heart(page).click();
  await expectHeart(heart(page), false);
  expect(await requestCount("RemoveProductsFromWishlist", remove)).toBe(1);
});

test("the wishlist page lists the kept products; Remove takes one out", async ({
  page,
  baseURL,
}) => {
  await setSessionCookie(page.context(), baseURL);
  await injectData("CustomerWishlist", WISHLIST_PAGE, customerWishlist([SIMPLE, CONFIG]), 1);
  await injectData("CustomerWishlist", WISHLIST_PAGE, customerWishlist([CONFIG]), 5);
  await page.goto("/account/wishlist");
  const items = page.locator('[data-slot="wishlist-item"]:visible');
  await expect(items).toHaveCount(2);
  const simple = items.filter({ hasText: "E2E Simple" });
  await expect(simple.getByRole("button", { name: en.product.addToCart })).toBeVisible();
  await expect(simple.locator('[data-slot="stock-status"]')).toHaveText(en.product.inStock);
  const config = items.filter({ hasText: "E2E Configurable" });
  await expect(
    config.getByRole("link", { name: en.accountPages.wishlistChooseOptions }),
  ).toHaveAttribute("href", "/e2e-config");

  const remove = { wishlistId: "0", ids: ["7"], ...WISHLIST_PAGE };
  await injectData("RemoveProductsFromWishlist", remove, {
    removeProductsFromWishlist: { wishlist: wishlistData([CONFIG]), user_errors: [] },
  });
  await simple
    .getByRole("button", { name: en.account.wishlistRemoveLabel.replace("{name}", "E2E Simple") })
    .click();
  await expect(items).toHaveCount(1);
  await expect(items).toContainText("E2E Configurable");
});

test("the empty wishlist says how to fill it; the page is private and never stored", async ({
  page,
  baseURL,
}) => {
  await setSessionCookie(page.context(), baseURL);
  await injectData("CustomerWishlist", WISHLIST_PAGE, customerWishlist(null), 3);
  const response = await page.goto("/account/wishlist");
  const cacheControl = response?.headers()["cache-control"] ?? "";
  expect(cacheControl).toContain("private");
  expect(cacheControl).toContain("no-store");
  expect(cacheControl).not.toMatch(/s-maxage|public/);
  await expect(page.locator('[data-slot="wishlist-empty"]:visible')).toContainText(
    en.accountPages.wishlistEmptyBody,
  );
});

test("a guest's list is merged once the visitor is signed in, adding only what is new", async ({
  page,
  baseURL,
}) => {
  await page.goto("/e2e-simple");
  // The guest's first read runs once the page has loaded, which can be after `goto` returns: let
  // it end before signing in, or it spends the answers injected below for the reload's reads.
  await expect(heart(page)).not.toHaveAttribute("aria-disabled");
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key!, value!),
    [STORAGE_KEY, JSON.stringify(["E2E-SIMPLE", "E2E-CONFIG"])],
  );
  await setSessionCookie(page.context(), baseURL);
  // The heart's first read, the merge's read, then the read after the merge.
  await injectData("CustomerWishlistEntries", WISHLIST_PAGE, customerWishlist([SIMPLE]), 2);
  await injectData("CustomerWishlistEntries", WISHLIST_PAGE, customerWishlist([SIMPLE, CONFIG]), 3);
  const add = { wishlistId: "0", items: [{ sku: "E2E-CONFIG", quantity: 1 }], ...WISHLIST_PAGE };
  await injectData("AddProductsToWishlist", add, {
    addProductsToWishlist: { wishlist: wishlistData([SIMPLE, CONFIG]), user_errors: [] },
  });
  await page.reload();
  await expect.poll(() => guestList(page)).toEqual([]);
  expect(await requestCount("AddProductsToWishlist", add)).toBe(1);
  await expectHeart(heart(page), true);
});
