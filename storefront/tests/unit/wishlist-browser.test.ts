import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A guest's wishlist in the browser's local storage (P5-7, D-165): what it keeps, what it reads
// back from a value it did not write, and the merge at sign-in, which empties it only once Magento
// took it.

const mergeGuestWishlist = vi.hoisted(() => vi.fn());
vi.mock("@/lib/wishlist/action", () => ({ mergeGuestWishlist }));

const { addGuestSku, mergeGuestWishlistNow, readGuestWishlist, removeGuestSku } =
  await import("@/lib/wishlist/browser");

const storage = new Map<string, string>();

beforeEach(() => {
  storage.clear();
  mergeGuestWishlist.mockReset();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/**
 * The Web Locks API as browsers grant one lock: each request runs after the one before ends, and
 * one whose signal aborts before its turn leaves the queue with an `AbortError`.
 */
function stubOneLockAtATime(): void {
  let tail: Promise<unknown> = Promise.resolve();
  vi.stubGlobal("navigator", {
    locks: {
      request: (
        _name: string,
        { signal }: { signal: AbortSignal },
        run: () => Promise<unknown>,
      ) => {
        const turn = tail;
        const ran = new Promise((resolve, reject) => {
          const leave = () => reject(new DOMException("Aborted", "AbortError"));
          signal.addEventListener("abort", leave, { once: true });
          void turn.then(() => {
            signal.removeEventListener("abort", leave);
            if (signal.aborted) return;
            run().then(resolve, reject);
          });
        });
        tail = turn.then(() => ran).catch(() => undefined);
        return ran;
      },
    },
  });
}

describe("the guest's wishlist", () => {
  it("keeps each product once, newest last, and lets one go", () => {
    addGuestSku("A");
    addGuestSku("B");
    addGuestSku("A");
    expect(readGuestWishlist()).toEqual(["B", "A"]);
    removeGuestSku("B");
    expect(readGuestWishlist()).toEqual(["A"]);
    removeGuestSku("A");
    expect(storage.has("sf_wishlist")).toBe(false);
  });

  it("keeps the newest 50", () => {
    for (let index = 0; index < 55; index++) addGuestSku(`S${index}`);
    const kept = readGuestWishlist();
    expect(kept).toHaveLength(50);
    expect(kept[0]).toBe("S5");
  });

  it.each(["not json", '{"a":1}', "[1, null]", JSON.stringify(["x".repeat(65)])])(
    "reads a value it did not write (%s) as empty",
    (value) => {
      storage.set("sf_wishlist", value);
      expect(readGuestWishlist()).toEqual([]);
    },
  );

  it("reads storage that is not allowed as empty", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("denied");
        },
      },
    });
    expect(readGuestWishlist()).toEqual([]);
    expect(() => addGuestSku("A")).not.toThrow();
  });
});

describe("the merge at sign-in", () => {
  it("sends nothing for an empty wishlist", async () => {
    expect(await mergeGuestWishlistNow()).toBe(true);
    expect(mergeGuestWishlist).not.toHaveBeenCalled();
  });

  it("empties the list once Magento took it", async () => {
    addGuestSku("A");
    addGuestSku("B");
    mergeGuestWishlist.mockResolvedValue({ ok: true, items: [] });
    expect(await mergeGuestWishlistNow()).toBe(true);
    expect(mergeGuestWishlist).toHaveBeenCalledWith({ skus: ["A", "B"] });
    expect(readGuestWishlist()).toEqual([]);
  });

  it.each([
    ["refused as a whole", { ok: false, reason: "refused", message: "off" }],
    ["refused by the schema", { ok: false, reason: "invalid" }],
  ])("drops a list that can never be merged (%s)", async (_name, answer) => {
    addGuestSku("A");
    mergeGuestWishlist.mockResolvedValue(answer);
    expect(await mergeGuestWishlistNow()).toBe(true);
    expect(readGuestWishlist()).toEqual([]);
  });

  it("sends nothing later for a merge that gave up waiting for the one before", async () => {
    vi.useFakeTimers();
    try {
      stubOneLockAtATime();
      addGuestSku("A");
      let answer!: (result: unknown) => void;
      mergeGuestWishlist.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
      mergeGuestWishlist.mockResolvedValue({ ok: true, items: [] });
      const first = mergeGuestWishlistNow();
      const second = mergeGuestWishlistNow();
      await vi.advanceTimersByTimeAsync(3000);
      expect(await second).toBe(false);
      addGuestSku("B");
      answer({ ok: true, items: [] });
      await vi.advanceTimersByTimeAsync(0);
      expect(mergeGuestWishlist).toHaveBeenCalledTimes(1);
      expect(readGuestWishlist()).toEqual(["B"]);
      await first;
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends the list once when a second merge starts while the first runs (#616)", async () => {
    stubOneLockAtATime();
    addGuestSku("A");
    let answer!: (result: unknown) => void;
    mergeGuestWishlist.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const first = mergeGuestWishlistNow();
    const second = mergeGuestWishlistNow();
    answer({ ok: true, items: [] });
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(mergeGuestWishlist).toHaveBeenCalledTimes(1);
    expect(readGuestWishlist()).toEqual([]);
  });

  it("merges when the Web Locks API refuses the lock", async () => {
    vi.stubGlobal("navigator", {
      locks: {
        request: () => Promise.reject(new DOMException("The request was denied.", "SecurityError")),
      },
    });
    addGuestSku("A");
    mergeGuestWishlist.mockResolvedValue({ ok: true, items: [] });
    expect(await mergeGuestWishlistNow()).toBe(true);
    expect(mergeGuestWishlist).toHaveBeenCalledWith({ skus: ["A"] });
    expect(readGuestWishlist()).toEqual([]);
  });

  it("merges without the Web Locks API, as before", async () => {
    vi.stubGlobal("navigator", {});
    addGuestSku("A");
    mergeGuestWishlist.mockResolvedValue({ ok: true, items: [] });
    expect(await mergeGuestWishlistNow()).toBe(true);
    expect(mergeGuestWishlist).toHaveBeenCalledWith({ skus: ["A"] });
    expect(readGuestWishlist()).toEqual([]);
  });

  it.each([
    ["signed out", () => Promise.resolve({ ok: false, reason: "signed-out" })],
    ["unavailable", () => Promise.resolve({ ok: false, reason: "unavailable" })],
    ["no answer", () => Promise.reject(new Error("network"))],
  ])("keeps the list when the merge did not happen (%s)", async (_name, answer) => {
    addGuestSku("A");
    mergeGuestWishlist.mockImplementation(answer);
    expect(await mergeGuestWishlistNow()).toBe(false);
    expect(readGuestWishlist()).toEqual(["A"]);
  });
});
