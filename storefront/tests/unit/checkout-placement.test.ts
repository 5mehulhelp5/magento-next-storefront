import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  LOCK_TTL_MS,
  PlacementStoreUnavailable,
  UNKNOWN_LIMIT_MS,
  placeUnderLock,
  readPlacement,
  settlePlacement,
} = await import("@/lib/checkout/placement");
type Deps = import("@/lib/checkout/placement").PlacementDeps;
type PlaceAnswer = import("@/lib/checkout/placement").PlaceAnswer;

// Rule 16 of spec 00 (spec 06 section 5.2): `placeOrder` is sent only by the placement, under the
// cart's lock, only from no state or `failed`, only on the shopper's action, and never again while
// an earlier attempt's outcome is unknown; reading where a placement stands never sends it. Driven
// with an in-memory store (Redis's semantics: a lock taken only when free, expiring by itself) and
// a counted `placeOrder`.

type Entry = { value: string; until: number };

function memoryStore(clock: { now: number }, options: { down?: boolean } = {}) {
  const entries = new Map<string, Entry>();
  const live = (key: string) => {
    const entry = entries.get(key);
    if (entry && entry.until <= clock.now) entries.delete(key);
    return entries.get(key) ?? null;
  };
  const guard = () => {
    if (options.down) throw new PlacementStoreUnavailable("down");
  };
  return {
    entries,
    store: {
      read: async (key: string) => {
        guard();
        return live(key)?.value ?? null;
      },
      write: async (key: string, value: string, ttlMs: number) => {
        guard();
        entries.set(key, { value, until: clock.now + ttlMs });
      },
      withLock: async <T>(key: string, ttlMs: number, fn: () => Promise<T>) => {
        guard();
        if (live(key)) return { acquired: false as const };
        const token = { value: crypto.randomUUID(), until: clock.now + ttlMs };
        entries.set(key, token);
        try {
          return { acquired: true as const, result: await fn() };
        } finally {
          if (entries.get(key) === token) entries.delete(key);
        }
      },
    },
  };
}

function setup(options: { down?: boolean } = {}) {
  const clock = { now: Date.UTC(2026, 11, 20, 12) };
  const memory = memoryStore(clock, options);
  const deps: Deps = { store: memory.store, cart: "default:cart-1", now: () => clock.now };
  const sent: number[] = [];
  const placeOrder = (answer: PlaceAnswer | (() => Promise<PlaceAnswer>)) => () => {
    sent.push(clock.now);
    return typeof answer === "function" ? answer() : Promise.resolve(answer);
  };
  const ready = async () => null;
  return { clock, memory, deps, sent, placeOrder, ready };
}

const ORDER = { number: "000000101", token: "guest-token" };

describe("order placement (rule 16)", () => {
  it("sends placeOrder once and records the order", async () => {
    const { deps, sent, placeOrder, ready } = setup();
    const placement = await placeUnderLock(
      deps,
      ready,
      placeOrder({ kind: "placed", order: ORDER }),
    );
    expect(placement).toEqual({ kind: "placed", order: ORDER });
    expect(sent).toHaveLength(1);
    // Pressed again (a second tab, a reload that sent the form again): the order is found.
    const again = await placeUnderLock(deps, ready, placeOrder({ kind: "placed", order: ORDER }));
    expect(again).toEqual({ kind: "placed", order: ORDER });
    expect(sent).toHaveLength(1);
  });

  it("sends nothing for a second press while the first holds the lock (double click, two tabs)", async () => {
    const { deps, sent, placeOrder, ready } = setup();
    let finish: (answer: PlaceAnswer) => void = () => undefined;
    const first = placeUnderLock(
      deps,
      ready,
      placeOrder(() => new Promise<PlaceAnswer>((resolve) => (finish = resolve))),
    );
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const second = await placeUnderLock(deps, ready, placeOrder({ kind: "placed", order: ORDER }));
    expect(second).toEqual({ kind: "pending", state: "placing" });
    const status = await settlePlacement(
      deps,
      async () => ({ kind: "none" }),
      async () => true,
    );
    expect(status).toEqual({ kind: "pending", state: "placing" });
    finish({ kind: "placed", order: ORDER });
    expect(await first).toEqual({ kind: "placed", order: ORDER });
    expect(sent).toHaveLength(1);
  });

  it("never retries a placeOrder that got no answer, and never sends it while the outcome is unknown", async () => {
    const { deps, sent, placeOrder, ready } = setup();
    const lost = await placeUnderLock(
      deps,
      ready,
      placeOrder(() => Promise.reject(new Error("timeout"))),
    );
    expect(lost).toEqual({ kind: "pending", state: "unknown" });
    expect(sent).toHaveLength(1);
    // The shopper presses again: nothing is sent while the outcome is unknown.
    const again = await placeUnderLock(deps, ready, placeOrder({ kind: "placed", order: ORDER }));
    expect(again).toEqual({ kind: "pending", state: "unknown" });
    expect(sent).toHaveLength(1);
    // The page asks: Magento has the order (orderByCartId), so it is placed, without placeOrder.
    const settled = await settlePlacement(
      deps,
      async () => ({ kind: "placed", order: ORDER }),
      async () => true,
    );
    expect(settled).toEqual({ kind: "placed", order: ORDER });
    expect(sent).toHaveLength(1);
  });

  it("keeps an unknown outcome unknown until Magento's answer or the limit, then fails it", async () => {
    const { clock, deps, sent, placeOrder, ready } = setup();
    await placeUnderLock(deps, ready, placeOrder({ kind: "unknown" }));
    const notFound = async () => ({ kind: "none" }) as const;
    expect(await settlePlacement(deps, notFound, async () => true)).toEqual({
      kind: "pending",
      state: "unknown",
    });
    // Magento cannot be asked: still unknown.
    expect(
      await settlePlacement(
        deps,
        () => Promise.reject(new Error("down")),
        async () => true,
      ),
    ).toEqual({ kind: "pending", state: "unknown" });
    clock.now += UNKNOWN_LIMIT_MS;
    // The cart is gone (Magento closed it): not failed, the order may yet be found.
    expect(await settlePlacement(deps, notFound, async () => false)).toEqual({
      kind: "pending",
      state: "unknown",
    });
    expect(await settlePlacement(deps, notFound, async () => true)).toEqual({
      kind: "failed",
      message: null,
    });
    // Failed: the shopper may place it again, once.
    const retried = await placeUnderLock(deps, ready, placeOrder({ kind: "placed", order: ORDER }));
    expect(retried).toEqual({ kind: "placed", order: ORDER });
    expect(sent).toHaveLength(2);
  });

  it("lets the shopper try again after Magento refused the order, on the shopper's action only", async () => {
    const { deps, sent, placeOrder, ready } = setup();
    const refused = await placeUnderLock(
      deps,
      ready,
      placeOrder({ kind: "refused", message: "Linen Wrap Dress is no longer in stock." }),
    );
    expect(refused).toEqual({ kind: "failed", message: "Linen Wrap Dress is no longer in stock." });
    expect(await readPlacement(deps)).toEqual({ kind: "none" });
    expect(sent).toHaveLength(1);
    await placeUnderLock(deps, ready, placeOrder({ kind: "placed", order: ORDER }));
    expect(sent).toHaveLength(2);
  });

  it("reads a placing attempt whose lock expired as unknown, and sends nothing", async () => {
    const { clock, deps, memory, sent, placeOrder, ready } = setup();
    // An attempt that recorded `placing` and never finished (its function was stopped).
    memory.entries.set("checkout:placement:default:cart-1", {
      value: JSON.stringify({ state: "placing", at: clock.now }),
      until: clock.now + 1_000_000,
    });
    clock.now += LOCK_TTL_MS;
    expect(await placeUnderLock(deps, ready, placeOrder({ kind: "placed", order: ORDER }))).toEqual(
      { kind: "pending", state: "placing" },
    );
    expect(
      await settlePlacement(
        deps,
        async () => ({ kind: "none" }),
        async () => true,
      ),
    ).toEqual({ kind: "pending", state: "unknown" });
    expect(sent).toHaveLength(0);
  });

  it("tells the page that waits a refusal with Magento's words", async () => {
    const { deps, placeOrder, ready } = setup();
    await placeUnderLock(deps, ready, placeOrder({ kind: "refused", message: "No stock." }));
    expect(
      await settlePlacement(
        deps,
        async () => ({ kind: "none" }),
        async () => true,
      ),
    ).toEqual({ kind: "failed", message: "No stock." });
  });

  it("never turns an outcome written while it looked into unknown", async () => {
    const { clock, deps, memory } = setup();
    const state = "checkout:placement:default:cart-1";
    memory.entries.set(state, {
      value: JSON.stringify({ state: "placing", at: clock.now }),
      until: clock.now + 1_000_000,
    });
    // The attempt writes its refusal and lets go of the lock right after the status first read it.
    const read = memory.store.read;
    let first = true;
    const racing: Deps = {
      ...deps,
      store: {
        ...memory.store,
        read: async (key) => {
          const value = await read(key);
          if (key === state && first) {
            first = false;
            memory.entries.set(state, {
              value: JSON.stringify({ state: "failed", at: clock.now, message: "No stock." }),
              until: clock.now + 1_000_000,
            });
          }
          return value;
        },
      },
    };
    expect(
      await settlePlacement(
        racing,
        async () => ({ kind: "none" }),
        async () => true,
      ),
    ).toEqual({ kind: "failed", message: "No stock." });
    expect(JSON.parse(memory.entries.get(state)!.value)).toMatchObject({ state: "failed" });
  });

  it("reads an attempt still running its checks as placing, on a reload and in the status", async () => {
    const { deps, placeOrder } = setup();
    let release: () => void = () => undefined;
    const checking = new Promise<null>((resolve) => (release = () => resolve(null)));
    const attempt = placeUnderLock(
      deps,
      () => checking,
      placeOrder({ kind: "placed", order: ORDER }),
    );
    await vi.waitFor(async () =>
      expect(await readPlacement(deps)).toEqual({ kind: "pending", state: "placing" }),
    );
    expect(
      await settlePlacement(
        deps,
        async () => ({ kind: "none" }),
        async () => true,
      ),
    ).toEqual({ kind: "pending", state: "placing" });
    release();
    expect(await attempt).toEqual({ kind: "placed", order: ORDER });
    expect(await readPlacement(deps)).toEqual({ kind: "placed", order: ORDER });
  });

  it("sends nothing when a check before placement refuses", async () => {
    const { deps, sent, placeOrder } = setup();
    const placement = await placeUnderLock(
      deps,
      async () => "agreements",
      placeOrder({ kind: "placed", order: ORDER }),
    );
    expect(placement).toEqual({ kind: "refused", refusal: "agreements" });
    expect(sent).toHaveLength(0);
    expect(await readPlacement(deps)).toEqual({ kind: "none" });
  });

  it("refuses placement and sends nothing when Redis cannot be reached", async () => {
    const { deps, sent, placeOrder, ready } = setup({ down: true });
    expect(await placeUnderLock(deps, ready, placeOrder({ kind: "placed", order: ORDER }))).toEqual(
      { kind: "unavailable" },
    );
    expect(sent).toHaveLength(0);
  });
});
