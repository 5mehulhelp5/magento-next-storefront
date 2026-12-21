import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cartKey } from "@/lib/cart/cart-key";

import { readCartCookie, readSession, writeCartCookie, writeSession } from "@/lib/session/cookies";

// The cart's Server Actions against a stubbed Magento (fetch) and an in-memory cookie jar: the
// strict schemas (spec 05 check 9), the lazy cart, the cookie's renewal and the lifecycle rules of
// spec 05 section 4.3.

type Options = Record<string, unknown>;
const jar = vi.hoisted(() => new Map<string, { value: string; options?: Options }>());
const checkBotId = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const entry = jar.get(name);
      return entry ? { name, value: entry.value } : undefined;
    },
    set: (name: string, value: string, options?: Options) => jar.set(name, { value, options }),
  }),
  headers: async () =>
    new Headers({ host: "shop.test:3000", "user-agent": "UA", "x-forwarded-for": "203.0.113.9" }),
}));
vi.mock("botid/server", () => ({ checkBotId }));
const withLock = vi.hoisted(() =>
  vi.fn(async (_key: string, _ttl: number, fn: () => Promise<unknown>) => ({
    acquired: true,
    result: await fn(),
  })),
);
vi.mock("@/lib/platform/redis", () => ({ withLock }));

const sales = vi.hoisted(() => ({ paused: false }));
vi.mock("@/lib/platform/maintenance", () => ({ salesPaused: async () => sales.paused }));

const { addToCart, applyCoupon, changeLine, removeLine, repairCart, updateLine } =
  await import("@/lib/cart/action");

type Call = { operation: string; variables: Record<string, unknown>; headers: Headers };
const calls: Call[] = [];
let answers: Record<string, (variables: Record<string, unknown>) => unknown>;

/** Magento's answer to a token it no longer takes: HTTP 401 (checked against local 2.4.9). */
const refusedToken = () =>
  Response.json(
    {
      errors: [
        {
          message: "User token has been revoked",
          extensions: { category: "graphql-authentication" },
        },
      ],
    },
    { status: 401 },
  );

const NOW = Date.UTC(2026, 10, 25, 12);

function cart(quantity = 1, uid = "MQ==") {
  return {
    total_quantity: quantity,
    applied_coupons: null,
    itemsV2: {
      items:
        quantity === 0
          ? []
          : [
              {
                __typename: "SimpleCartItem",
                uid,
                quantity,
                errors: null,
                product: {
                  sku: "E2E-SIMPLE",
                  name: "E2E Simple",
                  url_key: "e2e-simple",
                  small_image: null,
                },
                prices: {
                  price_including_tax: { value: 25 },
                  row_total_including_tax: { value: 25 * quantity },
                },
                customizable_options: [],
              },
            ],
    },
    prices: {
      subtotal_including_tax: { value: 25 * quantity },
      discounts: null,
      grand_total: { value: 25 * quantity },
    },
  };
}

function graphqlError(category: string, message = "refused") {
  return { errors: [{ message, extensions: { category } }] };
}

beforeEach(() => {
  jar.clear();
  calls.length = 0;
  sales.paused = false;
  checkBotId.mockReset();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("VERCEL_TARGET_ENV", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("CI", undefined);
  vi.stubEnv("STOREFRONT_ORIGIN", "http://shop.test:3000");
  vi.stubEnv("STORE_CURRENCY", "USD");
  vi.stubEnv("SESSION_SEAL_SECRET", "s".repeat(40));
  vi.stubEnv("MAGENTO_GRAPHQL_URL", "http://api.shop.test:8180/graphql");
  vi.stubEnv("MAGENTO_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("MAGENTO_MEDIA_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("ORIGIN_SECRET", "a".repeat(64));
  vi.stubEnv("REDIS_URL", "redis://127.0.0.1:6380");
  answers = {
    CreateGuestCart: () => ({ data: { createGuestCart: { cart: { id: "new-cart" } } } }),
    AddToCart: () => ({ data: { addProductsToCart: { user_errors: [], cart: cart(1) } } }),
    UpdateCartLine: (v) => ({ data: { updateCartItems: { cart: cart(Number(v.quantity)) } } }),
    RemoveCartLine: () => ({ data: { removeItemFromCart: { cart: cart(0) } } }),
    Cart: () => ({ data: { cart: cart(1) } }),
    CartQuantity: () => ({ data: { cart: { total_quantity: 1, itemsV2: { total_count: 1 } } } }),
  };
  vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as {
      operationName: string;
      variables: Record<string, unknown>;
    };
    calls.push({
      operation: body.operationName,
      variables: body.variables,
      headers: new Headers(init.headers),
    });
    const answer = answers[body.operationName];
    if (!answer) throw new Error(`unexpected ${body.operationName}`);
    const result = answer(body.variables);
    return result instanceof Response ? result : Response.json(result);
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function guestCookie(cartId: string, writtenAt = NOW / 1000) {
  vi.setSystemTime(writtenAt * 1000);
  await writeCartCookie({ cartId, owner: "guest", store: "default" });
  vi.setSystemTime(NOW);
}

describe("the strict schemas (spec 05 check 9)", () => {
  it("refuses a cart ID in any action's payload, and calls nothing", async () => {
    await guestCookie("mine");
    const foreign = "someone-elses-cart";
    const results = await Promise.all([
      addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1, cartId: foreign }),
      updateLine({ line: "MQ==", quantity: 2, cartId: foreign }),
      removeLine({ line: "MQ==", cart_id: foreign }),
      applyCoupon({ code: "E2E10", cartId: foreign }),
    ]);
    for (const result of results) expect(result).toMatchObject({ ok: false, reason: "invalid" });
    expect(calls).toEqual([]);
  });

  it("refuses a quantity that is not a whole number from 1 to 999", async () => {
    for (const quantity of [0, -1, 1.5, 1000, "2"]) {
      await expect(updateLine({ line: "MQ==", quantity })).resolves.toMatchObject({
        reason: "invalid",
      });
    }
    expect(calls).toEqual([]);
  });
});

describe("while sales are paused (maintenance, or an open circuit; P7-7)", () => {
  it("refuses every change at once, sends nothing and keeps the cart", async () => {
    await guestCookie("mine");
    checkBotId.mockResolvedValue({ isBot: false });
    sales.paused = true;
    const results = await Promise.all([
      addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }),
      updateLine({ line: "MQ==", quantity: 2 }),
      removeLine({ line: "MQ==" }),
      applyCoupon({ code: "E2E10" }),
    ]);
    for (const result of results) {
      expect(result).toEqual({ ok: false, reason: "unavailable", cart: null, errors: [] });
    }
    expect(calls).toEqual([]);
    expect(await readCartCookie()).toMatchObject({ cartId: "mine" });
  });
});

describe("addToCart", () => {
  it("creates the cart on the first add, sets the cookie and forwards the browser context", async () => {
    const result = await addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 });
    expect(result).toMatchObject({ ok: true, cart: { quantity: 1 } });
    expect(calls.map((call) => call.operation)).toEqual(["CreateGuestCart", "AddToCart"]);
    const add = calls[1]!;
    expect(add.variables).toEqual({
      cartId: "new-cart",
      items: [{ sku: "E2E-SIMPLE", quantity: 1 }],
    });
    expect(add.headers.get("user-agent")).toBe("UA");
    expect(add.headers.get("x-forwarded-for")).toBe("203.0.113.9");
    await expect(readCartCookie()).resolves.toMatchObject({
      cartId: "new-cart",
      owner: "guest",
      store: "default",
    });
    expect(jar.get("sf_cart")?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
  });

  it("adds a configurable product as its parent with the chosen values' UIDs", async () => {
    await guestCookie("mine");
    await addToCart({
      kind: "configurable",
      sku: "W-DRS-01",
      selected: ["Y29uZg==", "c2l6ZQ=="],
      quantity: 2,
    });
    expect(calls[0]!.variables.items).toEqual([
      { sku: "W-DRS-01", quantity: 2, selected_options: ["Y29uZg==", "c2l6ZQ=="] },
    ]);
  });

  it("does not write the cookie again on every add, only once a day", async () => {
    await guestCookie("mine");
    jar.get("sf_cart")!.options = { marker: true };
    await addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 });
    expect(jar.get("sf_cart")?.options).toEqual({ marker: true });

    await guestCookie("mine", NOW / 1000 - 25 * 3600);
    jar.get("sf_cart")!.options = { marker: true };
    await addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 });
    expect(jar.get("sf_cart")?.options).toMatchObject({ maxAge: 30 * 24 * 3600 });
  });

  it("answers Magento's message and the unchanged cart when it refuses the quantity (spec 05 check 8)", async () => {
    await guestCookie("mine");
    answers.AddToCart = () => ({
      data: {
        addProductsToCart: {
          user_errors: [{ message: "Not enough items for sale" }],
          cart: cart(1),
        },
      },
    });
    await expect(
      addToCart({ kind: "simple", sku: "E2E-LOWSTOCK", quantity: 2 }),
    ).resolves.toMatchObject({
      ok: false,
      reason: "refused",
      cart: { quantity: 1 },
      errors: ["Not enough items for sale"],
    });
  });

  it("drops a cookie whose cart Magento no longer has and adds to a new cart, once", async () => {
    await guestCookie("gone");
    answers.AddToCart = (v) =>
      v.cartId === "gone"
        ? graphqlError("graphql-no-such-entity", 'Could not find a cart with ID "gone"')
        : { data: { addProductsToCart: { user_errors: [], cart: cart(1) } } };
    answers.Cart = () => graphqlError("graphql-no-such-entity");
    const result = await addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 });
    expect(result).toMatchObject({ ok: true });
    expect(calls.map((call) => call.operation)).toEqual([
      "AddToCart",
      "Cart",
      "CreateGuestCart",
      "AddToCart",
    ]);
    await expect(readCartCookie()).resolves.toMatchObject({ cartId: "new-cart" });
  });

  it("treats a customer's cart cookie without a session as no cart", async () => {
    await writeCartCookie({ cartId: "customers", owner: "customer", store: "default" });
    await addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 });
    expect(calls[0]!.operation).toBe("CreateGuestCart");
    expect(calls[1]!.variables.cartId).toBe("new-cart");
  });

  it("answers `unavailable` without throwing when Magento cannot be reached", async () => {
    await guestCookie("mine");
    vi.stubGlobal("fetch", async () => new Response("down", { status: 503 }));
    await expect(addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 })).resolves.toEqual({
      ok: false,
      reason: "unavailable",
      cart: null,
      errors: [],
    });
  });
});

describe("updateLine and removeLine", () => {
  it("change nothing and call Magento not at all without a cart", async () => {
    await expect(updateLine({ line: "MQ==", quantity: 2 })).resolves.toMatchObject({
      ok: true,
      cart: { quantity: 0 },
    });
    expect(calls).toEqual([]);
  });

  it("set the cookie's cart line's quantity", async () => {
    await guestCookie("mine");
    await expect(updateLine({ line: "MQ==", quantity: 3 })).resolves.toMatchObject({
      ok: true,
      cart: { quantity: 3 },
    });
    expect(calls[0]!.variables).toEqual({ cartId: "mine", uid: "MQ==", quantity: 3 });
  });
});

describe("applyCoupon", () => {
  it("answers Magento's message for a code it refuses, with the cart", async () => {
    await guestCookie("mine");
    answers.ApplyCoupon = () =>
      graphqlError(
        "graphql-no-such-entity",
        "The coupon code isn't valid. Verify the code and try again.",
      );
    await expect(applyCoupon({ code: "NOPE" })).resolves.toMatchObject({
      ok: false,
      reason: "refused",
      cart: { quantity: 1 },
      errors: ["The coupon code isn't valid. Verify the code and try again."],
    });
  });

  it("runs no bot check off Vercel", async () => {
    await guestCookie("mine");
    answers.ApplyCoupon = () => ({ data: { applyCouponToCart: { cart: cart(1) } } });
    await applyCoupon({ code: "E2E10" });
    expect(checkBotId).not.toHaveBeenCalled();
  });

  it("refuses a request BotID calls a bot, and one whose check cannot run, on Vercel", async () => {
    vi.stubEnv("VERCEL_TARGET_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("REVALIDATE_HMAC_SECRET", "r".repeat(64));
    vi.stubEnv("OPS_TOKEN", "o".repeat(64));
    vi.stubEnv("STOREFRONT_ORIGIN", "https://shop.example");
    checkBotId.mockResolvedValueOnce({ isBot: true });
    await expect(applyCoupon({ code: "E2E10" })).resolves.toMatchObject({ reason: "bot" });
    checkBotId.mockRejectedValueOnce(new Error("no OIDC token"));
    await expect(applyCoupon({ code: "E2E10" })).resolves.toMatchObject({ reason: "bot" });
    expect(calls).toEqual([]);
  });
});

describe("a session Magento no longer takes (spec 05 check 5)", () => {
  async function customer() {
    await writeSession({ token: "t.o.k", expiresAt: NOW / 1000 + 86_400, customerId: 42 });
    await writeCartCookie({ cartId: "customer-cart", owner: "customer", store: "default" });
  }

  it("a cart action ends the session with its cart and answers `expired`", async () => {
    await customer();
    answers.UpdateCartLine = refusedToken;
    await expect(updateLine({ line: "MQ==", quantity: 2 })).resolves.toEqual({
      ok: false,
      reason: "expired",
      cart: expect.objectContaining({ lines: [] }),
      errors: [],
    });
    await expect(readSession()).resolves.toBeNull();
    await expect(readCartCookie()).resolves.toBeNull();
    expect(jar.get("sf_session")?.options).toMatchObject({ maxAge: 0 });
  });

  it("so does an add, before it reaches the cart", async () => {
    await writeSession({ token: "t.o.k", expiresAt: NOW / 1000 + 86_400, customerId: 42 });
    answers.CustomerCartId = refusedToken;
    await expect(
      addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }),
    ).resolves.toMatchObject({ ok: false, reason: "expired" });
    await expect(readSession()).resolves.toBeNull();
  });

  it("repairCart ends it with its cart, as the badge's read found it refused", async () => {
    await customer();
    answers.CartQuantity = refusedToken;
    await repairCart();
    await expect(readSession()).resolves.toBeNull();
    await expect(readCartCookie()).resolves.toBeNull();
  });
});

describe("a guest cart left unmerged at sign-in (D-128)", () => {
  async function signedInWithGuestCart() {
    await writeSession({ token: "t.o.k", expiresAt: NOW / 1000 + 86_400, customerId: 42 });
    await writeCartCookie({ cartId: "guest-cart", owner: "guest", store: "default" });
    answers.CustomerCartId = () => ({ data: { customerCart: { id: "customer-cart" } } });
    answers.MergeCarts = () => ({ data: { mergeCarts: { id: "customer-cart" } } });
  }

  it("is merged by repairCart, and the cookie then names the customer's cart", async () => {
    await signedInWithGuestCart();
    await repairCart();
    const merge = calls.find((call) => call.operation === "MergeCarts");
    expect(merge?.variables).toEqual({ source: "guest-cart", destination: "customer-cart" });
    await expect(readCartCookie()).resolves.toMatchObject({
      cartId: "customer-cart",
      owner: "customer",
    });
    await expect(readSession()).resolves.not.toBeNull();
  });

  it("is merged by the next cart action, which then changes the customer's cart", async () => {
    await signedInWithGuestCart();
    await expect(
      addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }),
    ).resolves.toMatchObject({ ok: true });
    const operations = calls.map((call) => call.operation);
    expect(operations.indexOf("MergeCarts")).toBeLessThan(operations.indexOf("AddToCart"));
    expect(calls.find((call) => call.operation === "AddToCart")?.variables.cartId).toBe(
      "customer-cart",
    );
    await expect(readCartCookie()).resolves.toMatchObject({ cartId: "customer-cart" });
  });

  it("ends the session when Magento refuses its token meanwhile", async () => {
    await signedInWithGuestCart();
    answers.CustomerCartId = refusedToken;
    await repairCart();
    await expect(readSession()).resolves.toBeNull();
    await expect(readCartCookie()).resolves.toBeNull();
  });
});

describe("repairCart", () => {
  it("clears a cookie whose cart Magento no longer has", async () => {
    await guestCookie("gone");
    answers.CartQuantity = () => graphqlError("graphql-no-such-entity");
    await repairCart();
    expect(jar.get("sf_cart")?.options).toMatchObject({ maxAge: 0 });
  });

  it("keeps a cookie whose cart is still there", async () => {
    await guestCookie("mine");
    await repairCart();
    expect(jar.get("sf_cart")?.value).not.toBe("");
  });
});

describe("the second try of an add (#336's review)", () => {
  it("writes the new cart's cookie first and answers Magento's refusal of the second try", async () => {
    await guestCookie("gone");
    answers.AddToCart = (v) =>
      v.cartId === "gone"
        ? graphqlError("graphql-no-such-entity", 'Could not find a cart with ID "gone"')
        : graphqlError("graphql-input", "The product that was requested doesn't exist.");
    answers.Cart = () => graphqlError("graphql-no-such-entity");
    await expect(addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 })).resolves.toEqual({
      ok: false,
      reason: "refused",
      cart: { quantity: 0, lines: [], coupons: [], subtotal: null, discounts: [], total: null },
      errors: ["The product that was requested doesn't exist."],
      // The new cart's (#562): the browser's memory of the cart's lines starts again for it.
      cartKey: cartKey("new-cart"),
      at: expect.any(Number),
    });
    await expect(readCartCookie()).resolves.toMatchObject({ cartId: "new-cart", store: "default" });
  });

  it("reads a cookie written before P5-1, which named the store view `website`", async () => {
    const { seal } = await import("@/lib/session/seal");
    const value = await seal(
      "sf_cart",
      { cartId: "old", owner: "guest", website: "default" },
      { secret: "s".repeat(40), expiresAt: NOW / 1000 + 3600 },
    );
    jar.set("sf_cart", { value });
    await expect(readCartCookie()).resolves.toEqual({
      cartId: "old",
      owner: "guest",
      store: "default",
      writtenAt: 0,
    });
  });
});

/** A configurable line of the dress, Olive and S, by Magento's value UIDs. */
function dressLine(uid: string, quantity: number, colour = "olive", size = "s") {
  return {
    __typename: "ConfigurableCartItem",
    uid,
    quantity,
    errors: null,
    product: {
      sku: "LINEN-WRAP-DRESS",
      name: "Linen Wrap Dress",
      url_key: "linen-wrap-dress",
      small_image: null,
    },
    prices: {
      price_including_tax: { value: 129 },
      row_total_including_tax: { value: 129 * quantity },
    },
    configurable_options: [
      {
        configurable_product_option_value_uid: colour,
        option_label: "Colour",
        value_label: colour,
      },
      { configurable_product_option_value_uid: size, option_label: "Size", value_label: size },
    ],
    configured_variant: { sku: `DRESS-${colour}-${size}`, small_image: null },
    customizable_options: [],
  };
}

function cartOf(...items: ReturnType<typeof dressLine>[]) {
  const quantity = items.reduce((sum, item) => sum + item.quantity, 0);
  return {
    total_quantity: quantity,
    applied_coupons: null,
    itemsV2: { items },
    prices: {
      subtotal_including_tax: { value: 129 * quantity },
      discounts: null,
      grand_total: { value: 129 * quantity },
    },
  };
}

const SAND_M = { kind: "configurable", sku: "LINEN-WRAP-DRESS", selected: ["sand", "m"] };

describe("changeLine (#547)", () => {
  beforeEach(async () => {
    await guestCookie("mine");
    answers.Cart = () => ({ data: { cart: cartOf(dressLine("old", 2)) } });
    answers.AddToCart = () => ({
      data: {
        addProductsToCart: {
          user_errors: [],
          cart: cartOf(dressLine("new", 2, "sand", "m"), dressLine("old", 2)),
        },
      },
    });
    answers.RemoveCartLine = () => ({
      data: { removeItemFromCart: { cart: cartOf(dressLine("new", 2, "sand", "m")) } },
    });
  });

  it("takes only a strict input", async () => {
    await expect(changeLine({ line: "old", choice: { ...SAND_M, quantity: 2 } })).resolves.toEqual(
      expect.objectContaining({ ok: false, reason: "invalid" }),
    );
    await expect(
      changeLine({ line: "old", choice: { kind: "grouped", sku: "G", children: [] } }),
    ).resolves.toMatchObject({ ok: false, reason: "invalid" });
    expect(calls).toEqual([]);
  });

  it("adds the new choice with the line's quantity, then removes the old line", async () => {
    const result = await changeLine({ line: "old", choice: SAND_M });
    expect(result).toMatchObject({ ok: true });
    expect(result.cart?.lines.map((line) => line.uid)).toEqual(["new"]);
    expect(calls.map((call) => call.operation)).toEqual(["Cart", "AddToCart", "RemoveCartLine"]);
    expect(calls[1]!.variables).toMatchObject({
      cartId: "mine",
      items: [{ sku: "LINEN-WRAP-DRESS", quantity: 2, selected_options: ["sand", "m"] }],
    });
    expect(calls[2]!.variables).toEqual({ cartId: "mine", uid: "old" });
  });

  it("keeps the line as it was when Magento refuses the add", async () => {
    answers.AddToCart = () => ({
      data: {
        addProductsToCart: {
          user_errors: [
            { code: "INSUFFICIENT_STOCK", message: "The requested qty is not available" },
          ],
          cart: cartOf(dressLine("old", 2)),
        },
      },
    });
    const result = await changeLine({ line: "old", choice: SAND_M });
    expect(result).toMatchObject({
      ok: false,
      reason: "refused",
      errors: ["The requested qty is not available"],
    });
    expect(result.cart?.lines.map((line) => line.uid)).toEqual(["old"]);
    expect(calls.map((call) => call.operation)).toEqual(["Cart", "AddToCart"]);
  });

  it("tries the remove once more, and says so when the cart keeps both lines", async () => {
    answers.RemoveCartLine = () => graphqlError("graphql-input", "Could not remove");
    const result = await changeLine({ line: "old", choice: SAND_M });
    expect(result).toMatchObject({ ok: false, reason: "kept" });
    expect(result.cart?.lines.map((line) => line.uid)).toEqual(["new", "old"]);
    expect(calls.map((call) => call.operation)).toEqual([
      "Cart",
      "AddToCart",
      "RemoveCartLine",
      "RemoveCartLine",
    ]);
  });

  it("succeeds when the second try of the remove does", async () => {
    let tries = 0;
    answers.RemoveCartLine = () =>
      ++tries === 1
        ? graphqlError("graphql-input", "Could not remove")
        : { data: { removeItemFromCart: { cart: cartOf(dressLine("new", 2, "sand", "m")) } } };
    await expect(changeLine({ line: "old", choice: SAND_M })).resolves.toMatchObject({ ok: true });
    expect(tries).toBe(2);
  });

  it("puts the quantity back when Magento finds the choice equal to the line's own", async () => {
    answers.AddToCart = () => ({
      data: { addProductsToCart: { user_errors: [], cart: cartOf(dressLine("old", 4)) } },
    });
    answers.UpdateCartLine = (v) => ({
      data: { updateCartItems: { cart: cartOf(dressLine("old", Number(v.quantity))) } },
    });
    const result = await changeLine({
      line: "old",
      choice: { kind: "configurable", sku: "LINEN-WRAP-DRESS", selected: ["olive", "s"] },
    });
    expect(result).toMatchObject({ ok: true, cart: { quantity: 2 } });
    expect(calls.map((call) => call.operation)).toEqual(["Cart", "AddToCart", "UpdateCartLine"]);
    expect(calls[2]!.variables).toEqual({ cartId: "mine", uid: "old", quantity: 2 });
  });

  it("says so when the raised quantity cannot be put back after two tries", async () => {
    answers.AddToCart = () => ({
      data: { addProductsToCart: { user_errors: [], cart: cartOf(dressLine("old", 4)) } },
    });
    answers.UpdateCartLine = () => graphqlError("graphql-input", "Could not update");
    let reads = 0;
    answers.Cart = () => ({ data: { cart: cartOf(dressLine("old", ++reads === 1 ? 2 : 4)) } });
    const result = await changeLine({
      line: "old",
      choice: { kind: "configurable", sku: "LINEN-WRAP-DRESS", selected: ["olive", "s"] },
    });
    expect(result).toMatchObject({ ok: false, reason: "raised", cart: { quantity: 4 } });
    expect(calls.map((call) => call.operation)).toEqual([
      "Cart",
      "AddToCart",
      "UpdateCartLine",
      "UpdateCartLine",
      "Cart",
    ]);
  });

  it("changes a line only into a choice of its own product and type", async () => {
    const result = await changeLine({ line: "old", choice: { ...SAND_M, sku: "OTHER" } });
    expect(result).toMatchObject({ ok: false, reason: "stale" });
    expect(result.cart?.lines.map((line) => line.uid)).toEqual(["old"]);
    expect(calls.map((call) => call.operation)).toEqual(["Cart"]);
  });

  it("answers the cart as it is when the line is gone", async () => {
    answers.Cart = () => ({ data: { cart: cartOf(dressLine("other", 1)) } });
    await expect(changeLine({ line: "old", choice: SAND_M })).resolves.toMatchObject({ ok: true });
    expect(calls.map((call) => call.operation)).toEqual(["Cart"]);
  });

  it("changes a simple line's custom options in place with updateCartItems", async () => {
    const simple = cart(2, "old");
    answers.Cart = () => ({ data: { cart: simple } });
    answers.UpdateCartLineOptions = () => ({ data: { updateCartItems: { cart: cart(2, "new") } } });
    const monogram = btoa("custom-option/7");
    const colour = btoa("custom-option/8/21");
    const result = await changeLine({
      line: "old",
      choice: {
        kind: "simple",
        sku: "E2E-SIMPLE",
        custom: { selected: [colour], entered: [{ uid: monogram, value: "AB" }] },
      },
    });
    expect(result).toMatchObject({ ok: true });
    expect(calls.map((call) => call.operation)).toEqual(["Cart", "UpdateCartLineOptions"]);
    expect(calls[1]!.variables).toEqual({
      cartId: "mine",
      uid: "old",
      quantity: 2,
      options: [
        { id: 8, value_string: "21" },
        { id: 7, value_string: "AB" },
      ],
    });
  });

  it("adds and removes a simple line whose custom options are all cleared", async () => {
    answers.Cart = () => ({ data: { cart: cart(1, "old") } });
    answers.AddToCart = () => ({
      data: { addProductsToCart: { user_errors: [], cart: cart(1, "new") } },
    });
    await changeLine({
      line: "old",
      choice: { kind: "simple", sku: "E2E-SIMPLE", custom: { selected: [], entered: [] } },
    });
    expect(calls.map((call) => call.operation)).toEqual(["Cart", "AddToCart"]);
  });

  it("adds and removes a simple line whose new options hold a date", async () => {
    answers.Cart = () => ({ data: { cart: cart(1, "old") } });
    answers.AddToCart = () => ({
      data: { addProductsToCart: { user_errors: [], cart: cart(1, "new") } },
    });
    const date = btoa("custom-option/9");
    await changeLine({
      line: "old",
      choice: {
        kind: "simple",
        sku: "E2E-SIMPLE",
        custom: { selected: [], entered: [{ uid: date, value: "2027-01-31 00:00:00" }] },
      },
    });
    expect(calls.map((call) => call.operation)).toEqual(["Cart", "AddToCart"]);
  });
});
