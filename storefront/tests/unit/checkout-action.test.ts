import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { writeCartCookie, writeSession } from "@/lib/session/cookies";

// The checkout's step 1 and its read of the quote (P6-13, P6-5; spec 06 sections 2 and 3) against a
// stubbed Magento (fetch) and an in-memory cookie jar: the strict schema, the country's rules on the
// server, the cookie's cart only, and the states a cookie the visitor cannot use reads as.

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
/** The store's address settings the action reads; a test may require more of them. */
const directory = vi.hoisted(() => ({ overrides: {} as Record<string, unknown> }));
vi.mock("@/lib/store/server", async () => {
  const { ADDRESS_FORM } = await import("./support/address-form");
  return { getAddressForm: async () => ({ ...ADDRESS_FORM, ...directory.overrides }) };
});

const sales = vi.hoisted(() => ({ paused: false }));
vi.mock("@/lib/platform/maintenance", () => ({ salesPaused: async () => sales.paused }));

const { setCheckoutAddress, setCheckoutShippingMethod } = await import("@/lib/checkout/action");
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
  is_virtual: false,
  shipping_addresses: [],
  billing_address: null,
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

/** Magento's methods for the demo's address: free shipping first, as its carriers are sorted. */
const FREE = {
  carrier_code: "freeshipping",
  method_code: "freeshipping",
  carrier_title: "Free shipping",
  method_title: "Orders over $100",
  available: true,
  amount: { value: 0, currency: "USD" },
};
const FLAT = {
  carrier_code: "flatrate",
  method_code: "flatrate",
  carrier_title: "Flat rate",
  method_title: "Fixed",
  available: true,
  amount: { value: 5, currency: "USD" },
};
const METHODS = [FREE, FLAT];

function graphqlError(category: string, message = "refused") {
  return { errors: [{ message, extensions: { category } }] };
}

beforeEach(() => {
  directory.overrides = {};
  sales.paused = false;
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
    SetCheckoutShippingAddress: () => ({
      data: {
        setShippingAddressesOnCart: {
          cart: {
            is_virtual: false,
            shipping_addresses: [
              { available_shipping_methods: METHODS, selected_shipping_method: null },
            ],
          },
        },
      },
    }),
    SetCheckoutShippingMethod: () => ({
      data: { setShippingMethodsOnCart: { cart: { is_virtual: false } } },
    }),
    SetCheckoutBillingAddress: () => ({
      data: {
        setBillingAddressOnCart: {
          cart: {
            is_virtual: false,
            shipping_addresses: [
              { available_shipping_methods: METHODS, selected_shipping_method: null },
            ],
          },
        },
      },
    }),
    AccountCustomer: () => ({
      data: {
        customer: {
          firstname: "Anna",
          lastname: "Berg",
          email: "anna@example.com",
          is_subscribed: false,
          addresses: [
            {
              id: 1,
              uid: "MQ==",
              firstname: "Anna",
              lastname: "Berg",
              company: null,
              street: ["24 Harbour Street"],
              city: "Portland",
              region: { region_code: "OR", region: "Oregon", region_id: 49 },
              postcode: "97204",
              country_code: "US",
              telephone: "5035550100",
              default_shipping: true,
              default_billing: false,
            },
          ],
        },
      },
    }),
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

const ADDRESS = {
  firstName: "Anna",
  lastName: "Berg",
  company: "",
  countryCode: "US",
  street: "24 Harbour Street",
  streetMore: [""],
  postcode: "97204",
  city: "Portland",
  regionId: 49,
  region: "",
  telephone: "+1 503 555 0142",
  vatId: "",
};

const GUEST_STEP = {
  email: "anna@example.com",
  shipping: { kind: "new", address: ADDRESS, save: false },
  billing: "shipping",
};

describe("setCheckoutAddress", () => {
  it("sets a guest's e-mail, shipping and billing address on the cookie's cart", async () => {
    await guest();
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toEqual({ ok: true });
    expect(calls.map((call) => [call.operation, call.variables])).toEqual([
      ["SetGuestEmail", { cartId: "mine", email: "anna@example.com" }],
      [
        "SetCheckoutShippingAddress",
        {
          cartId: "mine",
          address: {
            address: {
              firstname: "Anna",
              lastname: "Berg",
              company: "",
              street: ["24 Harbour Street"],
              city: "Portland",
              postcode: "97204",
              country_code: "US",
              region_id: 49,
              telephone: "+1 503 555 0142",
              vat_id: "",
              save_in_address_book: false,
            },
          },
        },
      ],
      ["SetCheckoutBillingAddress", { cartId: "mine", address: { same_as_shipping: true } }],
      [
        "SetCheckoutShippingMethod",
        { cartId: "mine", carrierCode: "freeshipping", methodCode: "freeshipping" },
      ],
    ]);
    expect(calls[0]!.headers.get("user-agent")).toBe("UA");
    expect(calls.every((call) => call.headers.get("authorization") === null)).toBe(true);
  });

  it("refuses an address missing what its country requires, with no browser check, and calls nothing", async () => {
    await guest();
    const without = (fields: Record<string, unknown>) => ({
      ...GUEST_STEP,
      shipping: { kind: "new", address: { ...ADDRESS, ...fields }, save: false },
    });
    await expect(setCheckoutAddress(without({ postcode: "" }))).resolves.toEqual({
      ok: false,
      reason: "invalid",
      fields: ["shipping.postcode"],
    });
    await expect(setCheckoutAddress(without({ regionId: null }))).resolves.toEqual({
      ok: false,
      reason: "invalid",
      fields: ["shipping.regionId"],
    });
    // A region of another country, and a country the store does not allow.
    await expect(setCheckoutAddress(without({ regionId: 82 }))).resolves.toMatchObject({
      fields: ["shipping.regionId"],
    });
    await expect(
      setCheckoutAddress(without({ countryCode: "FR", regionId: null })),
    ).resolves.toMatchObject({ fields: ["shipping.countryCode"] });
    await expect(
      setCheckoutAddress({
        ...GUEST_STEP,
        billing: { kind: "new", address: { ...ADDRESS, city: " " }, save: false },
      }),
    ).resolves.toMatchObject({ fields: ["billing.city"] });
    expect(calls).toEqual([]);
  });

  it("refuses an address with no company where the store requires one, with no browser check", async () => {
    directory.overrides = { company: "required" };
    await guest();
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toEqual({
      ok: false,
      reason: "invalid",
      fields: ["shipping.company"],
    });
    await expect(
      setCheckoutAddress({
        ...GUEST_STEP,
        shipping: { kind: "new", address: { ...ADDRESS, company: "North Loom" }, save: false },
      }),
    ).resolves.toEqual({ ok: true });
  });

  it("takes an address with an optional postcode and no region where the country allows it", async () => {
    await guest();
    const address = { ...ADDRESS, countryCode: "GB", postcode: "", regionId: null };
    await expect(
      setCheckoutAddress({ ...GUEST_STEP, shipping: { kind: "new", address, save: false } }),
    ).resolves.toEqual({ ok: true });
  });

  it("refuses a cart ID, an extra field or a malformed input, and calls nothing", async () => {
    await guest();
    for (const input of [
      { ...GUEST_STEP, cartId: "someone-elses" },
      { ...GUEST_STEP, email: "not-an-address" },
      { ...GUEST_STEP, shipping: { kind: "new", address: { ...ADDRESS, customerId: 7 } } },
      { ...GUEST_STEP, billing: "same" },
      {},
      "anna@example.com",
    ]) {
      await expect(setCheckoutAddress(input)).resolves.toMatchObject({
        ok: false,
        reason: "invalid",
      });
    }
    expect(calls).toEqual([]);
  });

  it("refuses a guest's saved address or saving in an address book, and a guest with no e-mail", async () => {
    await guest();
    await expect(
      setCheckoutAddress({ ...GUEST_STEP, shipping: { kind: "saved", uid: "MQ==" } }),
    ).resolves.toMatchObject({ reason: "invalid", fields: ["shipping"] });
    await expect(
      setCheckoutAddress({
        ...GUEST_STEP,
        shipping: { kind: "new", address: ADDRESS, save: true },
      }),
    ).resolves.toMatchObject({ reason: "invalid", fields: ["shipping"] });
    await expect(setCheckoutAddress({ ...GUEST_STEP, email: null })).resolves.toMatchObject({
      reason: "invalid",
      fields: ["email"],
    });
    expect(calls).toEqual([]);
  });

  it("refuses a saved address that is not in the signed-in customer's own address book", async () => {
    await customer();
    await expect(
      setCheckoutAddress({
        email: null,
        shipping: { kind: "saved", uid: "OTk5" },
        billing: { kind: "saved", uid: "MQ==" },
      }),
    ).resolves.toEqual({ ok: false, reason: "invalid", fields: ["shipping"] });
    expect(calls.map((call) => call.operation)).toEqual(["AccountCustomer"]);
  });

  it("sets a signed-in customer's saved address with the session's token, and no e-mail", async () => {
    await customer();
    await expect(
      setCheckoutAddress({
        email: null,
        shipping: { kind: "saved", uid: "MQ==" },
        billing: "shipping",
      }),
    ).resolves.toEqual({ ok: true });
    expect(calls.map((call) => [call.operation, call.variables])).toEqual([
      ["AccountCustomer", {}],
      [
        "SetCheckoutShippingAddress",
        { cartId: "theirs", address: { customer_address_uid: "MQ==" } },
      ],
      ["SetCheckoutBillingAddress", { cartId: "theirs", address: { same_as_shipping: true } }],
      [
        "SetCheckoutShippingMethod",
        { cartId: "theirs", carrierCode: "freeshipping", methodCode: "freeshipping" },
      ],
    ]);
    expect(calls.every((call) => call.headers.get("authorization") === "Bearer t.o.k")).toBe(true);
  });

  it("sets only the billing address of a cart with no shipping", async () => {
    await guest();
    await expect(
      setCheckoutAddress({
        email: "anna@example.com",
        shipping: null,
        billing: { kind: "new", address: ADDRESS, save: false },
      }),
    ).resolves.toEqual({ ok: true });
    expect(calls.map((call) => call.operation)).toEqual([
      "SetGuestEmail",
      "SetCheckoutBillingAddress",
    ]);
    await expect(
      setCheckoutAddress({ email: "anna@example.com", shipping: null, billing: "shipping" }),
    ).resolves.toMatchObject({ reason: "invalid", fields: ["billing"] });
  });

  it("answers a cookie of another store, none, or a guest cart with a session as gone", async () => {
    await guest("mine", "other");
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toMatchObject({ reason: "gone" });
    jar.clear();
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toMatchObject({ reason: "gone" });
    await writeSession({ token: "t.o.k", expiresAt: NOW / 1000 + 86_400, customerId: 42 });
    await guest();
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toMatchObject({ reason: "gone" });
    expect(calls).toEqual([]);
  });

  it("answers Magento's refusal with its message, and a gone cart as gone", async () => {
    await guest();
    answers.SetCheckoutShippingAddress = () =>
      graphqlError("graphql-input", 'Region is required for "United States".');
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toEqual({
      ok: false,
      reason: "refused",
      message: 'Region is required for "United States".',
    });
    answers.SetGuestEmail = () => graphqlError("graphql-input", "Invalid email format");
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toEqual({
      ok: false,
      reason: "refused",
      message: "Invalid email format",
      field: "email",
    });
    answers.SetGuestEmail = () => graphqlError("graphql-no-such-entity");
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toMatchObject({ reason: "gone" });
  });
});

describe("readCheckout", () => {
  const store = storeFromCode("default");

  it("reads the guest's quote without a token", async () => {
    await guest();
    const state = await readCheckout(store);
    expect(state).toMatchObject({ kind: "open", signedIn: false, quote: { email: null } });
    // The page's cart reaches the browser sealed (D-207).
    expect(JSON.stringify(state)).not.toContain("mine");
    expect(calls.map((call) => call.variables)).toEqual([{ cartId: "mine" }]);
    expect(calls[0]!.headers.get("authorization")).toBeNull();
  });

  it("reads a customer's quote and address book with the session's token", async () => {
    await customer();
    await expect(readCheckout(store)).resolves.toMatchObject({
      kind: "open",
      signedIn: true,
      addresses: [{ uid: "MQ==", city: "Portland" }],
    });
    expect(calls.map((call) => call.operation).sort()).toEqual(["AccountCustomer", "CheckoutCart"]);
    expect(calls.every((call) => call.headers.get("authorization") === "Bearer t.o.k")).toBe(true);
  });

  it("reads the quote's addresses, and whether it has only virtual items", async () => {
    await guest();
    const address = {
      firstname: "Anna",
      lastname: "Berg",
      company: null,
      street: ["24 Harbour Street", ""],
      city: "Portland",
      region: { code: "OR", label: "Oregon", region_id: 49 },
      postcode: "97204",
      country: { code: "US", label: "United States" },
      telephone: "+1 503 555 0142",
      customer_address_uid: null,
    };
    answers.CheckoutCart = () => ({
      data: {
        cart: {
          ...QUOTE,
          is_virtual: true,
          shipping_addresses: [{ ...address, selected_shipping_method: null }],
          billing_address: address,
        },
      },
    });
    await expect(readCheckout(store)).resolves.toMatchObject({
      quote: {
        isVirtual: true,
        shippingAddress: {
          street: ["24 Harbour Street"],
          region: { id: 49, name: "Oregon", code: "OR" },
          countryName: "United States",
        },
        billingAddress: { postcode: "97204", customerAddressUid: null },
      },
    });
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

/** The quote after step 1: the address set, Magento's methods for it, `selected` chosen. */
function quoteWithAddress(selected: typeof FREE | null = FREE, methods = METHODS) {
  return {
    ...QUOTE,
    email: "anna@example.com",
    shipping_addresses: [
      {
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
        available_shipping_methods: methods,
        selected_shipping_method: selected && {
          carrier_code: selected.carrier_code,
          method_code: selected.method_code,
          carrier_title: selected.carrier_title,
          method_title: selected.method_title,
          amount: selected.amount,
        },
      },
    ],
  };
}

/** Magento's answer to the billing address: the shipping address's methods and its choice. */
function billed(methods: unknown[], selected: unknown = null) {
  return () => ({
    data: {
      setBillingAddressOnCart: {
        cart: {
          is_virtual: false,
          shipping_addresses: [
            { available_shipping_methods: methods, selected_shipping_method: selected },
          ],
        },
      },
    },
  });
}

describe("setCheckoutAddress: the first method", () => {
  it("keeps a chosen method Magento still offers once the addresses are set", async () => {
    await guest();
    answers.SetCheckoutBillingAddress = billed(METHODS, FLAT);
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toEqual({ ok: true });
    expect(calls.map((call) => call.operation)).not.toContain("SetCheckoutShippingMethod");
  });

  it("chooses the first method when the billing address dropped the shipping address's choice", async () => {
    await guest();
    // The shipping address kept flat rate; the billing address (same as shipping) replaced it.
    answers.SetCheckoutShippingAddress = () => ({
      data: {
        setShippingAddressesOnCart: {
          cart: {
            is_virtual: false,
            shipping_addresses: [
              { available_shipping_methods: METHODS, selected_shipping_method: FLAT },
            ],
          },
        },
      },
    });
    answers.SetCheckoutBillingAddress = billed(METHODS, null);
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toEqual({ ok: true });
    expect(calls.map((call) => call.operation).at(-1)).toBe("SetCheckoutShippingMethod");
  });

  it("chooses nothing when Magento offers no method for the address", async () => {
    await guest();
    answers.SetCheckoutBillingAddress = billed([]);
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toEqual({ ok: true });
    expect(calls.map((call) => call.operation)).toEqual([
      "SetGuestEmail",
      "SetCheckoutShippingAddress",
      "SetCheckoutBillingAddress",
    ]);
  });

  it("never chooses a method Magento lists as not available", async () => {
    await guest();
    answers.SetCheckoutBillingAddress = billed([{ ...FREE, available: false }, FLAT]);
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toEqual({ ok: true });
    expect(calls.find((call) => call.operation === "SetCheckoutShippingMethod")?.variables).toEqual(
      { cartId: "mine", carrierCode: "flatrate", methodCode: "flatrate" },
    );
  });

  it("finishes step 1 when Magento refuses the first method: the delivery step opens with none", async () => {
    await guest();
    answers.SetCheckoutShippingMethod = () => graphqlError("graphql-input", "Carrier not found");
    await expect(setCheckoutAddress(GUEST_STEP)).resolves.toEqual({ ok: true });
    expect(calls.map((call) => call.operation)).toEqual([
      "SetGuestEmail",
      "SetCheckoutShippingAddress",
      "SetCheckoutBillingAddress",
      "SetCheckoutShippingMethod",
    ]);
  });

  it("chooses no method for a cart with only virtual items", async () => {
    await guest();
    answers.SetCheckoutBillingAddress = billed(METHODS);
    await expect(
      setCheckoutAddress({
        email: "anna@example.com",
        shipping: null,
        billing: { kind: "new", address: ADDRESS, save: false },
      }),
    ).resolves.toEqual({ ok: true });
    expect(calls.map((call) => call.operation)).not.toContain("SetCheckoutShippingMethod");
  });
});

// The action is called here as a browser could call it, with no form in front of it: what the
// browser checked does not matter, only the strict parse and Magento's answer for this quote.
describe("setCheckoutShippingMethod", () => {
  it("sets a method Magento offers for the cookie's quote", async () => {
    await guest();
    answers.CheckoutCart = () => ({ data: { cart: quoteWithAddress(null) } });
    await expect(
      setCheckoutShippingMethod({ carrierCode: "flatrate", methodCode: "flatrate" }),
    ).resolves.toEqual({ ok: true });
    expect(calls.map((call) => [call.operation, call.variables])).toEqual([
      ["CheckoutCart", { cartId: "mine" }],
      [
        "SetCheckoutShippingMethod",
        { cartId: "mine", carrierCode: "flatrate", methodCode: "flatrate" },
      ],
    ]);
    expect(calls[1]!.headers.get("user-agent")).toBe("UA");
  });

  it("refuses a method Magento does not offer for this quote, and sets nothing", async () => {
    await guest();
    answers.CheckoutCart = () => ({ data: { cart: quoteWithAddress(null, [FREE]) } });
    await expect(
      setCheckoutShippingMethod({ carrierCode: "flatrate", methodCode: "flatrate" }),
    ).resolves.toEqual({ ok: false, reason: "invalid" });
    // A method Magento lists, but as not available for the address.
    answers.CheckoutCart = () => ({
      data: { cart: quoteWithAddress(null, [{ ...FREE, available: false }]) },
    });
    await expect(
      setCheckoutShippingMethod({ carrierCode: "freeshipping", methodCode: "freeshipping" }),
    ).resolves.toEqual({ ok: false, reason: "invalid" });
    expect(calls.map((call) => call.operation)).not.toContain("SetCheckoutShippingMethod");
  });

  it("refuses a quote with no shipping address, or only virtual items", async () => {
    await guest();
    await expect(
      setCheckoutShippingMethod({ carrierCode: "freeshipping", methodCode: "freeshipping" }),
    ).resolves.toEqual({ ok: false, reason: "invalid" });
    answers.CheckoutCart = () => ({
      data: { cart: { ...quoteWithAddress(null), is_virtual: true } },
    });
    await expect(
      setCheckoutShippingMethod({ carrierCode: "freeshipping", methodCode: "freeshipping" }),
    ).resolves.toEqual({ ok: false, reason: "invalid" });
    expect(calls.map((call) => call.operation)).not.toContain("SetCheckoutShippingMethod");
  });

  it("refuses anything but two codes, and calls nothing", async () => {
    await guest();
    for (const input of [
      null,
      "freeshipping_freeshipping",
      { carrierCode: "freeshipping" },
      { carrierCode: "free shipping", methodCode: "x" },
      { carrierCode: "<script>", methodCode: "x" },
      { carrierCode: "freeshipping", methodCode: "freeshipping", cartId: "theirs" },
      { carrierCode: "a".repeat(129), methodCode: "b" },
    ]) {
      await expect(setCheckoutShippingMethod(input)).resolves.toEqual({
        ok: false,
        reason: "invalid",
      });
    }
    expect(calls).toEqual([]);
  });

  it("acts only on the cookie's cart: none, another store's, or a customer's without a session", async () => {
    const method = { carrierCode: "freeshipping", methodCode: "freeshipping" };
    await expect(setCheckoutShippingMethod(method)).resolves.toEqual({ ok: false, reason: "gone" });
    await guest("mine", "other");
    await expect(setCheckoutShippingMethod(method)).resolves.toEqual({ ok: false, reason: "gone" });
    await writeCartCookie({ cartId: "theirs", owner: "customer", store: "default" });
    await expect(setCheckoutShippingMethod(method)).resolves.toEqual({ ok: false, reason: "gone" });
    expect(calls).toEqual([]);
  });

  it("reads and sets a customer's quote with the session's token", async () => {
    await customer();
    answers.CheckoutCart = () => ({ data: { cart: quoteWithAddress(null) } });
    await expect(
      setCheckoutShippingMethod({ carrierCode: "freeshipping", methodCode: "freeshipping" }),
    ).resolves.toEqual({ ok: true });
    expect(calls.map((call) => call.variables.cartId)).toEqual(["theirs", "theirs"]);
    expect(calls.every((call) => call.headers.get("authorization") === "Bearer t.o.k")).toBe(true);
  });

  it("answers Magento's refusal with its message, and a gone quote as gone", async () => {
    await guest();
    answers.CheckoutCart = () => ({ data: { cart: quoteWithAddress(null) } });
    answers.SetCheckoutShippingMethod = () => graphqlError("graphql-input", "Carrier not found");
    await expect(
      setCheckoutShippingMethod({ carrierCode: "freeshipping", methodCode: "freeshipping" }),
    ).resolves.toEqual({ ok: false, reason: "refused", message: "Carrier not found" });
    answers.CheckoutCart = () => ({ data: { cart: null } });
    await expect(
      setCheckoutShippingMethod({ carrierCode: "freeshipping", methodCode: "freeshipping" }),
    ).resolves.toEqual({ ok: false, reason: "gone" });
  });
});

describe("while sales are paused (maintenance, or an open circuit; P7-7)", () => {
  it("refuses both steps with nothing sent, and the checkout's read throws as an outage does", async () => {
    await writeCartCookie({ cartId: "mine", owner: "guest", store: "default" });
    sales.paused = true;
    await expect(
      setCheckoutShippingMethod({ carrierCode: "flatrate", methodCode: "flatrate" }),
    ).resolves.toEqual({ ok: false, reason: "unavailable" });
    await expect(
      setCheckoutAddress({
        email: "anna@example.com",
        shipping: null,
        billing: { kind: "saved", uid: "MQ==" },
      }),
    ).resolves.toEqual({ ok: false, reason: "unavailable" });
    await expect(readCheckout(storeFromCode("default"))).rejects.toMatchObject({
      name: "MagentoUnavailable",
    });
    expect(calls).toEqual([]);
  });
});
