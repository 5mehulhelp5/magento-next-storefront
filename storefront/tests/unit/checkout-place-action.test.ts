import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  readCartCookie,
  readGuestOrder,
  writeCartCookie,
  writeSession,
} from "@/lib/session/cookies";

// The placement's Server Actions (P6-7; spec 06 section 5.2, rule 16 of spec 00), called directly,
// as a browser that skips the page's own checks would: a stubbed Magento (fetch), an in-memory
// cookie jar and an in-memory placement store in Redis's place. The strict schema, the bot check,
// the cookie's cart only, the method checked against Magento's for this quote, the agreements, one
// `placeOrder`, and the order found by `orderByCartId` after a lost answer.

type Options = Record<string, unknown>;
const jar = vi.hoisted(() => new Map<string, { value: string; options?: Options }>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const entry = jar.get(name);
      return entry ? { name, value: entry.value } : undefined;
    },
    set: (name: string, value: string, options?: Options) => jar.set(name, { value, options }),
    delete: (name: string) => jar.delete(name),
  }),
  headers: async () =>
    new Headers({ host: "shop.test:3000", "user-agent": "UA", "x-forwarded-for": "203.0.113.9" }),
}));
const bot = vi.hoisted(() => ({ human: true }));
vi.mock("@/lib/platform/bot-check", () => ({ isHuman: async () => bot.human }));
const settings = vi.hoisted(() => ({ agreements: [{ id: 1, checkboxText: "I agree." }] }));
vi.mock("@/lib/settings/server", () => ({
  getPaymentSettings: async () => ({ ...settings, checkPayableTo: null, checkSendTo: null }),
}));
const sales = vi.hoisted(() => ({ paused: false }));
vi.mock("@/lib/platform/maintenance", () => ({ salesPaused: async () => sales.paused }));
const redis = vi.hoisted(() => ({ entries: new Map<string, string>(), down: false }));
vi.mock("@/lib/checkout/placement-store", async () => {
  const { PlacementStoreUnavailable } = await import("@/lib/checkout/placement");
  const guard = () => {
    if (redis.down) throw new PlacementStoreUnavailable("down");
  };
  return {
    redisPlacementStore: {
      read: async (key: string) => (guard(), redis.entries.get(key) ?? null),
      write: async (key: string, value: string) => {
        guard();
        redis.entries.set(key, value);
      },
      withLock: async <T>(key: string, _ttl: number, fn: () => Promise<T>) => {
        guard();
        if (redis.entries.has(key)) return { acquired: false };
        redis.entries.set(key, "held");
        try {
          return { acquired: true, result: await fn() };
        } finally {
          redis.entries.delete(key);
        }
      },
    },
  };
});

const { checkoutPlacementStatus, placeCheckoutOrder } = await import("@/lib/checkout/action");
const { sealCheckoutTab } = await import("@/lib/checkout/tab");

type Call = { operation: string; variables: Record<string, unknown> };
const calls: Call[] = [];
let answers: Record<string, (variables: Record<string, unknown>) => unknown>;

const NOW = Date.UTC(2026, 11, 20, 12);

const ADDRESS = {
  firstname: "Anna",
  lastname: "Berg",
  company: null,
  street: ["24 Harbour Street"],
  city: "Portland",
  region: { code: "OR", label: "Oregon", region_id: 49 },
  postcode: "97204",
  country: { code: "US", label: "United States" },
  telephone: "+1 503 555 0142",
  vat_id: null,
  customer_address_uid: null,
};
const FREE = {
  carrier_code: "freeshipping",
  method_code: "freeshipping",
  carrier_title: "Free shipping",
  method_title: "Orders over $100",
  available: true,
  amount: { value: 0, currency: "USD" },
};

/** The quote with steps 1 and 2 done and Magento's two offline methods. */
const QUOTE = {
  total_quantity: 1,
  applied_coupons: null,
  email: "anna@example.com",
  is_virtual: false,
  shipping_addresses: [
    { ...ADDRESS, available_shipping_methods: [FREE], selected_shipping_method: FREE },
  ],
  billing_address: ADDRESS,
  available_payment_methods: [
    { code: "banktransfer", title: "Bank transfer" },
    { code: "cashondelivery", title: "Cash on delivery" },
  ],
  selected_payment_method: { code: "" },
  itemsV2: {
    items: [
      {
        __typename: "SimpleCartItem",
        uid: "MQ==",
        quantity: 1,
        errors: null,
        product: {
          sku: "E2E-SIMPLE",
          name: "E2E Simple",
          url_key: "e2e-simple",
          small_image: null,
        },
        prices: { price_including_tax: { value: 125 }, row_total_including_tax: { value: 125 } },
        customizable_options: [],
      },
    ],
  },
  prices: {
    subtotal_including_tax: { value: 125 },
    discounts: null,
    grand_total: { value: 125 },
  },
};

const PLACED = {
  data: { placeOrder: { errors: [], orderV2: { number: "000000101", token: "tok" } } },
};

beforeEach(() => {
  jar.clear();
  calls.length = 0;
  redis.entries.clear();
  redis.down = false;
  tab = "";
  sales.paused = false;
  bot.human = true;
  settings.agreements = [{ id: 1, checkboxText: "I agree." }];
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
    CheckoutCart: () => ({ data: { cart: QUOTE } }),
    SetCheckoutPaymentMethod: (v) => ({
      data: {
        setPaymentMethodOnCart: {
          cart: { selected_payment_method: { code: (v.method as { code: string }).code } },
        },
      },
    }),
    PlaceCheckoutOrder: () => PLACED,
    OrderByCartId: () => ({ data: { orderByCartId: { status: "NOT_PLACED", order: null } } }),
  };
  vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as {
      operationName: string;
      variables: Record<string, unknown>;
    };
    calls.push({ operation: body.operationName, variables: body.variables });
    const answer = answers[body.operationName];
    if (!answer) throw new Error(`unexpected ${body.operationName}`);
    return Response.json(answer(body.variables));
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** The open page's sealed cart, as `readCheckout` gives it to the page. */
let tab = "";
const place = (input: object) => placeCheckoutOrder({ tab, ...input });
const status = () => checkoutPlacementStatus({ tab });

const guest = async () => {
  await writeCartCookie({ cartId: "mine", owner: "guest", store: "default" });
  tab = await sealCheckoutTab({ cartId: "mine", store: "default", customerId: null });
};
const customer = async () => {
  await writeSession({ token: "t.o.k", expiresAt: NOW / 1000 + 86_400, customerId: 42 });
  await writeCartCookie({ cartId: "theirs", owner: "customer", store: "default" });
  tab = await sealCheckoutTab({ cartId: "theirs", store: "default", customerId: 42 });
};
const sent = (operation: string) => calls.filter((call) => call.operation === operation);
const BANK = { payment: { code: "banktransfer" }, agreements: [1] };

/** The state the cart's placement is recorded in, if any. */
const recorded = () => {
  const value = redis.entries.get("checkout:placement:default:mine");
  return value === undefined ? null : (JSON.parse(value) as { state: string }).state;
};

describe("while sales are paused (maintenance, or an open circuit; P7-7)", () => {
  const lostAnswer = async () => {
    await guest();
    answers.PlaceCheckoutOrder = () => {
      throw new Error("the connection broke");
    };
    await expect(place(BANK)).resolves.toEqual({
      ok: false,
      reason: "pending",
      state: "unknown",
    });
    calls.length = 0;
  };

  it("sends no new order and records nothing", async () => {
    await guest();
    sales.paused = true;
    await expect(place(BANK)).resolves.toEqual({ ok: false, reason: "unavailable" });
    expect(calls).toEqual([]);
    expect(recorded()).toBeNull();
  });

  it("never answers an unknown placement as one that was not placed", async () => {
    await lostAnswer();
    sales.paused = true;
    await expect(place(BANK)).resolves.toEqual({
      ok: false,
      reason: "pending",
      state: "unknown",
    });
    expect(calls).toEqual([]);
    expect(recorded()).toBe("unknown");
  });

  it("still asks Magento whether the order exists, and finds it", async () => {
    await lostAnswer();
    sales.paused = true;
    await expect(status()).resolves.toMatchObject({ reason: "pending" });
    expect(sent("OrderByCartId")).toHaveLength(1);
    answers.OrderByCartId = () => ({
      data: { orderByCartId: { status: "PLACED", order: { number: "000000101", token: "tok" } } },
    });
    await expect(status()).resolves.toMatchObject({
      ok: true,
      next: "/checkout/confirmation/000000101",
    });
  });

  it("finishes an order whose placement began before the pause", async () => {
    await guest();
    answers.SetCheckoutPaymentMethod = (v) => {
      sales.paused = true;
      return {
        data: {
          setPaymentMethodOnCart: {
            cart: { selected_payment_method: { code: (v.method as { code: string }).code } },
          },
        },
      };
    };
    await expect(place(BANK)).resolves.toMatchObject({ ok: true });
  });

  // D-207: a tab whose cart is no longer the visitor's only reads how its order ended.
  it("still leads a second tab to the order, recorded or found in Magento, and sends none", async () => {
    await guest();
    await place(BANK);
    calls.length = 0;
    sales.paused = true;
    const confirmation = { ok: true, next: "/checkout/confirmation/000000101" };
    await expect(place(BANK)).resolves.toEqual(confirmation);
    await expect(status()).resolves.toEqual(confirmation);
    expect(calls).toEqual([]);

    sales.paused = false;
    redis.entries.clear();
    await lostAnswer();
    await writeCartCookie({ cartId: "next", owner: "guest", store: "default" });
    sales.paused = true;
    await expect(place(BANK)).resolves.toMatchObject({ reason: "pending", state: "unknown" });
    answers.OrderByCartId = () => ({
      data: { orderByCartId: { status: "PLACED", order: { number: "000000101", token: "tok" } } },
    });
    await expect(status()).resolves.toEqual(confirmation);
    expect(calls.map((call) => call.operation)).toEqual(["OrderByCartId", "OrderByCartId"]);
  });
});

describe("placeCheckoutOrder", () => {
  it("places a guest's order once: the method, placeOrder, the cart cookie gone, the guest order kept", async () => {
    await guest();
    await expect(place(BANK)).resolves.toEqual({
      ok: true,
      next: "/checkout/confirmation/000000101",
    });
    expect(calls.map((call) => [call.operation, call.variables])).toEqual([
      ["CheckoutCart", { cartId: "mine" }],
      ["SetCheckoutPaymentMethod", { cartId: "mine", method: { code: "banktransfer" } }],
      ["PlaceCheckoutOrder", { cartId: "mine" }],
    ]);
    expect(await readCartCookie()).toBeNull();
    expect(await readGuestOrder()).toEqual({ number: "000000101", token: "tok" });
    // Pressed again (a second tab): the order is known, nothing is sent.
    calls.length = 0;
    await guest();
    await expect(place(BANK)).resolves.toMatchObject({ ok: true });
    expect(calls).toEqual([]);
  });

  it("places a signed-in customer's order with the token and keeps no guest order", async () => {
    await customer();
    await expect(
      place({ payment: { code: "cashondelivery" }, agreements: [1] }),
    ).resolves.toMatchObject({ ok: true });
    expect(sent("PlaceCheckoutOrder")).toHaveLength(1);
    expect(await readGuestOrder()).toBeNull();
  });

  it("refuses input outside the strict schema before anything else", async () => {
    await guest();
    for (const input of [
      { payment: { code: "card" }, agreements: [] },
      { payment: { code: "banktransfer", extra: 1 }, agreements: [] },
      { payment: { code: "banktransfer" }, agreements: ["1"] },
      { payment: { code: "banktransfer" }, agreements: [], cartId: "someone-else" },
      null,
    ]) {
      await expect(placeCheckoutOrder(input && { tab, ...input })).resolves.toMatchObject({
        ok: false,
        reason: "invalid",
      });
    }
    expect(calls).toEqual([]);
  });

  it("refuses a request the bot check calls a bot, with nothing sent", async () => {
    await guest();
    bot.human = false;
    await expect(place(BANK)).resolves.toEqual({ ok: false, reason: "bot" });
    expect(calls).toEqual([]);
  });

  it("refuses a method Magento does not offer for this quote", async () => {
    await guest();
    await expect(place({ payment: { code: "checkmo" }, agreements: [1] })).resolves.toEqual({
      ok: false,
      reason: "invalid",
      field: "payment",
    });
    expect(sent("SetCheckoutPaymentMethod")).toEqual([]);
    expect(sent("PlaceCheckoutOrder")).toEqual([]);
  });

  it("refuses an agreement not ticked", async () => {
    await guest();
    await expect(place({ payment: { code: "banktransfer" }, agreements: [] })).resolves.toEqual({
      ok: false,
      reason: "invalid",
      field: "agreements",
    });
    expect(sent("PlaceCheckoutOrder")).toEqual([]);
  });

  it("refuses a quote whose steps are not done", async () => {
    await guest();
    answers.CheckoutCart = () => ({
      data: {
        cart: {
          ...QUOTE,
          shipping_addresses: [
            { ...ADDRESS, available_shipping_methods: [FREE], selected_shipping_method: null },
          ],
        },
      },
    });
    await expect(place(BANK)).resolves.toEqual({
      ok: false,
      reason: "invalid",
      field: "steps",
    });
    expect(sent("PlaceCheckoutOrder")).toEqual([]);
  });

  it("acts only on the cookie's cart: none, or a customer's without the session, is gone", async () => {
    await guest();
    jar.clear();
    await expect(place(BANK)).resolves.toEqual({ ok: false, reason: "gone" });
    await customer();
    jar.delete("sf_session");
    await expect(place(BANK)).resolves.toEqual({ ok: false, reason: "gone" });
    // A page's cart this server did not seal, or a copy of a cookie, is none.
    await guest();
    for (const forged of ["mine", jar.get("sf_cart")!.value, `${tab}x`, ""]) {
      await expect(placeCheckoutOrder({ ...BANK, tab: forged })).resolves.toEqual({
        ok: false,
        reason: "gone",
      });
    }
    expect(calls).toEqual([]);
  });

  it("shows Magento's refusal and lets the shopper try again", async () => {
    await guest();
    answers.PlaceCheckoutOrder = () => ({
      data: {
        placeOrder: {
          errors: [
            {
              code: "UNABLE_TO_PLACE_ORDER",
              message: "Product that you are trying to add is not available.",
            },
          ],
          orderV2: null,
        },
      },
    });
    await expect(place(BANK)).resolves.toEqual({
      ok: false,
      reason: "failed",
      message: "Product that you are trying to add is not available.",
    });
    answers.PlaceCheckoutOrder = () => PLACED;
    await expect(place(BANK)).resolves.toMatchObject({ ok: true });
    expect(sent("PlaceCheckoutOrder")).toHaveLength(2);
  });

  it("asks Magento for the cart's order before it records a refusal: an order saved is placed", async () => {
    await guest();
    answers.PlaceCheckoutOrder = () => ({
      data: {
        placeOrder: {
          errors: [{ code: "UNDEFINED", message: "An observer failed after the order was saved." }],
          orderV2: null,
        },
      },
    });
    answers.OrderByCartId = () => ({
      data: { orderByCartId: { status: "PLACED", order: { number: "000000101", token: "tok" } } },
    });
    await expect(place(BANK)).resolves.toEqual({
      ok: true,
      next: "/checkout/confirmation/000000101",
    });
    // A second press finds the order: no second placeOrder.
    await guest();
    await expect(place(BANK)).resolves.toMatchObject({ ok: true });
    expect(sent("PlaceCheckoutOrder")).toHaveLength(1);
    expect(sent("OrderByCartId")).toHaveLength(1);
  });

  it("records a refusal it cannot check with Magento as unknown, and never places again", async () => {
    await guest();
    answers.PlaceCheckoutOrder = () => ({
      data: {
        placeOrder: {
          errors: [{ code: "UNDEFINED", message: "Something failed." }],
          orderV2: null,
        },
      },
    });
    answers.OrderByCartId = () => {
      throw new TypeError("socket hang up");
    };
    await expect(place(BANK)).resolves.toEqual({
      ok: false,
      reason: "pending",
      state: "unknown",
    });
    await expect(place(BANK)).resolves.toMatchObject({ reason: "pending" });
    expect(sent("PlaceCheckoutOrder")).toHaveLength(1);
  });

  it("never sends placeOrder again after a lost answer; the status finds the order", async () => {
    await guest();
    answers.PlaceCheckoutOrder = () => {
      throw new TypeError("socket hang up");
    };
    await expect(place(BANK)).resolves.toEqual({
      ok: false,
      reason: "pending",
      state: "unknown",
    });
    await expect(place(BANK)).resolves.toEqual({
      ok: false,
      reason: "pending",
      state: "unknown",
    });
    await expect(status()).resolves.toEqual({
      ok: false,
      reason: "pending",
      state: "unknown",
    });
    answers.OrderByCartId = () => ({
      data: {
        orderByCartId: { status: "PLACED", order: { number: "000000101", token: "tok" } },
      },
    });
    await expect(status()).resolves.toEqual({
      ok: true,
      next: "/checkout/confirmation/000000101",
    });
    expect(sent("PlaceCheckoutOrder")).toHaveLength(1);
    expect(sent("OrderByCartId")).toHaveLength(2);
    expect(await readGuestOrder()).toEqual({ number: "000000101", token: "tok" });
  });

  it("reads a fault inside Magento as unknown, never as a refusal to place again", async () => {
    await guest();
    answers.PlaceCheckoutOrder = () => ({
      data: { placeOrder: null },
      errors: [{ message: "Internal server error", extensions: { category: "internal" } }],
    });
    await expect(place(BANK)).resolves.toEqual({
      ok: false,
      reason: "pending",
      state: "unknown",
    });
    await expect(place(BANK)).resolves.toMatchObject({ reason: "pending" });
    expect(sent("PlaceCheckoutOrder")).toHaveLength(1);
  });

  it("reads a request refused as asked (the cart, the input) as Magento's refusal", async () => {
    await guest();
    answers.PlaceCheckoutOrder = () => ({
      data: { placeOrder: null },
      errors: [
        { message: "The cart isn't active.", extensions: { category: "graphql-no-such-entity" } },
      ],
    });
    await expect(place(BANK)).resolves.toEqual({
      ok: false,
      reason: "failed",
      message: "The cart isn't active.",
    });
  });

  it("refuses placement and sends nothing when Redis is unreachable", async () => {
    await guest();
    redis.down = true;
    await expect(place(BANK)).resolves.toEqual({ ok: false, reason: "busy" });
    expect(calls).toEqual([]);
  });
});

// The owner, #71 point 6: the tab whose cart another tab has ordered shows the same confirmation.
describe("a second tab, once the first has placed the order", () => {
  const CONFIRMATION = { ok: true, next: "/checkout/confirmation/000000101" };

  it("shows a guest the same confirmation, pressed or waiting, and sends nothing", async () => {
    await guest();
    await place(BANK);
    expect(await readCartCookie()).toBeNull();
    calls.length = 0;
    const kept = jar.get("sf_guest_order")!.value;
    await expect(place(BANK)).resolves.toEqual(CONFIRMATION);
    await expect(status()).resolves.toEqual(CONFIRMATION);
    expect(calls).toEqual([]);
    // The order's cookie is the first tab's: an old tab does not renew its 30 minutes.
    expect(jar.get("sf_guest_order")!.value).toBe(kept);
  });

  it("shows it over a new cart, which it neither places nor clears", async () => {
    await guest();
    await place(BANK);
    calls.length = 0;
    await writeCartCookie({ cartId: "next", owner: "guest", store: "default" });
    await expect(place(BANK)).resolves.toEqual(CONFIRMATION);
    expect(calls).toEqual([]);
    expect(await readCartCookie()).toMatchObject({ cartId: "next" });
  });

  it("shows a customer theirs, and nobody else that order", async () => {
    await customer();
    await place(BANK);
    calls.length = 0;
    await expect(place(BANK)).resolves.toEqual(CONFIRMATION);
    await writeSession({ token: "o.t.h", expiresAt: NOW / 1000 + 86_400, customerId: 7 });
    await expect(place(BANK)).resolves.toEqual({ ok: false, reason: "gone" });
    jar.delete("sf_session");
    await expect(status()).resolves.toEqual({ ok: false, reason: "gone" });
    expect(calls).toEqual([]);
  });

  it("waits while the outcome is unknown and never places, whatever cart the visitor has now", async () => {
    await guest();
    answers.PlaceCheckoutOrder = () => {
      throw new TypeError("socket hang up");
    };
    await place(BANK);
    await writeCartCookie({ cartId: "next", owner: "guest", store: "default" });
    calls.length = 0;
    const waiting = { ok: false, reason: "pending", state: "unknown" };
    await expect(place(BANK)).resolves.toEqual(waiting);
    await expect(status()).resolves.toEqual(waiting);
    expect(sent("PlaceCheckoutOrder")).toEqual([]);
    expect(calls.map((call) => [call.operation, call.variables])).toEqual([
      ["OrderByCartId", { cartId: "mine" }],
      ["OrderByCartId", { cartId: "mine" }],
    ]);
    answers.OrderByCartId = () => ({
      data: { orderByCartId: { status: "PLACED", order: { number: "000000101", token: "tok" } } },
    });
    // No tab heard of the order before: this one keeps the guest's order for the confirmation.
    expect(await readGuestOrder()).toBeNull();
    await expect(status()).resolves.toEqual(CONFIRMATION);
    expect(await readGuestOrder()).toEqual({ number: "000000101", token: "tok" });
    expect(await readCartCookie()).toMatchObject({ cartId: "next" });
    // Once those 30 minutes are over, asking again does not bring it back.
    jar.delete("sf_guest_order");
    await expect(status()).resolves.toEqual(CONFIRMATION);
    expect(await readGuestOrder()).toBeNull();
  });

  it("never places another cart than the one the page shows", async () => {
    await guest();
    await writeCartCookie({ cartId: "next", owner: "guest", store: "default" });
    await expect(place(BANK)).resolves.toEqual({ ok: false, reason: "gone" });
    expect(calls).toEqual([]);
  });

  it("finds nothing once the placement's state has expired, and asks again without Redis", async () => {
    await guest();
    await place(BANK);
    redis.down = true;
    await expect(status()).resolves.toEqual({ ok: false, reason: "busy" });
    redis.down = false;
    vi.setSystemTime(NOW + 24 * 60 * 60 * 1000);
    await expect(status()).resolves.toEqual({ ok: false, reason: "gone" });
  });
});

describe("checkoutPlacementStatus", () => {
  it("answers none for a cart with no placement, and asks Magento nothing", async () => {
    await guest();
    await expect(status()).resolves.toEqual({ ok: false, reason: "none" });
    expect(calls).toEqual([]);
  });
});
