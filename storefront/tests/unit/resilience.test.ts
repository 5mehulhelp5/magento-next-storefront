import { isDynamicServerError } from "next/dist/client/components/hooks-server-context";
import { isHangingPromiseRejectionError } from "next/dist/server/dynamic-rendering-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TypedDocumentString } from "@/lib/graphql/graphql";
import type * as Breaker from "@/lib/platform/circuit-breaker";
import type * as Maintenance from "@/lib/platform/maintenance";
import type { StoreContext } from "@/lib/store/request";

// The circuit breaker, the maintenance flag and its endpoint (spec 10, section 6; P7-7). Every test
// loads the modules anew, since their state is the process's.

const redis = vi.hoisted(() => ({ values: new Map<string, string>(), down: false, reads: 0 }));
vi.mock("@/lib/platform/redis", () => ({
  read: async (key: string) => {
    redis.reads += 1;
    if (redis.down) throw new Error("down");
    return redis.values.get(key) ?? null;
  },
  set: async (key: string, value: string) => {
    if (redis.down) throw new Error("down");
    redis.values.set(key, value);
  },
}));

const NOW = Date.UTC(2026, 11, 21, 12);
let breaker: typeof Breaker;
let maintenance: typeof Maintenance;

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  redis.values.clear();
  redis.down = false;
  redis.reads = 0;
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  breaker = await import("@/lib/platform/circuit-breaker");
  maintenance = await import("@/lib/platform/maintenance");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const fail = (times: number) => {
  for (let i = 0; i < times; i += 1) breaker.reportUnavailable();
};

describe("the circuit breaker", () => {
  it("opens after three failures in a row, and an answer closes it", () => {
    fail(2);
    expect(breaker.circuitOpen()).toBe(false);
    fail(1);
    expect(breaker.circuitOpen()).toBe(true);
    breaker.reportAnswer();
    expect(breaker.circuitOpen()).toBe(false);
    fail(2);
    expect(breaker.circuitOpen()).toBe(false);
  });

  it("lets calls through again after ten seconds, and one more failure opens it again", () => {
    fail(3);
    vi.advanceTimersByTime(breaker.OPEN_MS);
    vi.setSystemTime(NOW + breaker.OPEN_MS);
    expect(breaker.circuitOpen()).toBe(false);
    fail(1);
    expect(breaker.circuitOpen()).toBe(true);
  });

  it("stays tripped until an answer, however long the next failure takes to come", () => {
    fail(3);
    vi.setSystemTime(NOW + 10 * breaker.FAILURE_WINDOW_MS);
    expect(breaker.circuitOpen()).toBe(false);
    fail(1);
    expect(breaker.circuitOpen()).toBe(true);
  });

  it("does not add up failures that are far apart", () => {
    for (let i = 0; i < 5; i += 1) {
      vi.setSystemTime(NOW + i * (breaker.FAILURE_WINDOW_MS + 1));
      fail(1);
    }
    expect(breaker.circuitOpen()).toBe(false);
  });
});

describe("the Magento client's reports", () => {
  const store: StoreContext = { code: "default", currency: "USD" } as StoreContext;
  const document = (kind: "query" | "mutation") =>
    new TypedDocumentString<unknown, Record<string, unknown>>(`${kind} Probe { probe }`);
  let respond: () => Response;
  const call = async (method: "GET" | "POST", timeoutMs?: number) => {
    const { magento, MagentoError } = await import("@/lib/magento/magento");
    const kind = method === "GET" ? "query" : "mutation";
    return magento(document(kind), {}, { store, method, retry: false, timeoutMs }).catch(
      (error: unknown) => {
        if (error instanceof MagentoError) return null;
        throw error;
      },
    );
  };

  beforeEach(() => {
    vi.stubEnv("VERCEL_TARGET_ENV", undefined);
    vi.stubEnv("CI", undefined);
    vi.stubEnv("MAGENTO_GRAPHQL_URL", "http://api.shop.test:8180/graphql");
    vi.stubEnv("ORIGIN_SECRET", "a".repeat(64));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => respond()),
    );
  });

  it("counts unavailable POSTs, still sends with the circuit open, and closes on an answer", async () => {
    respond = () => new Response("down", { status: 503 });
    for (let i = 0; i < 3; i += 1) await call("POST");
    expect(breaker.circuitOpen()).toBe(true);
    respond = () => Response.json({ data: { probe: 1 } });
    expect(await call("POST")).toMatchObject({ data: { probe: 1 } });
    expect(breaker.circuitOpen()).toBe(false);
  });

  // #653: Next.js ends a call without sending it, with Magento healthy. The digests are Next.js's
  // own: an upgrade that renames one fails here.
  it.each([
    ["the end of a prerender", "HANGING_PROMISE_REJECTION", isHangingPromiseRejectionError],
    ["a refused static generation", "DYNAMIC_SERVER_USAGE", isDynamicServerError],
  ])("counts %s neither as an outage nor as an answer", async (_, digest, isNextError) => {
    const ended = Object.assign(new Error("Next.js did not send it"), { digest });
    expect(isNextError(ended)).toBe(true);
    const down = () => new Response("down", { status: 503 });
    // As it is thrown, and as the cause of another error.
    for (const error of [ended, new Error("wrapped", { cause: ended })]) {
      respond = () => {
        throw error;
      };
      for (let i = 0; i < 2 * breaker.FAILURES_TO_OPEN; i += 1) await call("POST");
      expect(breaker.circuitOpen()).toBe(false);
    }
    // No answer either: real failures on both sides of one add up.
    const ending = respond;
    respond = down;
    for (let i = 0; i < breaker.FAILURES_TO_OPEN - 1; i += 1) await call("POST");
    respond = ending;
    await call("POST");
    expect(breaker.circuitOpen()).toBe(false);
    respond = down;
    await call("POST");
    expect(breaker.circuitOpen()).toBe(true);
  });

  it.each([
    ["a network error", () => new TypeError("fetch failed", { cause: new Error("ECONNREFUSED") })],
    ["the usual timeout", () => new DOMException("timed out", "TimeoutError")],
    ["an aborted connection", () => new DOMException("aborted", "AbortError")],
  ])("still counts %s", async (_, error) => {
    respond = () => {
      throw error();
    };
    for (let i = 0; i < breaker.FAILURES_TO_OPEN; i += 1) await call("POST");
    expect(breaker.circuitOpen()).toBe(true);
  });

  it("does not count a 429, nor a timeout of a call given longer than usual", async () => {
    respond = () => new Response("slow down", { status: 429 });
    for (let i = 0; i < 4; i += 1) await call("POST");
    expect(breaker.circuitOpen()).toBe(false);
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort(new Error("timed out")));
    respond = () => {
      throw new Error("timed out");
    };
    for (let i = 0; i < 4; i += 1) await call("POST", 40_000);
    expect(breaker.circuitOpen()).toBe(false);
    for (let i = 0; i < 3; i += 1) await call("POST");
    expect(breaker.circuitOpen()).toBe(true);
  });

  it("takes a refusal as an answer", async () => {
    respond = () => new Response("down", { status: 503 });
    for (let i = 0; i < 2; i += 1) await call("POST");
    respond = () => Response.json({ errors: [{ message: "no" }] });
    await call("POST");
    respond = () => new Response("down", { status: 503 });
    await call("POST");
    expect(breaker.circuitOpen()).toBe(false);
  });

  it("leaves GET reads out, which Varnish may answer while Magento is down", async () => {
    respond = () => new Response("down", { status: 503 });
    for (let i = 0; i < 3; i += 1) await call("GET");
    expect(breaker.circuitOpen()).toBe(false);
    for (let i = 0; i < 3; i += 1) await call("POST");
    respond = () => Response.json({ data: { probe: 1 } });
    await call("GET");
    expect(breaker.circuitOpen()).toBe(true);
  });
});

describe("the maintenance flag", () => {
  it("pauses sales in checkout mode only", async () => {
    expect(await maintenance.salesPaused()).toBe(false);
    await maintenance.setMaintenance("checkout");
    expect(await maintenance.salesPaused()).toBe(true);
    await maintenance.setMaintenance("off");
    expect(await maintenance.salesPaused()).toBe(false);
  });

  it("is read once in 15 seconds, however many ask", async () => {
    await Promise.all([maintenance.salesPaused(), maintenance.salesPaused()]);
    redis.values.set("ops:maintenance", "checkout");
    expect(await maintenance.salesPaused()).toBe(false);
    expect(redis.reads).toBe(1);
    vi.setSystemTime(NOW + maintenance.MAINTENANCE_MEMO_MS);
    expect(await maintenance.salesPaused()).toBe(true);
    expect(redis.reads).toBe(2);
  });

  it("fails open without Redis, and with a value that is no mode", async () => {
    redis.down = true;
    expect(await maintenance.salesPaused()).toBe(false);
    redis.down = false;
    redis.values.set("ops:maintenance", "everything");
    vi.setSystemTime(NOW + maintenance.MAINTENANCE_MEMO_MS);
    expect(await maintenance.salesPaused()).toBe(false);
  });

  it("is paused by an open circuit too", async () => {
    fail(3);
    expect(await maintenance.salesPaused()).toBe(true);
  });
});

describe("POST /api/ops/maintenance", () => {
  const OPS = "o".repeat(40);
  const post = async (body: string, authorization: string | null = `Bearer ${OPS}`) => {
    const { POST } = await import("@/app/api/ops/maintenance/route");
    return POST(
      new Request("http://shop.test/api/ops/maintenance", {
        method: "POST",
        headers: authorization === null ? {} : { authorization },
        body,
      }),
    );
  };
  beforeEach(() => vi.stubEnv("OPS_TOKEN", OPS));

  it("answers 404 without OPS_TOKEN and 401 without the token", async () => {
    const body = JSON.stringify({ mode: "checkout" });
    expect((await post(body, null)).status).toBe(401);
    expect((await post(body, `Bearer ${"x".repeat(40)}`)).status).toBe(401);
    vi.stubEnv("OPS_TOKEN", "");
    expect((await post(body)).status).toBe(404);
    expect(redis.values.size).toBe(0);
  });

  it("switches the flag on and off", async () => {
    const on = await post(JSON.stringify({ mode: "checkout" }));
    expect(on.status).toBe(200);
    expect(on.headers.get("cache-control")).toBe("no-store");
    expect(await on.json()).toEqual({ ok: true, mode: "checkout" });
    expect(redis.values.get("ops:maintenance")).toBe("checkout");
    expect((await post(JSON.stringify({ mode: "off" }))).status).toBe(200);
    expect(redis.values.get("ops:maintenance")).toBe("off");
  });

  it.each(["", "{", "{}", '{"mode":"on"}', '{"mode":"off","extra":1}', "null"])(
    "refuses the body %j",
    async (body) => {
      expect((await post(body)).status).toBe(400);
      expect(redis.values.size).toBe(0);
    },
  );

  it("refuses a large body, and says when Redis cannot be reached", async () => {
    expect((await post(" ".repeat(2000))).status).toBe(413);
    redis.down = true;
    expect((await post(JSON.stringify({ mode: "checkout" }))).status).toBe(503);
  });
});
