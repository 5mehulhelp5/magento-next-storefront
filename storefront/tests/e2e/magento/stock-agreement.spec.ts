import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";
import config from "@/next.config";

import { requiredTestEnv } from "../support/env";
import { fixtures, graphqlPost } from "../support/magento";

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
  await expect(lines(page).first().getByRole("alert")).toHaveCount(0);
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
  }
});

// The coordinator's check on #550: every line that truly cannot be bought still reaches the shopper
// through `errors`, the only field the cart reads now. Straight against Magento's GraphQL, a guest
// cart of the test's own: each case is put into the cart while it can be bought, then made
// unbuyable through the control routes, and the cart is read as the storefront reads it. Each
// line's `errors`, `is_available` and `not_available_message` go into the test's annotations.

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

/** The cart as Magento answers it, partial data and errors included (a disabled product's line). */
async function readCart(cartId: string) {
  const response = await fetch(requiredTestEnv("MAGENTO_GRAPHQL_URL"), {
    method: "POST",
    headers: {
      Store: "default",
      "Content-Type": "application/json",
      "X-Origin-Secret": requiredTestEnv("ORIGIN_SECRET"),
    },
    body: JSON.stringify({
      query: `query($id: String!) { cart(cart_id: $id) { itemsV2 { items { ${LINE_FIELDS} } } } }`,
      variables: { id: cartId },
    }),
  });
  if (!response.ok) throw new Error(`cart read: ${response.status} ${await response.text()}`);
  const body = (await response.json()) as {
    data?: { cart: { itemsV2: { items: (Line | null)[] } } | null };
    errors?: { message: string }[];
  };
  return { lines: body.data?.cart?.itemsV2.items ?? [], errors: body.errors ?? [] };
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

test("every line that cannot be bought carries Magento's errors; a backorder line carries none", async () => {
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
    { sku: "E2E-PAGE-48", quantity: 1 }, // sold out after it was added
    { sku: "E2E-PAGE-49", quantity: 3 }, // more than will be left
    { sku: "E2E-PAGE-44", quantity: 1 }, // disabled after it was added
    { sku: "E2E-CONFIG-BLACK-M", parent_sku: "E2E-CONFIG", quantity: 1 }, // a variant sold out
    { sku: "E2E-BUNDLE", quantity: 1, selected_options: [partA.uid] }, // a selection sold out
    { sku: "E2E-BACKORDER", quantity: 3 }, // Magento sells it: no error
  ]);
  try {
    await fixtures.setStock("E2E-PAGE-48", 0);
    await fixtures.setStock("E2E-PAGE-49", 1);
    await fixtures.setStatus("E2E-PAGE-44", false);
    await fixtures.setStock("E2E-CONFIG-BLACK-M", 0);
    await fixtures.setStock("E2E-PART-A", 0);

    const { lines, errors } = await readCart(cartId);
    const bySku = new Map(
      lines.flatMap((line) =>
        line?.product ? [[line.configured_variant?.sku ?? line.product.sku, line] as const] : [],
      ),
    );
    for (const [sku, line] of bySku) {
      testInfo.annotations.push({
        type: "cart line",
        description: `${sku}: errors ${JSON.stringify(line.errors)}, is_available ${line.is_available}, not_available_message ${JSON.stringify(line.not_available_message)}`,
      });
    }
    testInfo.annotations.push({
      type: "cart errors",
      description: `${lines.filter((line) => line === null).length} null lines; ${JSON.stringify(errors.map((e) => e.message))}`,
    });

    for (const sku of ["E2E-PAGE-48", "E2E-PAGE-49", "E2E-CONFIG-BLACK-M", "E2E-BUNDLE"]) {
      expect(
        bySku.get(sku)?.errors?.length ?? 0,
        `${sku} carries Magento's errors`,
      ).toBeGreaterThan(0);
    }
    // A disabled product: Magento's own answer only (an error and a null line, or no line); what
    // the cart page then shows is outside #550 and not checked here. Its line is never one that
    // looks buyable with no error.
    expect(bySku.has("E2E-PAGE-44") && (bySku.get("E2E-PAGE-44")?.errors?.length ?? 0) === 0).toBe(
      false,
    );
    expect(bySku.get("E2E-BACKORDER")?.errors ?? []).toEqual([]);
  } finally {
    await fixtures.setStock("E2E-PAGE-48", 100);
    await fixtures.setStock("E2E-PAGE-49", 100);
    await fixtures.setStatus("E2E-PAGE-44", true);
    await fixtures.setStock("E2E-CONFIG-BLACK-M", 100);
    await fixtures.setStock("E2E-PART-A", 100);
  }
});
