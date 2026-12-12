import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { storeFromCode } from "@/lib/store/request";
import { readCartCookie, readSession, writeCartCookie, writeSession } from "@/lib/session/cookies";

// The wishlist's Server Actions (P5-7, spec 05 section 5, D-165) against a stubbed Magento (fetch)
// and an in-memory cookie jar: the strict schemas, no wishlist or customer ID from the browser, the
// guest's answer, an ended session, Magento's refusals, and the merge that adds only what is new.

type Options = Record<string, unknown>;
const jar = vi.hoisted(() => new Map<string, { value: string; options?: Options }>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const entry = jar.get(name);
      return entry?.value ? { name, value: entry.value } : undefined;
    },
    set: (name: string, value: string, options?: Options) => jar.set(name, { value, options }),
  }),
  headers: async () => new Headers({ host: "shop.test:3000", "user-agent": "UA" }),
}));

const { addToWishlist, loadWishlistState, mergeGuestWishlist, removeFromWishlist } =
  await import("@/lib/wishlist/action");
const { readWishlist } = await import("@/lib/wishlist/read");

const NOW = Date.UTC(2026, 11, 12, 12);
const EXP = NOW / 1000 + 30 * 86_400;

type Call = { operation: string; variables: Record<string, unknown>; headers: Headers };
const calls: Call[] = [];
type Answer = (variables: Record<string, unknown>) => Response | object;
let answers: Record<string, Answer>;

function product(sku: string, extra: Record<string, unknown> = {}) {
  return {
    __typename: "SimpleProduct",
    uid: `uid-${sku}`,
    sku,
    name: `Name ${sku}`,
    url_key: sku.toLowerCase(),
    listing_attributes: [],
    small_image: null,
    price_range: {
      minimum_price: { regular_price: { value: 10 }, final_price: { value: 10 } },
      maximum_price: { final_price: { value: 10 } },
    },
    stock_status: "IN_STOCK",
    only_x_left_in_stock: null,
    options: [],
    ...extra,
  };
}

const wishlist = (...skus: string[]) => ({
  items_v2: { items: skus.map((sku, index) => ({ id: String(index + 7), product: product(sku) })) },
});

const unauthenticated = () =>
  Response.json(
    { errors: [{ message: "no", extensions: { category: "graphql-authentication" } }] },
    { status: 401 },
  );

async function signedIn() {
  await writeSession({ token: "customer-token", expiresAt: EXP, customerId: 42 });
}

beforeEach(() => {
  jar.clear();
  calls.length = 0;
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("STOREFRONT_ORIGIN", "http://shop.test:3000");
  vi.stubEnv("STORE_CURRENCY", "USD");
  vi.stubEnv("SESSION_SEAL_SECRET", "s".repeat(40));
  vi.stubEnv("MAGENTO_GRAPHQL_URL", "http://api.shop.test:8180/graphql");
  vi.stubEnv("MAGENTO_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("MAGENTO_MEDIA_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("ORIGIN_SECRET", "a".repeat(64));
  vi.stubEnv("REDIS_URL", "redis://127.0.0.1:6380");
  answers = {
    CustomerWishlist: () => ({ data: { customer: { wishlists: [wishlist("A")] } } }),
    CustomerWishlistEntries: () => ({ data: { customer: { wishlists: [wishlist("A")] } } }),
    AddProductsToWishlist: (variables) => ({
      data: {
        addProductsToWishlist: {
          wishlist: wishlist(
            "A",
            ...(variables.items as { sku: string }[])
              .map((item) => item.sku)
              .filter((s) => s !== "A"),
          ),
          user_errors: [],
        },
      },
    }),
    RemoveProductsFromWishlist: () => ({
      data: { removeProductsFromWishlist: { wishlist: wishlist(), user_errors: [] } },
    }),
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
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the strict schemas", () => {
  it.each([
    [addToWishlist, { sku: "A", wishlistId: "9" }],
    [addToWishlist, { sku: "A", customerId: 3 }],
    [addToWishlist, { sku: "" }],
    [addToWishlist, "A"],
    [removeFromWishlist, { id: "7", wishlistId: "9" }],
    [removeFromWishlist, { id: "0" }],
    [removeFromWishlist, { id: "7; DROP" }],
    [mergeGuestWishlist, { skus: [] }],
    [mergeGuestWishlist, { skus: Array.from({ length: 51 }, (_, i) => `S${i}`) }],
    [mergeGuestWishlist, { skus: ["A"], wishlistId: "9" }],
  ])("refuses %#", async (action, input) => {
    await signedIn();
    expect(await action(input)).toEqual({ ok: false, reason: "invalid" });
    expect(calls).toEqual([]);
  });
});

describe("a guest", () => {
  it("changes nothing in Magento: the browser keeps the wishlist", async () => {
    expect(await loadWishlistState()).toEqual({ signedIn: false });
    expect(await addToWishlist({ sku: "A" })).toEqual({ ok: false, reason: "signed-out" });
    expect(await removeFromWishlist({ id: "7" })).toEqual({ ok: false, reason: "signed-out" });
    expect(await mergeGuestWishlist({ skus: ["A"] })).toEqual({ ok: false, reason: "signed-out" });
    expect(calls).toEqual([]);
  });
});

describe("a customer", () => {
  it("reads the wishlist's SKUs with the session's token", async () => {
    await signedIn();
    expect(await loadWishlistState()).toEqual({ signedIn: true, items: [{ id: "7", sku: "A" }] });
    expect(calls[0]?.operation).toBe("CustomerWishlistEntries");
    expect(calls[0]?.headers.get("authorization")).toBe("Bearer customer-token");
  });

  it("adds the product as it is to the token's own wishlist", async () => {
    await signedIn();
    expect(await addToWishlist({ sku: " B " })).toEqual({
      ok: true,
      items: [
        { id: "7", sku: "A" },
        { id: "8", sku: "B" },
      ],
    });
    expect(calls[0]?.variables).toEqual({
      wishlistId: "0",
      items: [{ sku: "B", quantity: 1 }],
      pageSize: 100,
    });
  });

  it("removes an item by its ID from the token's own wishlist", async () => {
    await signedIn();
    expect(await removeFromWishlist({ id: "7" })).toEqual({ ok: true, items: [] });
    expect(calls[0]?.variables).toEqual({ wishlistId: "0", ids: ["7"], pageSize: 100 });
  });

  it("shows Magento's refusal of an item", async () => {
    await signedIn();
    answers.RemoveProductsFromWishlist = () => ({
      data: {
        removeProductsFromWishlist: {
          wishlist: wishlist("A"),
          user_errors: [{ code: "UNDEFINED", message: "Not in the wishlist" }],
        },
      },
    });
    expect(await removeFromWishlist({ id: "99" })).toEqual({
      ok: false,
      reason: "refused",
      message: "Not in the wishlist",
    });
  });

  it("merges only the guest's products not already kept, and passes over one Magento refuses", async () => {
    await signedIn();
    answers.AddProductsToWishlist = () => ({
      data: {
        addProductsToWishlist: {
          wishlist: wishlist("A", "B"),
          user_errors: [{ code: "PRODUCT_NOT_FOUND", message: "No such product C" }],
        },
      },
    });
    expect(await mergeGuestWishlist({ skus: ["A", "B", "C", "B"] })).toEqual({
      ok: true,
      items: [
        { id: "7", sku: "A" },
        { id: "8", sku: "B" },
      ],
    });
    expect(calls.map((call) => call.operation)).toEqual([
      "CustomerWishlistEntries",
      "AddProductsToWishlist",
    ]);
    expect(calls[1]?.variables.items).toEqual([
      { sku: "B", quantity: 1 },
      { sku: "C", quantity: 1 },
    ]);
  });

  it("sends no add when every guest product is kept already", async () => {
    await signedIn();
    expect(await mergeGuestWishlist({ skus: ["A"] })).toEqual({
      ok: true,
      items: [{ id: "7", sku: "A" }],
    });
    expect(calls.map((call) => call.operation)).toEqual(["CustomerWishlistEntries"]);
  });

  it("ends the session and its cart when Magento refuses the token", async () => {
    await signedIn();
    await writeCartCookie({ cartId: "cart", owner: "customer", store: "default" });
    answers.AddProductsToWishlist = unauthenticated;
    expect(await addToWishlist({ sku: "A" })).toEqual({ ok: false, reason: "expired" });
    expect(await readSession()).toBeNull();
    expect(await readCartCookie()).toBeNull();
  });

  it("answers unavailable when Magento cannot answer, and the heart's state says not known", async () => {
    await signedIn();
    answers.CustomerWishlistEntries = () => new Response("down", { status: 503 });
    answers.AddProductsToWishlist = () => new Response("down", { status: 503 });
    expect(await addToWishlist({ sku: "A" })).toEqual({ ok: false, reason: "unavailable" });
    expect(await loadWishlistState()).toEqual({ signedIn: true, items: null });
  });
});

describe("the wishlist page's read", () => {
  it("offers Add to cart, Choose options or View by what Magento says of each product", async () => {
    await signedIn();
    answers.CustomerWishlist = () => ({
      data: {
        customer: {
          wishlists: [
            {
              items_v2: {
                items: [
                  { id: "1", product: product("SIMPLE", { only_x_left_in_stock: 3 }) },
                  { id: "2", product: product("VIRTUAL", { __typename: "VirtualProduct" }) },
                  {
                    id: "3",
                    product: product("CONFIG", {
                      __typename: "ConfigurableProduct",
                      configurable_options: [],
                    }),
                  },
                  { id: "4", product: product("ENGRAVED", { options: [{ required: true }] }) },
                  { id: "5", product: product("GONE", { stock_status: "OUT_OF_STOCK" }) },
                  { id: "6", product: null },
                ],
              },
            },
          ],
        },
      },
    });
    const read = await readWishlist(storeFromCode("default"));
    expect(read.signedOut).toBe(false);
    if (read.signedOut) return;
    expect(
      read.value.items.map((item) => [
        item.product.sku,
        item.action,
        item.stock.onlyLeft,
        item.customOptions,
      ]),
    ).toEqual([
      ["SIMPLE", "add", 3, false],
      ["VIRTUAL", "add", null, false],
      ["CONFIG", "options", null, false],
      ["ENGRAVED", "options", null, true],
      ["GONE", "view", null, false],
    ]);
  });

  it("is empty when the customer has no wishlist yet, and signed out without a session", async () => {
    expect(await readWishlist(storeFromCode("default"))).toEqual({ signedOut: true });
    await signedIn();
    answers.CustomerWishlist = () => ({ data: { customer: { wishlists: [] } } });
    expect(await readWishlist(storeFromCode("default"))).toEqual({
      signedOut: false,
      value: { items: [] },
    });
  });
});
