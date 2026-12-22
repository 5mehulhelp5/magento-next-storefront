import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  describeOperation,
  magento,
  MagentoBadRequest,
  MagentoForbidden,
  MagentoGraphQLError,
  MagentoServerError,
  MagentoUnauthenticated,
  MagentoUnavailable,
} from "@/lib/magento/magento";
import type { MagentoOptions } from "@/lib/magento/magento";
import { TypedDocumentString } from "@/lib/graphql/graphql";
import { storeFromCode } from "@/lib/store/request";
import type { StoreContext } from "@/lib/store/request";

const ENDPOINT = "http://api.shop.test:8180/graphql";
const ORIGIN_SECRET = "a1".repeat(32);
const QUERY_TEXT =
  "query Product($sku: String!) { products(filter: { sku: { eq: $sku } }) { total_count } }";
const MUTATION_TEXT =
  "mutation AddToCart($cartId: String!) { addProductsToCart(cartId: $cartId) { cart { id } } }";
// Stand-ins for documents written with graphql(); the client only reads their text.
const QUERY = new TypedDocumentString<
  { products: { total_count: number } },
  Record<string, unknown>
>(QUERY_TEXT);
const MUTATION = new TypedDocumentString<unknown, Record<string, unknown>>(MUTATION_TEXT);

type Call = { url: URL; init: RequestInit; headers: Headers };

let calls: Call[];
let answers: (() => Response | Promise<Response>)[];

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function html(status: number, body = "<html><body>Service Temporarily Unavailable</body></html>") {
  return new Response(body, { status, headers: { "content-type": "text/html" } });
}

function answer(...responses: (() => Response | Promise<Response>)[]) {
  answers.push(...responses);
}

function store(): StoreContext {
  return storeFromCode("default");
}

function get(overrides: Partial<MagentoOptions> = {}): MagentoOptions {
  return { store: store(), method: "GET", ...overrides };
}

function post(overrides: Partial<MagentoOptions> = {}): MagentoOptions {
  return { store: store(), method: "POST", ...overrides };
}

async function failure(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a rejection");
}

beforeEach(() => {
  calls = [];
  answers = [];
  vi.stubEnv("VERCEL_TARGET_ENV", undefined);
  vi.stubEnv("CI", undefined);
  vi.stubEnv("MAGENTO_GRAPHQL_URL", ENDPOINT);
  vi.stubEnv("ORIGIN_SECRET", ORIGIN_SECRET);
  vi.stubEnv("STORE_CURRENCY", "USD");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: new URL(url), init, headers: new Headers(init.headers) });
      const next = answers.shift();
      if (!next) throw new Error("no answer queued");
      return next();
    }),
  );
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(Math, "random").mockReturnValue(0);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("the store context", () => {
  it.each([
    ["undefined", undefined],
    ["null", null],
    ["an empty object", {}],
    ["a context without a currency", { code: "default" }],
    ["a context without a code", { currency: "USD" }],
  ])("throws without a StoreContext (%s) and sends nothing", async (_, value) => {
    const options = { method: "GET", store: value } as unknown as MagentoOptions;
    const error = await failure(magento(QUERY, {}, options));
    expect(error).toBeInstanceOf(TypeError);
    expect(error.message).toMatch(/requires a store context/);
    expect(calls).toHaveLength(0);
  });

  it("throws without options at all", async () => {
    const error = await failure(magento(QUERY, {}, undefined as unknown as MagentoOptions));
    expect(error).toBeInstanceOf(TypeError);
    expect(calls).toHaveLength(0);
  });

  it("sends the store and its currency on every request", async () => {
    answer(
      () => json(200, { data: { products: { total_count: 1 } } }),
      () => json(200, { data: { addProductsToCart: { cart: { id: "c" } } } }),
    );
    await magento(QUERY, { sku: "a" }, get());
    await magento(MUTATION, { cartId: "c" }, post());
    for (const call of calls) {
      expect(call.headers.get("Store")).toBe("default");
      expect(call.headers.get("Content-Currency")).toBe("USD");
      expect(call.headers.get("X-Origin-Secret")).toBe(ORIGIN_SECRET);
    }
  });

  it("sends no origin secret where none is configured (CI)", async () => {
    vi.stubEnv("CI", "true");
    vi.stubEnv("ORIGIN_SECRET", undefined);
    answer(() => json(200, { data: { products: { total_count: 1 } } }));
    await magento(QUERY, { sku: "a" }, get());
    expect(calls[0]?.headers.has("X-Origin-Secret")).toBe(false);
  });
});

describe("the Authorization header", () => {
  it("is never sent without a token", async () => {
    answer(
      () => json(200, { data: { products: { total_count: 1 } } }),
      () => json(200, { data: { addProductsToCart: { cart: { id: "c" } } } }),
      () => json(200, { data: { addProductsToCart: { cart: { id: "c" } } } }),
    );
    await magento(QUERY, { sku: "a" }, get());
    await magento(MUTATION, { cartId: "c" }, post());
    await magento(MUTATION, { cartId: "c" }, post({ token: "" }));
    expect(calls).toHaveLength(3);
    for (const call of calls) expect(call.headers.has("Authorization")).toBe(false);
  });

  it("carries the token as a bearer token on a POST", async () => {
    answer(() => json(200, { data: { addProductsToCart: { cart: { id: "c" } } } }));
    await magento(MUTATION, { cartId: "c" }, post({ token: "tok123" }));
    expect(calls[0]?.headers.get("Authorization")).toBe("Bearer tok123");
  });

  it("refuses a document codegen has not generated, sending nothing", async () => {
    const stale = {} as unknown as typeof QUERY;
    const error = await failure(magento(stale, {}, get()));
    expect(error).toBeInstanceOf(TypeError);
    expect(error.message).toContain("pnpm codegen");
    expect(calls).toHaveLength(0);
  });

  it("refuses a token or browser context on a GET", async () => {
    expect(await failure(magento(QUERY, {}, get({ token: "tok" })))).toBeInstanceOf(TypeError);
    expect(await failure(magento(QUERY, {}, get({ browser: { userAgent: "x" } })))).toBeInstanceOf(
      TypeError,
    );
    expect(await failure(magento(QUERY, {}, get({ acceptPartial: true })))).toBeInstanceOf(
      TypeError,
    );
    expect(calls).toHaveLength(0);
  });

  it("refuses a token with a line break before sending", async () => {
    const error = await failure(magento(MUTATION, {}, post({ token: "a\r\nX-Evil: 1" })));
    expect(error).toBeInstanceOf(TypeError);
    expect(calls).toHaveLength(0);
  });
});

describe("requests", () => {
  it("sends a GET with the document, variables and operation name in the URL", async () => {
    answer(() => json(200, { data: { products: { total_count: 1 } } }));
    const result = await magento(QUERY, { sku: "a" }, get());
    expect(result).toEqual({ data: { products: { total_count: 1 } }, errors: [] });
    const call = calls[0]!;
    expect(call.init.method).toBe("GET");
    expect(call.init.body).toBeUndefined();
    expect(call.init.redirect).toBe("manual");
    expect(call.url.origin + call.url.pathname).toBe(ENDPOINT);
    expect(call.url.searchParams.get("query")).toBe(QUERY_TEXT);
    expect(call.url.searchParams.get("variables")).toBe('{"sku":"a"}');
    expect(call.url.searchParams.get("operationName")).toBe("Product");
  });

  it("sends a POST with a JSON body and forwards the browser context", async () => {
    answer(() => json(200, { data: { addProductsToCart: { cart: { id: "c" } } } }));
    await magento(
      MUTATION,
      { cartId: "c" },
      post({ browser: { userAgent: "Mozilla/5.0", ip: "203.0.113.7" } }),
    );
    const call = calls[0]!;
    expect(call.init.method).toBe("POST");
    expect(call.headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(call.init.body as string)).toEqual({
      query: MUTATION_TEXT,
      variables: { cartId: "c" },
      operationName: "AddToCart",
    });
    expect(call.headers.get("User-Agent")).toBe("Mozilla/5.0");
    expect(call.headers.get("X-Forwarded-For")).toBe("203.0.113.7");
  });

  it("forwards no browser context unless given", async () => {
    answer(() => json(200, { data: { addProductsToCart: { cart: { id: "c" } } } }));
    await magento(MUTATION, { cartId: "c" }, post());
    expect(calls[0]?.headers.has("X-Forwarded-For")).toBe(false);
  });
});

describe("error classification", () => {
  it("names the timeout as the cause when it ends the wait before the retry", async () => {
    // Math.random is 0, so the wait is 100 ms, past the 30 ms timeout.
    answer(() => html(503));
    const error = await failure(magento(QUERY, {}, get({ timeoutMs: 30 })));
    expect(error).toBeInstanceOf(MagentoUnavailable);
    expect(error.message).toBe("Magento request timed out");
    expect((error.cause as Error).name).toBe("TimeoutError");
  });

  it("classifies a 503 HTML page (maintenance mode) as MagentoUnavailable", async () => {
    answer(
      () => html(503),
      () => html(503),
    );
    const error = await failure(magento(QUERY, {}, get()));
    expect(error).toBeInstanceOf(MagentoUnavailable);
    expect((error as MagentoUnavailable).status).toBe(503);
    expect((error as MagentoUnavailable).operation).toBe("Product");
  });

  it.each([502, 504, 520])("classifies %i as MagentoUnavailable", async (status) => {
    answer(() => html(status));
    expect(await failure(magento(MUTATION, {}, post()))).toBeInstanceOf(MagentoUnavailable);
  });

  it("classifies a 500 without JSON (developer mode) as MagentoUnavailable", async () => {
    answer(() => new Response("Exception printing is disabled", { status: 500 }));
    expect(await failure(magento(MUTATION, {}, post()))).toBeInstanceOf(MagentoUnavailable);
  });

  it("classifies a 500 with a GraphQL body as MagentoServerError and logs it", async () => {
    answer(() => json(500, { errors: [{ message: "Internal server error" }] }));
    const error = await failure(magento(QUERY, {}, get()));
    expect(error).toBeInstanceOf(MagentoServerError);
    expect((error as MagentoServerError).errors[0]?.message).toBe("Internal server error");
    expect(console.error).toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });

  it("classifies a network failure as MagentoUnavailable", async () => {
    answer(
      () => Promise.reject(new TypeError("fetch failed")),
      () => Promise.reject(new TypeError("fetch failed")),
    );
    expect(await failure(magento(QUERY, {}, get()))).toBeInstanceOf(MagentoUnavailable);
  });

  it("classifies 401 as MagentoUnauthenticated, whatever the body", async () => {
    answer(() =>
      json(401, {
        errors: [
          {
            message: "The current customer isn't authorized.",
            extensions: { category: "graphql-authorization" },
          },
        ],
      }),
    );
    const error = await failure(magento(MUTATION, {}, post({ token: "expired" })));
    expect(error).toBeInstanceOf(MagentoUnauthenticated);
    expect((error as MagentoUnauthenticated).status).toBe(401);
  });

  it("classifies 403 (edge refusing the origin secret) as MagentoForbidden", async () => {
    answer(() => html(403, "Forbidden"));
    const error = await failure(magento(QUERY, {}, get()));
    expect(error).toBeInstanceOf(MagentoForbidden);
    expect((error as MagentoForbidden).errors).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it("keeps the errors of Magento's own 403, a graphql-authorization answer", async () => {
    answer(() =>
      json(403, {
        errors: [
          {
            message: "Please login to view the order.",
            extensions: { category: "graphql-authorization" },
          },
        ],
      }),
    );
    const error = await failure(magento(QUERY, {}, post()));
    expect(error).toBeInstanceOf(MagentoForbidden);
    expect((error as MagentoForbidden).errors).toEqual([
      { message: "Please login to view the order.", category: "graphql-authorization" },
    ]);
    // Magento's text can hold a shopper's details: it is in neither the message nor the log.
    expect(String(error)).toBe("MagentoForbidden: Magento answered 403");
    expect(console.error).not.toHaveBeenCalled();
  });

  it("classifies a 403 with an empty or unreadable body as MagentoForbidden, with no errors", async () => {
    for (const response of [
      () => new Response(null, { status: 403 }),
      () => new Response("", { status: 403, headers: { "content-type": "application/json" } }),
      () => new Response("{", { status: 403, headers: { "content-type": "application/json" } }),
      () => json(403, { message: "Forbidden" }),
    ]) {
      answer(response);
      const error = await failure(magento(QUERY, {}, get()));
      expect(error).toBeInstanceOf(MagentoForbidden);
      expect((error as MagentoForbidden).errors).toEqual([]);
    }
  });

  it("classifies 400 as MagentoBadRequest and logs it", async () => {
    answer(() =>
      json(400, {
        errors: [{ message: 'Syntax Error: Expected Name, found "}".', extensions: {} }],
      }),
    );
    const error = await failure(magento(QUERY, {}, get()));
    expect(error).toBeInstanceOf(MagentoBadRequest);
    expect((error as MagentoBadRequest).errors[0]?.message).toMatch(/Syntax Error/);
    expect(console.error).toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });

  it("classifies a 400 HTML page as MagentoBadRequest", async () => {
    answer(() => html(400, "Bad Request"));
    expect(await failure(magento(QUERY, {}, get()))).toBeInstanceOf(MagentoBadRequest);
  });

  it("classifies a redirect as MagentoUnavailable without following it", async () => {
    answer(() => new Response(null, { status: 301, headers: { location: "https://elsewhere/" } }));
    expect(await failure(magento(MUTATION, {}, post()))).toBeInstanceOf(MagentoUnavailable);
    expect(calls).toHaveLength(1);
  });

  it("classifies 200 HTML as MagentoUnavailable", async () => {
    answer(() => html(200, "<html></html>"));
    expect(await failure(magento(MUTATION, {}, post()))).toBeInstanceOf(MagentoUnavailable);
  });

  it("reports a timeout while reading the body as a timeout", async () => {
    answer(() => {
      const signal = calls[0]!.init.signal!;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"data":'));
          signal.addEventListener("abort", () => controller.error(signal.reason));
        },
      });
      return new Response(body, { status: 200, headers: { "content-type": "application/json" } });
    });
    const error = await failure(magento(MUTATION, {}, post({ timeoutMs: 20 })));
    expect(error).toBeInstanceOf(MagentoUnavailable);
    expect(error.message).toMatch(/timed out while reading/);
  });

  it("classifies 200 with unreadable JSON as MagentoUnavailable", async () => {
    answer(
      () => new Response("{", { status: 200, headers: { "content-type": "application/json" } }),
    );
    expect(await failure(magento(MUTATION, {}, post()))).toBeInstanceOf(MagentoUnavailable);
  });

  it("classifies 200 with errors and no data as MagentoGraphQLError with categories", async () => {
    answer(() =>
      json(200, {
        errors: [
          {
            message: "Please correct the target currency",
            extensions: { category: "graphql-input" },
          },
        ],
        data: null,
      }),
    );
    const error = await failure(magento(QUERY, {}, get()));
    expect(error).toBeInstanceOf(MagentoGraphQLError);
    expect((error as MagentoGraphQLError).categories).toEqual(["graphql-input"]);
    expect(calls).toHaveLength(1);
  });

  it("treats data whose fields are all null as no usable data", async () => {
    answer(() =>
      json(200, {
        errors: [
          { message: "The cart isn't active.", extensions: { category: "graphql-no-such-entity" } },
        ],
        data: { addProductsToCart: null },
      }),
    );
    const error = await failure(magento(MUTATION, {}, post()));
    expect(error).toBeInstanceOf(MagentoGraphQLError);
  });

  it("classifies 200 without errors or data as MagentoGraphQLError", async () => {
    answer(
      () => json(200, {}),
      () => json(200, { data: null }),
      () => json(200, { data: [] }),
    );
    for (let i = 0; i < 3; i += 1) {
      expect(await failure(magento(QUERY, {}, get()))).toBeInstanceOf(MagentoGraphQLError);
    }
  });

  it("returns null fields without errors as data (route and cmsPage for an unknown key)", async () => {
    answer(() => json(200, { data: { route: null } }));
    const result = await magento(QUERY, { url: "no-such-page" }, get());
    expect(result).toEqual({ data: { route: null }, errors: [] });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("treats partial data on a read as an error, so it is never cached", async () => {
    answer(() =>
      json(200, {
        errors: [
          { message: "Price is unavailable", path: ["products", "items", 0, "price_range"] },
        ],
        data: { products: { total_count: 2 } },
      }),
    );
    const error = await failure(magento(QUERY, {}, get()));
    expect(error).toBeInstanceOf(MagentoGraphQLError);
    expect(error.message).toMatch(/^Partial data/);
    expect((error as MagentoGraphQLError).errors[0]?.path).toEqual([
      "products",
      "items",
      0,
      "price_range",
    ]);
  });

  it("treats partial data on a POST query as an error by default (cached price and stock)", async () => {
    answer(() => json(200, { errors: [{ message: "x" }], data: { products: { total_count: 2 } } }));
    expect(await failure(magento(QUERY, {}, post()))).toBeInstanceOf(MagentoGraphQLError);
  });

  it("returns partial data on a POST query that accepts it (the cart)", async () => {
    answer(() =>
      json(200, {
        errors: [{ message: 'Could not find a product with SKU "x"', path: ["cart", "items", 1] }],
        data: { cart: { items: [{ uid: "a" }, null] } },
      }),
    );
    const result = await magento(QUERY, {}, post({ acceptPartial: true }));
    expect(result.data).toEqual({ cart: { items: [{ uid: "a" }, null] } });
    expect(result.errors).toHaveLength(1);
  });

  it("throws on partial data for a mutation that refuses it", async () => {
    answer(() =>
      json(200, { errors: [{ message: "x" }], data: { addProductsToCart: { cart: {} } } }),
    );
    expect(await failure(magento(MUTATION, {}, post({ acceptPartial: false })))).toBeInstanceOf(
      MagentoGraphQLError,
    );
  });

  it("returns partial data on a mutation with the errors as user errors", async () => {
    answer(() =>
      json(200, {
        errors: [
          {
            message: "The requested qty is not available",
            extensions: { category: "graphql-input", code: "INSUFFICIENT_STOCK" },
          },
        ],
        data: { addProductsToCart: { cart: { id: "c" } } },
      }),
    );
    const result = await magento(MUTATION, { cartId: "c" }, post());
    expect(result.data).toEqual({ addProductsToCart: { cart: { id: "c" } } });
    expect(result.errors).toEqual([
      {
        message: "The requested qty is not available",
        category: "graphql-input",
        code: "INSUFFICIENT_STOCK",
      },
    ]);
  });
});

describe("retries", () => {
  it("retries a GET read once on MagentoUnavailable", async () => {
    answer(
      () => html(503),
      () => json(200, { data: { products: { total_count: 1 } } }),
    );
    const result = await magento(QUERY, {}, get());
    expect(result.data).toEqual({ products: { total_count: 1 } });
    expect(calls).toHaveLength(2);
  });

  it("retries a GET read only once", async () => {
    answer(
      () => html(503),
      () => html(503),
      () => json(200, { data: { products: { total_count: 1 } } }),
    );
    expect(await failure(magento(QUERY, {}, get()))).toBeInstanceOf(MagentoUnavailable);
    expect(calls).toHaveLength(2);
  });

  it("does not retry when the caller says so (the proxy's route call)", async () => {
    answer(() => html(503));
    expect(await failure(magento(QUERY, {}, get({ retry: false })))).toBeInstanceOf(
      MagentoUnavailable,
    );
    expect(calls).toHaveLength(1);
  });

  it("never retries a POST", async () => {
    answer(() => html(503));
    expect(await failure(magento(MUTATION, {}, post()))).toBeInstanceOf(MagentoUnavailable);
    expect(calls).toHaveLength(1);
  });

  it("does not retry a 429", async () => {
    answer(() => html(429, "Too Many Requests"));
    const error = await failure(magento(QUERY, {}, get()));
    expect(error).toBeInstanceOf(MagentoUnavailable);
    expect((error as MagentoUnavailable).status).toBe(429);
    expect(calls).toHaveLength(1);
  });

  it("does not retry other failures", async () => {
    answer(() => json(200, { errors: [{ message: "x" }] }));
    expect(await failure(magento(QUERY, {}, get()))).toBeInstanceOf(MagentoGraphQLError);
    expect(calls).toHaveLength(1);
  });

  it("does not retry once the timeout has passed", async () => {
    answer(
      () =>
        new Promise<Response>((_, reject) => {
          const signal = calls[0]!.init.signal!;
          signal.addEventListener("abort", () => reject(signal.reason));
        }),
    );
    const error = await failure(magento(QUERY, {}, get({ timeoutMs: 20 })));
    expect(error).toBeInstanceOf(MagentoUnavailable);
    expect(calls).toHaveLength(1);
  });
});

describe("the GET semaphore", () => {
  it("runs at most 8 GET reads at once and does not limit POSTs", async () => {
    const pending: ((response: Response) => void)[] = [];
    const held = () => new Promise<Response>((resolve) => pending.push(resolve));
    for (let i = 0; i < 12; i += 1) answer(held);
    const reads = Array.from({ length: 10 }, () => magento(QUERY, {}, get()));
    const writes = Array.from({ length: 2 }, () => magento(MUTATION, {}, post()));
    await vi.waitFor(() => expect(calls).toHaveLength(10));
    expect(calls.filter((c) => c.init.method === "GET")).toHaveLength(8);
    expect(calls.filter((c) => c.init.method === "POST")).toHaveLength(2);

    for (const resolve of pending.splice(0)) {
      resolve(json(200, { data: { products: { total_count: 1 } } }));
    }
    await vi.waitFor(() => expect(calls).toHaveLength(12));
    for (const resolve of pending.splice(0)) {
      resolve(json(200, { data: { products: { total_count: 1 } } }));
    }
    await Promise.all([...reads, ...writes].map((p) => p.catch(() => undefined)));
  });

  it("counts the wait for a slot against the timeout", async () => {
    const pending: ((response: Response) => void)[] = [];
    for (let i = 0; i < 8; i += 1) {
      answer(() => new Promise<Response>((resolve) => pending.push(resolve)));
    }
    const holders = Array.from({ length: 8 }, () => magento(QUERY, {}, get()));
    await vi.waitFor(() => expect(calls).toHaveLength(8));

    const error = await failure(magento(QUERY, {}, get({ timeoutMs: 20, retry: false })));
    expect(error).toBeInstanceOf(MagentoUnavailable);
    expect(calls).toHaveLength(8);

    for (const resolve of pending) resolve(json(200, { data: { products: { total_count: 1 } } }));
    await Promise.all(holders);
    // The timed-out waiter gave up its place: a new read gets a slot at once.
    answer(() => json(200, { data: { products: { total_count: 1 } } }));
    await magento(QUERY, {}, get());
  });
});

describe("describeOperation", () => {
  it.each([
    ["query Product { a }", "query", "Product"],
    ["mutation AddToCart($x: Int) { a }", "mutation", "AddToCart"],
    ["{ a }", "query", "anonymous"],
    ["# mutation Hidden\nquery Visible { a }", "query", "Visible"],
    [
      'fragment F on Cart { mutation: id note(text: "query X") }\nmutation Place { a }',
      "mutation",
      "Place",
    ],
    ['query Q { a(text: """mutation {""") }', "query", "Q"],
    ["query { mutation }", "query", "anonymous"],
    ["fragment F on Cart { id }\n{ cart { ...F } }", "query", "anonymous"],
  ])("reads %j as %s %s", (document, kind, name) => {
    expect(describeOperation(document)).toEqual({ kind, name });
  });

  it("reads the first of several operations, and a document that does not parse as anonymous", () => {
    expect(describeOperation("query A { a }\nmutation B { b }")).toEqual({
      kind: "query",
      name: "A",
    });
    expect(describeOperation("subscription Live { a }")).toEqual({
      kind: "subscription",
      name: "Live",
    });
    expect(describeOperation("mutation Broken {")).toEqual({ kind: "query", name: "anonymous" });
    expect(describeOperation("")).toEqual({ kind: "query", name: "anonymous" });
  });

  it("parses a document once", () => {
    const document = "mutation Once { a }";
    expect(describeOperation(document)).toBe(describeOperation(document));
  });
});
