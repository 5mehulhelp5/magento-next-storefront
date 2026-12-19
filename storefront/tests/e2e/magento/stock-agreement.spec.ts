import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";
import config from "@/next.config";

import { cartCount, readCartCookieOf, setCartCookie } from "../support/cart";
import { requiredTestEnv } from "../support/env";
import { fixtures, graphqlGet, graphqlPost } from "../support/magento";

// #550 (D-183): the product page's stock badge and the cart line agree, against local Magento.
// - A product on backorder (E2E-BACKORDER: quantity 0, backorders allowed) is "In stock" on its page,
//   and its cart line carries no message: Magento sells it and its quote has no error. Before #550
//   the line showed Magento's `not_available_message`, "Not enough items for sale", which Magento
//   2.4.9 computes from the legacy quantity alone.
// - A product sold out after it went into the cart: the cart line shows Magento's error at once (the
//   cart is never cached), and the page's badge says sold out within the `stock` profile's `expire`
//   (spec 01 section 3.1), the longest a stale badge can live without a webhook. The test server is
//   never the cache bridge's target (as in `stock.spec.ts`), so this measures the lifetime alone.
// E2E-PAGE-47 is a product no other browser test opens, so no other test sees it sold out.

const stock = config("phase-test").cacheLife?.stock;
if (!stock?.expire) throw new Error("next.config.ts has no stock profile");
const EXPIRE_MS = stock.expire * 1000;

const SOLD_LATER = { sku: "E2E-PAGE-47", path: "/e2e-page-47" };

test.beforeAll(async () => {
  await fixtures.reset();
});

// The fallback's box and the streamed one are both in the document until React swaps them.
const buyBox = (page: Page) =>
  page.locator('[data-slot="buy-box"]:visible:not([data-stock="unknown"])');
const lines = (page: Page) => page.locator('[data-slot="cart-line"]');

/** Deletes the cart the browser's cookie names, so the test leaves no guest cart behind. */
async function deleteBrowserCart(page: Page) {
  const cookie = await readCartCookieOf(page.context());
  if (cookie) await fixtures.deleteCart(cookie.cartId);
}

/** Adds the product at `path` from its buy box, once stock is read, and waits for Magento's answer. */
async function addFromProductPage(page: Page, path: string) {
  await page.goto(path);
  await expect(buyBox(page)).toHaveAttribute("data-stock", "in-stock");
  await expect(buyBox(page).locator('[data-slot="stock-status"]')).toHaveText(en.product.inStock);
  const button = page.locator('[data-slot="add-to-cart"]:visible');
  await expect(button).toBeEnabled();
  await button.click();
  const drawer = page.locator('[data-slot="cart-drawer"]');
  await expect(drawer.locator('[data-slot="cart-announcement"]')).toBeVisible();
  return drawer;
}

/** The buy box's stock state after a reload, or "region-error" when the hole failed. */
async function stockState(page: Page): Promise<string | null> {
  await page.reload();
  const box = buyBox(page);
  const failed = page.locator("[data-region-error]");
  await expect(box.or(failed).first()).toBeVisible({ timeout: 15_000 });
  return (await box.isVisible()) ? box.getAttribute("data-stock") : "region-error";
}

test("a product on backorder is in stock on its page and in the cart", async ({ page }) => {
  const drawer = await addFromProductPage(page, "/e2e-backorder");
  await expect(drawer.locator('[data-slot="cart-announcement"]')).toHaveText(
    en.cart.added.replace("{product}", "E2E Backorder"),
  );
  await expect(drawer.locator('[data-slot="cart-line"]')).toHaveCount(1);
  await expect(drawer.locator('[data-slot="cart-line"]').getByRole("alert")).toHaveCount(0);

  await page.goto("/cart");
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page).first().getByRole("alert")).toHaveCount(0);
  await expect(page.locator('[data-slot="cart-attention"]')).toHaveCount(0);
  await page.reload();
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page).first().locator('[data-slot="cart-line-name"]')).toHaveText(
    "E2E Backorder",
  );
  await expect(lines(page).first().getByRole("alert")).toHaveCount(0);
  // Checkout is a link, not the disabled button a marked line leaves.
  await expect(page.getByRole("link", { name: en.cart.checkout })).toBeVisible();
  await deleteBrowserCart(page);
});

test("a product sold out after it was added: the cart says so at once, its page within the stock lifetime", async ({
  page,
}, testInfo) => {
  test.setTimeout(EXPIRE_MS + 90_000);
  await fixtures.setStock(SOLD_LATER.sku, 100);
  try {
    await addFromProductPage(page, SOLD_LATER.path);

    expect((await fixtures.setStock(SOLD_LATER.sku, 0)).is_in_stock).toBe(false);
    const changed = Date.now();

    // The cart is read from Magento on every request: its line carries Magento's own error now,
    // and the cart page holds checkout with its notice.
    await page.goto("/cart");
    await expect(lines(page)).toHaveCount(1);
    await expect(lines(page).first().getByRole("alert")).not.toHaveText("");
    await expect(page.locator('[data-slot="cart-attention"]')).toHaveText(en.cart.attention);

    // The page's badge follows within `expire` of the change.
    await page.goto(SOLD_LATER.path);
    await expect
      .poll(() => stockState(page), {
        timeout: EXPIRE_MS - (Date.now() - changed),
        intervals: [2_000],
      })
      .toBe("sold-out");
    const seconds = Math.round((Date.now() - changed) / 1000);
    testInfo.annotations.push({
      type: "stock",
      description: `page sold out ${seconds} s after the change (expire ${stock.expire} s)`,
    });
    await expect(buyBox(page).locator('[data-slot="stock-status"]')).toHaveText(en.product.soldOut);
  } finally {
    await fixtures.setStock(SOLD_LATER.sku, 100);
    await deleteBrowserCart(page);
  }
});

// The coordinator's check on #550 (and its independent review): every line that truly cannot be
// bought still reaches the shopper through `errors`, the only field the cart reads now. One guest
// cart of the test's own, straight through Magento's GraphQL: each line goes in while it can be
// bought, then is made unbuyable through the control routes. The cart is read as the storefront
// reads it, each line's `errors`, `is_available` and `not_available_message` go into the test's
// annotations, and then the browser opens `/cart` with that cart, to check what the shopper sees.
// `errors` on a cart read exist only while Magento's "Enable Inventory Check On Cart Load"
// (`cataloginventory/options/enable_inventory_check`) is on, which `cli/setup` pins to 1: with it
// off, the four `errors` assertions below fail (D-183).

const LINE_FIELDS = `uid quantity is_available not_available_message errors { code message }
  product { sku } ... on ConfigurableCartItem { configured_variant { sku } }`;

type Line = {
  quantity: number;
  is_available: boolean;
  not_available_message: string | null;
  errors: { code: string; message: string }[] | null;
  product: { sku: string } | null;
  configured_variant?: { sku: string } | null;
};

type CartRead = {
  total_quantity: number;
  prices: { grand_total: { value: number } | null } | null;
  itemsV2: { items: (Line | null)[] };
};

/** The cart as Magento answers it, partial data and errors included. */
async function readCart(cartId: string) {
  const response = await fetch(requiredTestEnv("MAGENTO_GRAPHQL_URL"), {
    method: "POST",
    headers: {
      Store: "default",
      "Content-Type": "application/json",
      "X-Origin-Secret": requiredTestEnv("ORIGIN_SECRET"),
    },
    body: JSON.stringify({
      query: `query($id: String!) { cart(cart_id: $id) { total_quantity
        prices { grand_total { value } }
        itemsV2(sort: { field: ITEM_ID, order: DESC }, pageSize: 100) { items { ${LINE_FIELDS} } } } }`,
      variables: { id: cartId },
    }),
  });
  if (!response.ok) throw new Error(`cart read: ${response.status} ${await response.text()}`);
  const body = (await response.json()) as {
    data?: { cart: CartRead | null };
    errors?: { message: string }[];
  };
  if (!body.data?.cart) throw new Error(`cart read: ${JSON.stringify(body.errors ?? body)}`);
  return { cart: body.data.cart, errors: body.errors ?? [] };
}

async function addLines(cartId: string, items: Record<string, unknown>[]) {
  const data = await graphqlPost<{
    addProductsToCart: { user_errors: { message: string }[] };
  }>(
    `mutation($id: String!, $items: [CartItemInput!]!) {
      addProductsToCart(cartId: $id, cartItems: $items) { user_errors { message } }
    }`,
    { id: cartId, items },
  );
  expect(data.addProductsToCart.user_errors).toEqual([]);
}

/** Whether Magento's catalogue answer (its search index) lists the SKU, as listings read it. */
async function listed(sku: string): Promise<boolean> {
  const { products } = await graphqlGet<{ products: { items: { sku: string }[] } }>(
    "query ($sku: String!) { products(filter: { sku: { in: [$sku] } }) { items { sku } } }",
    { sku },
  );
  return products.items.some((item) => item.sku === sku);
}

const UNBUYABLE = {
  soldOut: "E2E-PAGE-48", // sold out after it was added
  short: "E2E-PAGE-49", // 3 in the cart, 1 left
  variant: "E2E-CONFIG-BLACK-M", // a configurable's variant sold out
  bundle: "E2E-BUNDLE", // its selection E2E-PART-A sold out
} as const;
const DISABLED = "E2E-PAGE-44";
const toasts = (page: Page) => page.locator('[data-slot="toast-region"] [data-slot="toast"]');

test("every line that cannot be bought is marked with Magento's errors, a backorder line is not, and a disabled product's line is gone with the page's toast", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const testInfo = test.info();
  const { createGuestCart } = await graphqlPost<{ createGuestCart: { cart: { id: string } } }>(
    "mutation { createGuestCart { cart { id } } }",
  );
  const cartId = createGuestCart.cart.id;
  const bundle = await graphqlPost<{
    products: { items: { items: { options: { uid: string; product: { sku: string } }[] }[] }[] };
  }>(
    `{ products(filter: { sku: { eq: "E2E-BUNDLE" } }) { items { ... on BundleProduct {
      items { options { uid product { sku } } } } } } }`,
  );
  const partA = bundle.products.items[0]?.items[0]?.options.find(
    (o) => o.product.sku === "E2E-PART-A",
  );
  if (!partA) throw new Error("E2E-BUNDLE has no E2E-PART-A selection");

  await addLines(cartId, [
    { sku: UNBUYABLE.soldOut, quantity: 1 },
    { sku: UNBUYABLE.short, quantity: 3 },
    { sku: DISABLED, quantity: 1 },
    { sku: UNBUYABLE.variant, parent_sku: "E2E-CONFIG", quantity: 1 },
    { sku: UNBUYABLE.bundle, quantity: 1, selected_options: [partA.uid] },
    { sku: "E2E-BACKORDER", quantity: 3 },
  ]);
  try {
    // The shopper sees the cart while every line is buyable, so the browser knows its six lines
    // (#562), the disabled product's among them.
    await setCartCookie(page.context(), cartId);
    await page.goto("/cart");
    await expect(lines(page)).toHaveCount(6);
    // The memory holds the page's own read of the cart (the summary may write it first, with none).
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (
              JSON.parse(localStorage.getItem("sf_cart_known") ?? "null") as {
                read: string | null;
              } | null
            )?.read ?? null,
        ),
      )
      .not.toBeNull();
    await expect(toasts(page)).toHaveCount(0);

    await fixtures.setStock(UNBUYABLE.soldOut, 0);
    await fixtures.setStock(UNBUYABLE.short, 1);
    await fixtures.setStatus(DISABLED, false);
    await fixtures.setStock(UNBUYABLE.variant, 0);
    await fixtures.setStock("E2E-PART-A", 0);

    const { cart, errors } = await readCart(cartId);
    const bySku = new Map(
      cart.itemsV2.items.flatMap((line) =>
        line?.product ? [[line.configured_variant?.sku ?? line.product.sku, line] as const] : [],
      ),
    );
    for (const [sku, line] of bySku) {
      testInfo.annotations.push({
        type: "cart line",
        description: `${sku} ×${line.quantity}: errors ${JSON.stringify(line.errors)}, is_available ${line.is_available}, not_available_message ${JSON.stringify(line.not_available_message)}`,
      });
    }
    testInfo.annotations.push({
      type: "cart",
      description: `total_quantity ${cart.total_quantity}, grand_total ${cart.prices?.grand_total?.value}; ${cart.itemsV2.items.filter((line) => line === null).length} null lines; errors ${JSON.stringify(errors.map((e) => e.message))}`,
    });

    // Every line's three fields, in the failure message of any assertion below: the job's log shows
    // them when the step's artifact cannot be opened.
    const fields = JSON.stringify([...bySku.entries()]);
    // Magento: every unbuyable line carries `errors` with a message the storefront can show (with
    // the inventory check on cart load on). The read uses the storefront's own `itemsV2` arguments.
    for (const sku of Object.values(UNBUYABLE)) {
      const messages = (bySku.get(sku)?.errors ?? []).map((e) => e.message).filter(Boolean);
      expect(
        messages.length,
        `${sku} carries a message of Magento's; lines: ${fields}`,
      ).toBeGreaterThan(0);
    }
    // The backorder line is there, at its quantity, with no error.
    expect(bySku.get("E2E-BACKORDER")?.quantity, fields).toBe(3);
    expect(bySku.get("E2E-BACKORDER")?.errors ?? [], fields).toEqual([]);
    // Magento 2.4.9 drops a disabled product's line from the cart it answers (its quote item
    // collection marks the item deleted: `Quote\Model\ResourceModel\Quote\Item\Collection::
    // _assignProducts`, the same path as a deleted product), with no error of its own.
    expect(bySku.has(DISABLED), fields).toBe(false);

    // The shopper's view of the same cart.
    await page.goto("/cart");
    await expect(lines(page)).toHaveCount(bySku.size);
    const line = (name: string) =>
      lines(page).filter({ has: page.locator('[data-slot="cart-line-name"]', { hasText: name }) });
    // Each line shows exactly Magento's own messages, one alert each (a bundle can have two).
    const names: Record<string, string> = {
      [UNBUYABLE.soldOut]: "E2E Paging 48",
      [UNBUYABLE.short]: "E2E Paging 49",
      [UNBUYABLE.variant]: "E2E Configurable",
      [UNBUYABLE.bundle]: "E2E Bundle",
    };
    for (const [sku, name] of Object.entries(names)) {
      const messages = (bySku.get(sku)?.errors ?? []).map((e) => e.message).filter(Boolean);
      await expect(line(name), `${name} is one line`).toHaveCount(1);
      await expect(
        line(name).getByRole("alert"),
        `${name} shows Magento's messages; lines: ${fields}`,
      ).toHaveText(messages);
    }
    await expect(line("E2E Backorder")).toHaveCount(1);
    await expect(line("E2E Backorder").getByRole("alert")).toHaveCount(0);
    // The disabled product's line is gone, and the page's error toast says so (#562); the count and
    // total are Magento's.
    await expect(line("E2E Paging 44")).toHaveCount(0);
    await expect(toasts(page).filter({ hasText: en.cart.lineGone })).toHaveCount(1);
    await expect(toasts(page)).toHaveAttribute("data-tone", "error");
    await expect(cartCount(page)).toHaveText(String(cart.total_quantity));
    const total = cart.prices?.grand_total?.value;
    if (total == null) throw new Error("Magento answered no grand total");
    await expect(page.locator('[data-slot="cart-total"]')).toContainText(total.toFixed(2));
    // The notice above the lines, and Checkout held.
    await expect(page.locator('[data-slot="cart-attention"]')).toHaveText(en.cart.attention);
    await expect(page.getByRole("button", { name: en.cart.checkout })).toBeDisabled();
    await expect(page.getByRole("link", { name: en.cart.checkout })).toHaveCount(0);

    // Magento 2.4.9 only leaves the line out (the Magento check of 023629e, run 50540921491): the
    // read deletes nothing, and the line is back once its product is enabled again, so the toast's
    // message says only that it is no longer available (the owner, on #562).
    await fixtures.setStatus(DISABLED, true);
    const again = await readCart(cartId);
    const skus = again.cart.itemsV2.items.flatMap((item) =>
      item?.product ? [item.configured_variant?.sku ?? item.product.sku] : [],
    );
    testInfo.annotations.push({ type: "after enabling", description: JSON.stringify(skus) });
    expect(skus, "the line is back once its product is enabled again").toContain(DISABLED);
  } finally {
    await fixtures.setStock(UNBUYABLE.soldOut, 100);
    await fixtures.setStock(UNBUYABLE.short, 100);
    await fixtures.setStatus(DISABLED, true);
    await fixtures.setStock(UNBUYABLE.variant, 100);
    await fixtures.setStock("E2E-PART-A", 100);
    await fixtures.deleteCart(cartId);
    // The scheduled indexer may have dropped the disabled product from listing answers meanwhile
    // (`cms-live-content.spec.ts`): wait until it is listed again, so `e2e/paging` holds its 50
    // products for the tests after this one.
    await expect.poll(() => listed(DISABLED), { timeout: 180_000, intervals: [5_000] }).toBe(true);
  }
});
