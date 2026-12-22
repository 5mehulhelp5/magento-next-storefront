import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  confirmGuestCancellation,
  findGuestOrder,
  requestGuestCancellation,
} from "@/lib/order/action";
import { readConfirmation, readGuestCancellation, readGuestOrderView } from "@/lib/order/read";
import { seal, unseal } from "@/lib/session/seal";
import { storeFromHost } from "@/lib/store/request";

// Guest orders (P6-9; spec 06 section 7, spec 05 section 3), the lookup's Server Action and the
// reads called with no browser in front: the order is read only with the token the sealed
// `sf_guest_order` cookie holds, never one from the request; the lookup answers one `notFound`
// whichever detail is wrong. A guest's cancellation (D-208): opening Magento's link only reads, and
// only the button's action cancels, with Magento's own key.

const SECRET = "s".repeat(40);
const TOKEN = "0:3:magentoOrderToken+/=";

const jar = new Map<string, string>();

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => {
      if (value) jar.set(name, value);
      else jar.delete(name);
    },
  }),
  headers: async () => new Headers({ host: "shop.test:3000", "user-agent": "UA" }),
}));

const kv = vi.hoisted(() => ({ values: new Map<string, string>(), down: false }));
vi.mock("@/lib/platform/redis", async (original) => {
  const up = () => {
    if (kv.down) throw new Error("Redis is down");
  };
  return {
    ...(await original<typeof import("@/lib/platform/redis")>()),
    read: async (key: string) => (up(), kv.values.get(key) ?? null),
    setEx: async (key: string, value: string) => (up(), void kv.values.set(key, value)),
    del: async (key: string) => (up(), kv.values.delete(key)),
    withLock: async (_key: string, _ttl: number, fn: () => Promise<unknown>) => (
      up(),
      { acquired: true, result: await fn() }
    ),
  };
});

type Call = { operation: string; variables: Record<string, unknown>; token: string | null };

const calls: Call[] = [];
let answers: Record<string, () => Response>;

function operationOf(query: string): string {
  return /(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? "";
}

beforeEach(() => {
  calls.length = 0;
  jar.clear();
  kv.values.clear();
  kv.down = false;
  vi.stubEnv("STOREFRONT_ORIGIN", "http://shop.test:3000");
  vi.stubEnv("STORE_CURRENCY", "USD");
  vi.stubEnv("SESSION_SEAL_SECRET", SECRET);
  vi.stubEnv("MAGENTO_GRAPHQL_URL", "http://api.shop.test:8180/graphql");
  vi.stubEnv("MAGENTO_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("MAGENTO_MEDIA_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("ORIGIN_SECRET", "a".repeat(64));
  vi.stubEnv("REDIS_URL", "redis://127.0.0.1:6380");
  answers = {};
  vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { query: string; variables: Call["variables"] };
    const operation = operationOf(body.query);
    const authorization = new Headers(init.headers).get("authorization");
    calls.push({
      operation,
      variables: body.variables,
      token: authorization?.replace(/^Bearer /, "") ?? null,
    });
    const answer = answers[operation];
    if (!answer) throw new Error(`no answer for ${operation}`);
    return answer();
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const STORE = () => storeFromHost("shop.test:3000");

async function holdGuestOrder(number: string, token = TOKEN) {
  const expiresAt = Math.floor(Date.now() / 1000) + 1800;
  jar.set(
    "sf_guest_order",
    await seal("sf_guest_order", { number, token }, { secret: SECRET, expiresAt }),
  );
}

async function guestCookie(): Promise<unknown> {
  const value = jar.get("sf_guest_order");
  return value ? unseal("sf_guest_order", value, { secrets: [SECRET] }) : null;
}

/** Magento's GraphQL refusal, with the status its controller gives the category (2.4.9). */
const graphqlError =
  (category: string, message = "refused") =>
  () =>
    Response.json(
      { errors: [{ message, extensions: { category } }], data: null },
      { status: category === "graphql-authorization" ? 403 : 200 },
    );

function magentoOrder(number: string, extra: Record<string, unknown> = {}) {
  return {
    number,
    order_date: "20/12/2026 10:00:00",
    status: "Pending",
    available_actions: [],
    total: {
      grand_total: { value: 219.6, currency: "USD" },
      subtotal_excl_tax: { value: 244, currency: "USD" },
      total_shipping: { value: 0, currency: "USD" },
      total_tax: { value: 0, currency: "USD" },
      discounts: [{ label: "WELCOME10", amount: { value: 24.4, currency: "USD" } }],
    },
    shipping_address: null,
    billing_address: {
      firstname: "Anna",
      lastname: "Berg",
      company: null,
      street: ["24 Harbour Street"],
      city: "Portland",
      region: "Oregon",
      postcode: "97204",
      country_code: "US",
    },
    shipments: [],
    credit_memos: [],
    items: [],
    shipping_method: "Free Shipping",
    payment_methods: [{ name: "Bank transfer", type: "banktransfer" }],
    payment_instructions: "Pay to North Loom",
    email: "anna.berg@example.com",
    is_virtual: false,
    ...extra,
  };
}

describe("findGuestOrder", () => {
  const details = { number: "000000042", email: "anna.berg@example.com", lastName: "Berg" };

  it("finds the order by its three details, keeps its token in the cookie and goes to it", async () => {
    answers.GuestOrderLookup = () =>
      Response.json({ data: { guestOrder: { number: "000000042", token: TOKEN } } });
    await expect(findGuestOrder(details)).resolves.toEqual({
      ok: true,
      next: "/sales/guest/view?order=000000042",
    });
    expect(calls).toEqual([
      {
        operation: "GuestOrderLookup",
        variables: { number: "000000042", email: "anna.berg@example.com", lastname: "Berg" },
        token: null,
      },
    ]);
    await expect(guestCookie()).resolves.toEqual({ number: "000000042", token: TOKEN });
  });

  it("trims what was typed, as Magento compares the details exactly", async () => {
    answers.GuestOrderLookup = () =>
      Response.json({ data: { guestOrder: { number: "000000042", token: TOKEN } } });
    await findGuestOrder({
      number: " 000000042 ",
      email: " anna.berg@example.com",
      lastName: "Berg ",
    });
    expect(calls[0]?.variables).toEqual({
      number: "000000042",
      email: "anna.berg@example.com",
      lastname: "Berg",
    });
  });

  it("answers one notFound for a wrong detail, and keeps no cookie", async () => {
    answers.GuestOrderLookup = graphqlError("graphql-no-such-entity");
    await expect(findGuestOrder(details)).resolves.toEqual({ ok: false, reason: "notFound" });
    expect(jar.has("sf_guest_order")).toBe(false);
  });

  it("says an order belongs to an account only on Magento's own answer for one", async () => {
    answers.GuestOrderLookup = graphqlError("graphql-authorization");
    await expect(findGuestOrder(details)).resolves.toEqual({ ok: false, reason: "account" });
    // Beside any other error it is not that answer, nor is edge's own 403 (the origin secret).
    answers.GuestOrderLookup = () =>
      Response.json(
        {
          errors: ["graphql-authorization", "internal"].map((category) => ({
            message: "refused",
            extensions: { category },
          })),
          data: null,
        },
        { status: 403 },
      );
    await expect(findGuestOrder(details)).resolves.toEqual({ ok: false, reason: "unavailable" });
    answers.GuestOrderLookup = () => new Response("Forbidden", { status: 403 });
    await expect(findGuestOrder(details)).resolves.toEqual({ ok: false, reason: "unavailable" });
    answers.GuestOrderLookup = () => new Response("", { status: 401 });
    await expect(findGuestOrder(details)).resolves.toEqual({ ok: false, reason: "notFound" });
    expect(jar.has("sf_guest_order")).toBe(false);
  });

  it("says the lookup could not run when Magento cannot answer", async () => {
    answers.GuestOrderLookup = () => new Response("down", { status: 503 });
    await expect(findGuestOrder(details)).resolves.toEqual({ ok: false, reason: "unavailable" });
    expect(jar.has("sf_guest_order")).toBe(false);
  });

  it("refuses malformed input before asking Magento", async () => {
    await expect(
      findGuestOrder({ number: "42; drop", email: "not-an-address", lastName: "" }),
    ).resolves.toMatchObject({
      ok: false,
      reason: "invalid",
      fields: ["number", "email", "lastName"],
    });
    await expect(findGuestOrder({ ...details, token: TOKEN })).resolves.toMatchObject({
      reason: "invalid",
    });
    expect(calls).toEqual([]);
  });
});

describe("requestGuestCancellation", () => {
  const REASONS = () =>
    Response.json({
      data: { storeConfig: { order_cancellation_reasons: [{ description: "Changed my mind" }] } },
    });

  it("asks Magento with the cookie's token, never one from the browser, and goes back to the order", async () => {
    await holdGuestOrder("000000042");
    answers.OrderCancellationReasons = REASONS;
    answers.RequestGuestOrderCancel = () =>
      Response.json({
        data: {
          requestGuestOrderCancel: { error: null, errorV2: null, order: { number: "000000042" } },
        },
      });
    await expect(
      requestGuestCancellation({ number: "000000042", reason: "Changed my mind" }),
    ).resolves.toEqual({ ok: true, next: "/sales/guest/view?order=000000042&cancel=requested" });
    expect(calls.at(-1)).toEqual({
      operation: "RequestGuestOrderCancel",
      variables: { input: { token: TOKEN, reason: "Changed my mind" } },
      token: null,
    });
  });

  it("sends nothing for an order this browser does not hold", async () => {
    await expect(
      requestGuestCancellation({ number: "000000042", reason: "Changed my mind" }),
    ).resolves.toEqual({ ok: false, reason: "expired" });
    await holdGuestOrder("000000041");
    await expect(
      requestGuestCancellation({ number: "000000042", reason: "Changed my mind" }),
    ).resolves.toEqual({ ok: false, reason: "expired" });
    expect(calls).toEqual([]);
  });

  it("refuses a reason that is not the store's, and a token sent by the browser", async () => {
    await holdGuestOrder("000000042");
    answers.OrderCancellationReasons = REASONS;
    await expect(
      requestGuestCancellation({ number: "000000042", reason: "Free text" }),
    ).resolves.toEqual({ ok: false, reason: "invalid", fields: ["reason"] });
    await expect(
      requestGuestCancellation({ number: "000000042", reason: "Changed my mind", token: "x" }),
    ).resolves.toMatchObject({ ok: false, reason: "invalid" });
    expect(calls.map((call) => call.operation)).toEqual(["OrderCancellationReasons"]);
  });

  it("says it could not ask when the store's reasons cannot be read", async () => {
    await holdGuestOrder("000000042");
    answers.OrderCancellationReasons = () => new Response("down", { status: 503 });
    await expect(
      requestGuestCancellation({ number: "000000042", reason: "Changed my mind" }),
    ).resolves.toEqual({ ok: false, reason: "unavailable" });
  });

  it("shows Magento's refusal in its own words", async () => {
    await holdGuestOrder("000000042");
    answers.OrderCancellationReasons = REASONS;
    answers.RequestGuestOrderCancel = () =>
      Response.json({
        data: {
          requestGuestOrderCancel: {
            error: "Order cancellation is not enabled for requested store.",
            errorV2: null,
            order: null,
          },
        },
      });
    await expect(
      requestGuestCancellation({ number: "000000042", reason: "Changed my mind" }),
    ).resolves.toEqual({
      ok: false,
      reason: "refused",
      message: "Order cancellation is not enabled for requested store.",
    });
  });
});

describe("the e-mail's cancellation link", () => {
  const LINK = { order_id: "NDI=", confirmation_key: "A".repeat(32), orderRef: TOKEN };
  const order =
    (state: "open" | "canceled" | "shipped" | "refunded" | "returned", id = "NDI=") =>
    () =>
      Response.json({
        data: {
          guestOrderByToken: magentoOrder("000000042", {
            id,
            available_actions: state === "open" ? ["CANCEL"] : [],
            credit_memos: state === "refunded" || state === "returned" ? [{ number: "1" }] : [],
            shipments:
              state === "shipped" || state === "returned" ? [{ number: "1", tracking: [] }] : [],
            items: [
              {
                id: "1",
                product_name: "Linen Wrap Dress",
                product_sku: "W-DRS-01",
                product_url_key: null,
                quantity_ordered: 1,
                quantity_canceled: state === "canceled" ? 1 : 0,
                selected_options: [],
                prices: null,
                product: null,
              },
            ],
          }),
        },
      });
  const confirmed = () =>
    Response.json({
      data: { confirmCancelOrder: { error: null, errorV2: null, order: { number: "000000042" } } },
    });
  const usedKey = graphqlError("graphql-input", "The order cancellation could not be confirmed.");
  const operations = () => calls.map((call) => call.operation);

  it("only reads the order when it is opened", async () => {
    answers.GuestCancellationOrder = order("open");
    await expect(
      readGuestCancellation(STORE(), { ...LINK, action: "cancel", utm_source: "mail" }),
    ).resolves.toEqual({ kind: "open", number: "000000042", link: LINK });
    expect(calls).toEqual([
      { operation: "GuestCancellationOrder", variables: { token: TOKEN }, token: null },
    ]);
  });

  it("says what Magento now has: canceled, or a link that no longer works", async () => {
    answers.GuestCancellationOrder = order("canceled");
    await expect(readGuestCancellation(STORE(), LINK)).resolves.toEqual({
      kind: "canceled",
      number: "000000042",
    });
    for (const answer of [
      order("shipped"),
      order("returned"),
      graphqlError("graphql-no-such-entity"),
      graphqlError("graphql-authorization"),
      // The token's order is not the order the ID names: its number would be another order's.
      order("open", "NDM="),
    ]) {
      answers.GuestCancellationOrder = answer;
      await expect(readGuestCancellation(STORE(), LINK)).resolves.toEqual({ kind: "invalid" });
    }
    answers.GuestCancellationOrder = () => new Response("down", { status: 503 });
    await expect(readGuestCancellation(STORE(), LINK)).rejects.toThrow();
  });

  it("asks Magento nothing for a link that is not whole", async () => {
    for (const broken of [
      {},
      { ...LINK, confirmation_key: "short" },
      { ...LINK, order_id: "42; drop" },
      { ...LINK, orderRef: ["a", "b"] },
      { ...LINK, orderRef: "x".repeat(1025) },
    ]) {
      await expect(readGuestCancellation(STORE(), broken)).resolves.toEqual({ kind: "invalid" });
      await expect(confirmGuestCancellation(broken)).resolves.toEqual({
        ok: false,
        reason: "refused",
      });
    }
    await expect(confirmGuestCancellation({ ...LINK, number: "1" })).resolves.toEqual({
      ok: false,
      reason: "refused",
    });
    expect(calls).toEqual([]);
  });

  it("cancels on the button, with the link's order ID and key", async () => {
    answers.GuestCancellationOrder = order("open");
    answers.ConfirmGuestOrderCancel = confirmed;
    await expect(confirmGuestCancellation(LINK)).resolves.toEqual({
      ok: true,
      number: "000000042",
    });
    expect(calls.at(-1)).toEqual({
      operation: "ConfirmGuestOrderCancel",
      variables: { input: { order_id: "NDI=", confirmation_key: "A".repeat(32) } },
      token: null,
    });
    expect(operations()).toEqual(["GuestCancellationOrder", "ConfirmGuestOrderCancel"]);
  });

  it("sends nothing for an order Magento no longer lets be canceled, or for another order's ID", async () => {
    answers.GuestCancellationOrder = order("shipped");
    await expect(confirmGuestCancellation(LINK)).resolves.toMatchObject({ reason: "refused" });
    answers.GuestCancellationOrder = order("open", "NDM=");
    await expect(confirmGuestCancellation(LINK)).resolves.toMatchObject({ reason: "refused" });
    expect(operations()).toEqual(["GuestCancellationOrder", "GuestCancellationOrder"]);
  });

  it("says the link no longer works when Magento refuses its key, or in its answer's words", async () => {
    answers.GuestCancellationOrder = order("open");
    answers.ConfirmGuestOrderCancel = usedKey;
    await expect(confirmGuestCancellation(LINK)).resolves.toEqual({ ok: false, reason: "refused" });
    answers.ConfirmGuestOrderCancel = () =>
      Response.json({
        data: { confirmCancelOrder: { error: "Not enabled.", errorV2: null, order: null } },
      });
    await expect(confirmGuestCancellation(LINK)).resolves.toEqual({ ok: false, reason: "refused" });
  });

  it("after a lost answer, the next press finds the order canceled and sends nothing again", async () => {
    answers.GuestCancellationOrder = order("open");
    answers.ConfirmGuestOrderCancel = () => {
      throw new TypeError("socket hang up");
    };
    await expect(confirmGuestCancellation(LINK)).resolves.toEqual({
      ok: false,
      reason: "unavailable",
    });
    calls.length = 0;
    // Magento had canceled it, and refunded a paid one.
    for (const state of ["canceled", "refunded"] as const) {
      answers.GuestCancellationOrder = order(state);
      await expect(confirmGuestCancellation(LINK)).resolves.toEqual({
        ok: true,
        number: "000000042",
      });
    }
    expect(operations()).toEqual(["GuestCancellationOrder", "GuestCancellationOrder"]);
  });

  it("sends nothing again while the first press may still be running in Magento", async () => {
    answers.GuestCancellationOrder = order("open");
    answers.ConfirmGuestOrderCancel = () => {
      throw new DOMException("timed out", "TimeoutError");
    };
    const unknown = { ok: false, reason: "unavailable" };
    await expect(confirmGuestCancellation(LINK)).resolves.toEqual(unknown);
    answers.ConfirmGuestOrderCancel = confirmed;
    await expect(confirmGuestCancellation(LINK)).resolves.toEqual(unknown);
    await expect(confirmGuestCancellation(LINK)).resolves.toEqual(unknown);
    expect(operations().filter((name) => name === "ConfirmGuestOrderCancel")).toHaveLength(1);
  });

  it("sends it again after an answer that canceled nothing, and never without Redis", async () => {
    answers.GuestCancellationOrder = order("open");
    answers.ConfirmGuestOrderCancel = () =>
      Response.json({ errors: [{ message: "Internal error" }] });
    await expect(confirmGuestCancellation(LINK)).resolves.toMatchObject({ reason: "unavailable" });
    kv.down = true;
    calls.length = 0;
    answers.ConfirmGuestOrderCancel = confirmed;
    await expect(confirmGuestCancellation(LINK)).resolves.toMatchObject({ reason: "unavailable" });
    expect(operations()).toEqual(["GuestCancellationOrder"]);
    kv.down = false;
    await expect(confirmGuestCancellation(LINK)).resolves.toEqual({
      ok: true,
      number: "000000042",
    });
  });

  it("says the same of a refunded order on the page and on the button", async () => {
    answers.GuestCancellationOrder = order("refunded");
    await expect(readGuestCancellation(STORE(), LINK)).resolves.toEqual({
      kind: "canceled",
      number: "000000042",
    });
    // Shipped, then returned and refunded: no cancellation.
    answers.GuestCancellationOrder = order("returned");
    await expect(readGuestCancellation(STORE(), LINK)).resolves.toEqual({ kind: "invalid" });
    await expect(confirmGuestCancellation(LINK)).resolves.toMatchObject({ reason: "refused" });
  });
});

describe("the confirmation's and the guest order page's reads", () => {
  it("reads a guest's order with the cookie's token, only for the cookie's number", async () => {
    await holdGuestOrder("000000042");
    answers.GuestOrderByToken = () =>
      Response.json({ data: { guestOrderByToken: magentoOrder("000000042") } });
    const read = await readConfirmation(STORE(), "000000042");
    expect(read).toMatchObject({
      kind: "order",
      order: {
        number: "000000042",
        firstName: "Anna",
        email: "anna.berg@example.com",
        paymentCode: "banktransfer",
        paymentInstructions: "Pay to North Loom",
        isVirtual: false,
      },
    });
    expect(calls).toEqual([
      { operation: "GuestOrderByToken", variables: { token: TOKEN }, token: null },
    ]);

    calls.length = 0;
    await expect(readConfirmation(STORE(), "000000041")).resolves.toEqual({ kind: "number" });
    await expect(readGuestOrderView(STORE(), "000000041")).resolves.toBeNull();
    expect(calls).toEqual([]);
  });

  it("shows only the number when Magento no longer finds the cookie's order", async () => {
    await holdGuestOrder("000000042");
    answers.GuestOrderByToken = graphqlError("graphql-no-such-entity");
    await expect(readConfirmation(STORE(), "000000042")).resolves.toEqual({ kind: "number" });
  });

  it("reads a signed-in customer's order by number with the session's token", async () => {
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    jar.set(
      "sf_session",
      await seal(
        "sf_session",
        { token: "customer-token", expiresAt, customerId: 7 },
        { secret: SECRET, expiresAt },
      ),
    );
    answers.CustomerOrderConfirmation = () =>
      Response.json({
        data: { customer: { orders: { items: [magentoOrder("000000043")] } } },
      });
    await expect(readConfirmation(STORE(), "000000043")).resolves.toMatchObject({
      kind: "order",
      order: { number: "000000043" },
    });
    expect(calls).toEqual([
      {
        operation: "CustomerOrderConfirmation",
        variables: { number: "000000043" },
        token: "customer-token",
      },
    ]);
  });
});
