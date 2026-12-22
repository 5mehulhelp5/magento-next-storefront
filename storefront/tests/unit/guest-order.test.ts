import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { findGuestOrder } from "@/lib/order/action";
import { readConfirmation, readGuestOrderView } from "@/lib/order/read";
import { seal, unseal } from "@/lib/session/seal";
import { storeFromHost } from "@/lib/store/request";

// Guest orders (P6-9; spec 06 section 7, spec 05 section 3), the lookup's Server Action and the
// reads called with no browser in front: the order is read only with the token the sealed
// `sf_guest_order` cookie holds, never one from the request; the lookup answers one `notFound`
// whichever detail is wrong.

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

type Call = { operation: string; variables: Record<string, unknown>; token: string | null };

const calls: Call[] = [];
let answers: Record<string, () => Response>;

function operationOf(query: string): string {
  return /(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? "";
}

beforeEach(() => {
  calls.length = 0;
  jar.clear();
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
