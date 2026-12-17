import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { writeCartCookie, writeSession } from "@/lib/session/cookies";

// The checkout's contact step and its read of the quote (P6-13, spec 06 section 2) against a stubbed
// Magento (fetch) and an in-memory cookie jar: the strict schema, the cookie's guest cart only, and
// the states a cookie the visitor cannot use reads as.

type Options = Record<string, unknown>;
const jar = vi.hoisted(() => new Map<string, { value: string; options?: Options }>());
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

const { setCheckoutEmail } = await import("@/lib/checkout/action");
const { readCheckout } = await import("@/lib/checkout/read");
const { storeFromCode } = await import("@/lib/store/request");

type Call = { operation: string; variables: Record<string, unknown>; headers: Headers };
const calls: Call[] = [];
let answers: Record<string, (variables: Record<string, unknown>) => unknown>;

const NOW = Date.UTC(2026, 11, 17, 12);

const QUOTE = {
  total_quantity: 1,
  applied_coupons: null,
  email: null,
  shipping_addresses: [],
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
        prices: { price_including_tax: { value: 25 }, row_total_including_tax: { value: 25 } },
        customizable_options: [],
      },
    ],
  },
  prices: {
    subtotal_including_tax: { value: 25 },
    discounts: null,
    grand_total: { value: 25 },
  },
};

function graphqlError(category: string, message = "refused") {
  return { errors: [{ message, extensions: { category } }] };
}

beforeEach(() => {
  jar.clear();
  calls.length = 0;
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
    SetGuestEmail: (v) => ({ data: { setGuestEmailOnCart: { cart: { email: v.email } } } }),
    CheckoutCart: () => ({ data: { cart: QUOTE } }),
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
    return Response.json(answer(body.variables));
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const guest = (cartId = "mine", store = "default") =>
  writeCartCookie({ cartId, owner: "guest", store });
const customer = async (cartId = "theirs") => {
  await writeSession({ token: "t.o.k", expiresAt: NOW / 1000 + 86_400, customerId: 42 });
  await writeCartCookie({ cartId, owner: "customer", store: "default" });
};

describe("setCheckoutEmail", () => {
  it("sets the address on the cookie's guest cart, with the browser's context", async () => {
    await guest();
    await expect(setCheckoutEmail({ email: "anna@example.com" })).resolves.toEqual({
      ok: true,
      email: "anna@example.com",
    });
    expect(calls.map((call) => [call.operation, call.variables])).toEqual([
      ["SetGuestEmail", { cartId: "mine", email: "anna@example.com" }],
    ]);
    expect(calls[0]!.headers.get("user-agent")).toBe("UA");
    expect(calls[0]!.headers.get("authorization")).toBeNull();
  });

  it("refuses a cart ID, an extra field or a malformed address, and calls nothing", async () => {
    await guest();
    for (const input of [
      { email: "anna@example.com", cartId: "someone-elses" },
      { email: "not-an-address" },
      { email: 42 },
      {},
      "anna@example.com",
    ]) {
      await expect(setCheckoutEmail(input)).resolves.toEqual({ ok: false, reason: "invalid" });
    }
    expect(calls).toEqual([]);
  });

  it("refuses a signed-in customer's quote, and a cookie of another store or none", async () => {
    await customer();
    await expect(setCheckoutEmail({ email: "anna@example.com" })).resolves.toMatchObject({
      reason: "customer",
    });
    jar.clear();
    await guest("mine", "other");
    await expect(setCheckoutEmail({ email: "anna@example.com" })).resolves.toMatchObject({
      reason: "gone",
    });
    jar.clear();
    await expect(setCheckoutEmail({ email: "anna@example.com" })).resolves.toMatchObject({
      reason: "gone",
    });
    expect(calls).toEqual([]);
  });

  it("answers Magento's refusal with its message, and a gone cart as gone", async () => {
    await guest();
    answers.SetGuestEmail = () => graphqlError("graphql-input", "Invalid email format");
    await expect(setCheckoutEmail({ email: "anna@example.com" })).resolves.toEqual({
      ok: false,
      reason: "refused",
      message: "Invalid email format",
    });
    answers.SetGuestEmail = () => graphqlError("graphql-no-such-entity");
    await expect(setCheckoutEmail({ email: "anna@example.com" })).resolves.toMatchObject({
      reason: "gone",
    });
  });
});

describe("readCheckout", () => {
  const store = storeFromCode("default");

  it("reads the guest's quote without a token", async () => {
    await guest();
    const state = await readCheckout(store);
    expect(state).toMatchObject({ kind: "open", signedIn: false, quote: { email: null } });
    expect(calls.map((call) => call.variables)).toEqual([{ cartId: "mine" }]);
    expect(calls[0]!.headers.get("authorization")).toBeNull();
  });

  it("reads a customer's quote with the session's token", async () => {
    await customer();
    await expect(readCheckout(store)).resolves.toMatchObject({ kind: "open", signedIn: true });
    expect(calls[0]!.headers.get("authorization")).toBe("Bearer t.o.k");
  });

  it("is empty for no cookie, another store's, a guest cart with a session, or a cart with no lines", async () => {
    await expect(readCheckout(store)).resolves.toEqual({ kind: "empty" });
    await guest("mine", "other");
    await expect(readCheckout(store)).resolves.toEqual({ kind: "empty" });
    jar.clear();
    await writeSession({ token: "t.o.k", expiresAt: NOW / 1000 + 86_400, customerId: 42 });
    await guest();
    await expect(readCheckout(store)).resolves.toEqual({ kind: "empty" });
    expect(calls).toEqual([]);
    jar.clear();
    await guest();
    answers.CheckoutCart = () => ({ data: { cart: { ...QUOTE, itemsV2: { items: [] } } } });
    await expect(readCheckout(store)).resolves.toEqual({ kind: "empty" });
  });

  it("is empty for a cart Magento no longer has, and throws when Magento fails", async () => {
    await guest();
    answers.CheckoutCart = () => graphqlError("graphql-no-such-entity");
    await expect(readCheckout(store)).resolves.toEqual({ kind: "empty" });
    answers.CheckoutCart = () => graphqlError("internal");
    await expect(readCheckout(store)).rejects.toThrow();
  });
});
