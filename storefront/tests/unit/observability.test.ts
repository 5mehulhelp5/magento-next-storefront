import { inspect } from "node:util";

import { trace } from "@opentelemetry/api";
import type { Attributes, Span, Tracer } from "@opentelemetry/api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TypedDocumentString } from "@/lib/graphql/graphql";
import { magento } from "@/lib/magento/magento";
import type { MagentoOptions } from "@/lib/magento/magento";
import { logEvent, redact } from "@/lib/platform/log";
import { writeCartCookie } from "@/lib/session/cookies";
import { storeFromCode } from "@/lib/store/request";

// Spans and logs (spec 10, section 5; P7-5): one span per Magento call with a hash of its variables,
// and no e-mail address, token, cart ID or address in anything logged, whatever Magento answers.

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
  headers: async () => new Headers({ host: "shop.test:3000", "x-forwarded-for": "203.0.113.9" }),
}));
vi.mock("@/lib/platform/maintenance", () => ({ salesPaused: async () => false }));
vi.mock("@/lib/platform/bot-check", () => ({ isHuman: async () => true }));
vi.mock("@/lib/settings/server", () => ({
  getPaymentSettings: async () => ({ agreements: [], checkPayableTo: null, checkSendTo: null }),
}));
vi.mock("@/lib/store/server", async () => {
  const { ADDRESS_FORM } = await import("./support/address-form");
  return { getAddressForm: async () => ADDRESS_FORM };
});

const EMAIL = "anna.berg@example.com";
const CART = "Qw3rTy7uIoPasDfGhJkLzXcVbNm12345";
/** Shaped like Magento's customer token; put together here, so the secret scan sees none. */
const TOKEN = ["eyJraWQiOiIxIn0", "eyJ1aWQiOjQyfQ", "c2lnbmF0dXJl"].join(".");
const STREET = "24 Harbour Street";
const SECRETS = [EMAIL, encodeURIComponent(EMAIL), CART, TOKEN, STREET, "Berg"];
const WORDS = `Could not find ${EMAIL} in cart ${CART} at ${STREET}, Anna Berg (${TOKEN})`;

/** Everything written to the console, as Node.js prints it. */
let logged: string[];
let spans: { name: string; attributes: Attributes; ended: boolean }[];
let answer: () => Response | Promise<Response>;

const lines = () =>
  logged.flatMap((line) => {
    try {
      return [JSON.parse(line) as Record<string, unknown>];
    } catch {
      return [];
    }
  });

function expectNothingPersonal() {
  expect(logged.length).toBeGreaterThan(0);
  const all = logged.join("\n") + JSON.stringify(spans);
  for (const secret of SECRETS) expect(all).not.toContain(secret);
}

beforeEach(() => {
  jar.clear();
  logged = [];
  spans = [];
  for (const level of ["error", "warn", "info", "log"] as const) {
    vi.spyOn(console, level).mockImplementation((...values: unknown[]) => {
      logged.push(...values.map((value) => (typeof value === "string" ? value : inspect(value))));
    });
  }
  vi.stubEnv("VERCEL_TARGET_ENV", undefined);
  vi.stubEnv("CI", undefined);
  vi.stubEnv("STORE_CURRENCY", "USD");
  vi.stubEnv("STOREFRONT_ORIGIN", "http://shop.test:3000");
  vi.stubEnv("SESSION_SEAL_SECRET", "s".repeat(40));
  vi.stubEnv("MAGENTO_GRAPHQL_URL", "http://api.shop.test:8180/graphql");
  vi.stubEnv("ORIGIN_SECRET", "a".repeat(64));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => answer()),
  );
  const tracer = {
    startActiveSpan: (
      name: string,
      options: { attributes: Attributes },
      run: (span: Span) => unknown,
    ) => {
      const record = { name, attributes: { ...options.attributes }, ended: false };
      spans.push(record);
      const span = {
        isRecording: () => true,
        setAttribute: (key: string, value: string) => (record.attributes[key] = value),
        setStatus: () => undefined,
        end: () => (record.ended = true),
      };
      return run(span as unknown as Span);
    },
  } as unknown as Tracer;
  vi.spyOn(trace, "getTracer").mockReturnValue(tracer);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const document = (kind: "query" | "mutation") =>
  new TypedDocumentString<unknown, Record<string, unknown>>(`${kind} Probe { probe }`);
const call = (options: Partial<MagentoOptions> = {}, variables: Record<string, unknown> = {}) =>
  magento(document(options.method === "GET" ? "query" : "mutation"), variables, {
    store: storeFromCode("default"),
    method: "POST",
    retry: false,
    ...options,
  });

describe("the span of a Magento call", () => {
  it("names the operation and holds a hash of the variables, never the variables", async () => {
    answer = () =>
      Response.json({ data: { probe: 1 } }, { headers: { "X-Magento-Cache-Debug": "HIT" } });
    await call({ token: TOKEN }, { email: EMAIL, cartId: CART });
    await call({}, { email: EMAIL, cartId: CART });
    await call({}, { email: "someone@example.com", cartId: CART });
    expect(spans.map((span) => span.ended)).toEqual([true, true, true]);
    expect(spans[0]).toMatchObject({
      name: "magento Probe",
      attributes: {
        "graphql.operation.name": "Probe",
        "http.request.method": "POST",
        "http.response.status_code": 200,
        "magento.store": "default",
        "magento.cache": "hit",
        "magento.variables_hash": expect.stringMatching(/^[0-9a-f]{16}$/),
      },
    });
    const [first, second, third] = spans.map((span) => span.attributes["magento.variables_hash"]);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
    for (const secret of SECRETS) expect(JSON.stringify(spans)).not.toContain(secret);
  });

  it("ends with the error's type when the call fails", async () => {
    answer = () => new Response("down", { status: 503 });
    await expect(call()).rejects.toThrow();
    expect(spans[0]).toMatchObject({
      ended: true,
      attributes: { "error.type": "MagentoUnavailable", "http.response.status_code": 503 },
    });
  });
});

describe("a call Next.js never sent, or ended", () => {
  it.each(["HANGING_PROMISE_REJECTION", "DYNAMIC_SERVER_USAGE"])(
    "is neither logged nor an error of its span (%s)",
    async (digest) => {
      answer = () => Promise.reject(Object.assign(new Error("During prerendering"), { digest }));
      await expect(call()).rejects.toMatchObject({ name: "MagentoUnavailable" });
      expect(logged).toEqual([]);
      expect(spans[0]?.ended).toBe(true);
      expect(spans[0]?.attributes).not.toHaveProperty(["error.type"]);
      expect(spans[0]?.attributes).toMatchObject({ "magento.never_sent": true });
    },
  );
});

describe("no personal data in the logs", () => {
  const errors = [{ message: WORDS, extensions: { category: "graphql-input" }, path: ["probe"] }];
  const json = (status: number) => () => Response.json({ errors }, { status });

  it.each([
    ["a refusal", json(200), "MagentoGraphQLError"],
    ["a fault", json(500), "MagentoServerError"],
    ["a bad request", json(400), "MagentoBadRequest"],
    ["an expired token", json(401), "MagentoUnauthenticated"],
    ["a refused access", json(403), "MagentoForbidden"],
    ["an outage", () => new Response(WORDS, { status: 503 }), "MagentoUnavailable"],
    [
      "unreadable JSON",
      () => new Response(EMAIL, { headers: { "content-type": "application/json" } }),
      "MagentoUnavailable",
    ],
  ] as const)("%s is one line with its type, and prints without it", async (_, response, type) => {
    answer = response;
    const error = await call({ token: TOKEN }, { email: EMAIL, cartId: CART }).then(
      () => null,
      (reason: unknown) => reason,
    );
    expect(lines()).toEqual([
      expect.objectContaining({ event: "magento.error", type, operation: "Probe", method: "POST" }),
    ]);
    // As our own lines and Next.js print an error.
    console.error("failed", { error }, String(error), error);
    expectNothingPersonal();
  });

  it("alarms on a fault inside a 200, not on a refusal", async () => {
    const levelOf = async (body: unknown, method: "GET" | "POST" = "POST", status = 200) => {
      for (const level of ["warn", "error"] as const) vi.mocked(console[level]).mockClear();
      answer = () => Response.json(body, { status });
      await call({ method }).catch(() => null);
      return vi.mocked(console.error).mock.calls.length > 0 ? "error" : "warn";
    };
    const withCategory = (category?: string) => ({
      errors: [{ message: WORDS, ...(category && { extensions: { category } }) }],
    });
    expect(await levelOf(withCategory("graphql-input"))).toBe("warn");
    expect(await levelOf(withCategory("graphql-no-such-entity"), "GET")).toBe("warn");
    expect(await levelOf(withCategory("graphql-authorization"))).toBe("warn");
    expect(await levelOf(withCategory("graphql-authorization"), "GET")).toBe("error");
    expect(await levelOf(withCategory())).toBe("error");
    expect(await levelOf(withCategory("internal"))).toBe("error");
    expect(await levelOf({})).toBe("error");
    // A guest's lookup of an account's order, and edge's own 403 for a wrong origin secret.
    expect(await levelOf(withCategory("graphql-authorization"), "POST", 403)).toBe("warn");
    expect(await levelOf({}, "POST", 403)).toBe("error");
    for (const [status, level] of [
      [429, "warn"],
      [503, "error"],
    ] as const) {
      for (const name of ["warn", "error"] as const) vi.mocked(console[name]).mockClear();
      answer = () => new Response("", { status });
      await call().catch(() => null);
      expect(console[level]).toHaveBeenCalled();
      if (level === "warn") expect(console.error).not.toHaveBeenCalled();
    }
  });

  it("still gives the shopper Magento's words", async () => {
    answer = json(200);
    await expect(call()).rejects.toMatchObject({ errors: [{ message: WORDS }] });
  });

  it("logs the checkout's and the cart's failures without the visitor", async () => {
    const { setCheckoutShippingMethod, checkoutPlacementStatus } =
      await import("@/lib/checkout/action");
    const { addToCart, applyCoupon } = await import("@/lib/cart/action");
    const { sealCheckoutTab } = await import("@/lib/checkout/tab");
    await writeCartCookie({ cartId: CART, owner: "guest", store: "default" });
    const tab = await sealCheckoutTab({ cartId: CART, store: "default", customerId: null });
    for (const response of [json(200), json(500), json(400), json(403)]) {
      answer = response;
      await setCheckoutShippingMethod({ carrierCode: "flatrate", methodCode: "flatrate" });
      await checkoutPlacementStatus({ tab });
      await addToCart({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 });
      await applyCoupon({ code: "E2E10" });
    }
    expectNothingPersonal();
  });

  it.each([
    ["no answer", { kind: "unknown" }, "unknown", "error", false],
    ["a refusal", { kind: "refused", message: WORDS }, "failed", "warn", false],
    ["no answer, and Redis lost", { kind: "unknown" }, "unknown", "error", true],
  ] as const)(
    "logs a placement's states with the cart's hash: %s",
    async (_, answered, state, level, lost) => {
      const { placeUnderLock } = await import("@/lib/checkout/placement");
      let writes = 0;
      await placeUnderLock(
        {
          cart: `default:${CART}`,
          now: Date.now,
          store: {
            read: async () => null,
            write: async () => {
              writes += 1;
              if (lost && writes > 1) throw new Error("down");
            },
            withLock: async (_key, _ttl, fn) => ({ acquired: true, result: await fn() }),
          },
        },
        async () => null,
        async () => answered,
      );
      const cart = expect.stringMatching(/^[0-9a-f]{16}$/);
      expect(lines()).toEqual([
        { event: "order.placement", state: "placing", cart },
        { event: "order.placement", state, cart },
        ...(lost ? [{ event: "order.placement", state: "unrecorded", cart }] : []),
      ]);
      expect(console[level]).toHaveBeenCalled();
      if (level === "warn") expect(console.error).not.toHaveBeenCalled();
      expectNothingPersonal();
    },
  );
});

describe("logEvent", () => {
  it("replaces what looks personal and keeps what does not", () => {
    logEvent("info", "route.miss", {
      path: `/x/${encodeURIComponent(EMAIL)}/${CART}`,
      words: [`Bearer ${TOKEN}`, EMAIL],
      delivery: "5f0c9c1e-7c1a-4f0e-9a55-0d6d1d3b8a11",
      status: 404,
      absent: undefined,
    });
    expect(lines()).toEqual([
      {
        event: "route.miss",
        path: "/x/[email]/[id]",
        words: ["[token]", "[email]"],
        delivery: "5f0c9c1e-7c1a-4f0e-9a55-0d6d1d3b8a11",
        status: 404,
      },
    ]);
    for (const key of [
      "linen-wrap-dress-with-a-long-descriptive-name",
      "storefront_footer_columns_block_2026_autumn",
      "Donaudampfschifffahrtsgesellschaft",
    ]) {
      expect(redact(key)).toBe(key);
    }
  });
});
