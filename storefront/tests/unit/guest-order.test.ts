import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET, HEAD } from "@/app/[store]/(shop)/sales/guest/cancel/route";
import { findGuestOrder, requestGuestCancellation } from "@/lib/order/action";
import { readConfirmation, readGuestOrderView } from "@/lib/order/read";
import { readCanceledOrder } from "@/lib/session/outcome";
import { seal, unseal } from "@/lib/session/seal";
import { storeFromHost } from "@/lib/store/request";

// Guest orders (P6-9; spec 06 section 7, spec 05 section 3), each Server Action and the e-mail
// link's route handler called with no browser in front: the order is read and changed only with the
// token the sealed `sf_guest_order` cookie holds, never one from the request; the lookup answers
// one `notFound` whichever detail is wrong; the link acts only with Magento's own key.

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

const graphqlError =
  (category: string, message = "refused") =>
  () =>
    Response.json({ errors: [{ message, extensions: { category } }], data: null });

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

  it("answers one notFound for a wrong detail and for an order of an account, and keeps no cookie", async () => {
    for (const category of ["graphql-no-such-entity", "graphql-authorization"]) {
      answers.GuestOrderLookup = graphqlError(category);
      await expect(findGuestOrder(details)).resolves.toEqual({ ok: false, reason: "notFound" });
    }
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

  it("says the request could not be sent when the store's reasons cannot be read", async () => {
    await holdGuestOrder("000000042");
    answers.OrderCancellationReasons = () => new Response("down", { status: 503 });
    await expect(
      requestGuestCancellation({ number: "000000042", reason: "Changed my mind" }),
    ).resolves.toEqual({ ok: false, reason: "unavailable" });
    expect(calls.map((call) => call.operation)).toEqual(["OrderCancellationReasons"]);
  });

  it("goes back to the lookup when Magento no longer finds the cookie's order", async () => {
    await holdGuestOrder("000000042");
    answers.OrderCancellationReasons = REASONS;
    answers.RequestGuestOrderCancel = graphqlError("graphql-no-such-entity");
    await expect(
      requestGuestCancellation({ number: "000000042", reason: "Changed my mind" }),
    ).resolves.toEqual({ ok: false, reason: "expired" });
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
  const KEY = "A".repeat(32);
  const link = (extra = "") =>
    `order_id=NDI%3D&confirmation_key=${KEY}&orderRef=${encodeURIComponent(TOKEN)}&action=cancel${extra}`;

  async function open(query: string) {
    const response = await GET(
      new NextRequest(`http://shop.test:3000/default/sales/guest/view/?${query}`),
    );
    const location = response.headers.get("location");
    return {
      status: response.status,
      path: location?.split("?")[0],
      query: Object.fromEntries(new URLSearchParams(location?.split("?")[1])),
    };
  }

  it("confirms the cancellation with the link's order ID and key, then says so on the guest order page", async () => {
    answers.ConfirmGuestOrderCancel = () =>
      Response.json({
        data: {
          confirmCancelOrder: { error: null, errorV2: null, order: { number: "000000042" } },
        },
      });
    const answer = await open(link());
    expect(answer).toMatchObject({
      status: 303,
      path: "/sales/guest/view",
      query: { cancel: "done", order: "000000042" },
    });
    // A sealed proof of the canceled order's number, never Magento's order token.
    expect(JSON.stringify(answer.query)).not.toContain(TOKEN);
    await expect(readCanceledOrder(answer.query.proof!)).resolves.toBe("000000042");
    await expect(readCanceledOrder(`${answer.query.proof!.slice(0, -2)}xx`)).resolves.toBeNull();
    expect(calls).toEqual([
      {
        operation: "ConfirmGuestOrderCancel",
        variables: { input: { order_id: "NDI=", confirmation_key: KEY } },
        token: null,
      },
    ]);
  });

  it("reads a used key as done when Magento says the order is canceled", async () => {
    answers.ConfirmGuestOrderCancel = graphqlError(
      "graphql-input",
      "The order cancellation could not be confirmed.",
    );
    answers.GuestOrderByToken = () =>
      Response.json({
        data: {
          guestOrderByToken: magentoOrder("000000042", {
            status: "Canceled",
            items: [
              {
                id: "1",
                product_name: "Linen Wrap Dress",
                product_sku: "W-DRS-01",
                product_url_key: null,
                quantity_ordered: 1,
                quantity_canceled: 1,
                selected_options: [],
                prices: null,
                product: null,
              },
            ],
          }),
        },
      });
    await expect(open(link())).resolves.toMatchObject({ query: { cancel: "done" } });
    expect(calls.map((call) => call.operation)).toEqual([
      "ConfirmGuestOrderCancel",
      "GuestOrderByToken",
    ]);
    expect(calls[1]?.variables).toEqual({ token: TOKEN });
  });

  it("says the link no longer works when Magento refused it and the order stands", async () => {
    answers.ConfirmGuestOrderCancel = () =>
      Response.json({
        data: {
          confirmCancelOrder: {
            error: "Order cancellation is not enabled for requested store.",
            errorV2: null,
            order: null,
          },
        },
      });
    answers.GuestOrderByToken = () =>
      Response.json({ data: { guestOrderByToken: magentoOrder("000000042") } });
    await expect(open(link())).resolves.toEqual({
      status: 303,
      path: "/sales/guest/view",
      query: { cancel: "refused" },
    });
  });

  it("says the cancellation could not be confirmed when Magento cannot answer", async () => {
    answers.ConfirmGuestOrderCancel = () => new Response("down", { status: 503 });
    await expect(open(link())).resolves.toMatchObject({ query: { cancel: "failed" } });
  });

  it("asks Magento nothing for a malformed link, or for HEAD", async () => {
    await expect(open(link().replace(KEY, "short"))).resolves.toMatchObject({
      query: { cancel: "refused" },
    });
    await expect(open(link().replace("action=cancel", "action=view"))).resolves.toMatchObject({
      query: { cancel: "refused" },
    });
    await expect(open(link().replace(/orderRef=[^&]*&/, ""))).resolves.toMatchObject({
      query: { cancel: "refused" },
    });
    await expect(HEAD().then((response) => response.headers.get("location"))).resolves.toBe(
      "/sales/guest/view?cancel=refused",
    );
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
