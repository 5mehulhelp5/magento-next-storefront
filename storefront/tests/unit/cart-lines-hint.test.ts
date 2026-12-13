import { describe, expect, it, vi } from "vitest";

// `sf_cart_lines` (D-123): the cart's line count the browser last wrote, a hint for the cart page's
// placeholder. The server reads only a plain count, at most 20.

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
  }),
}));

const { readCartLinesHint } = await import("@/lib/session/cookies");

describe("readCartLinesHint", () => {
  it.each([
    [undefined, null],
    ["", null],
    ["3", 3],
    ["0", 0],
    ["250", 20],
    ["-1", null],
    ["3.5", null],
    ["abc", null],
    ["12345", null],
  ])("reads %j as %j beside a cart cookie", async (value, expected) => {
    jar.clear();
    jar.set("sf_cart", "v1.sealed");
    if (value !== undefined) jar.set("sf_cart_lines", value);
    await expect(readCartLinesHint()).resolves.toBe(expected);
  });

  // D-181: the browser writes no hint for an empty cart it never had, so no hint and no cart cookie
  // is an empty cart, and an unreadable hint without a cart cookie too.
  it.each([
    [undefined, 0],
    ["abc", 0],
    ["2", 2],
  ])("reads %j as %j without a cart cookie", async (value, expected) => {
    jar.clear();
    if (value !== undefined) jar.set("sf_cart_lines", value);
    await expect(readCartLinesHint()).resolves.toBe(expected);
  });
});

const { parseCartLines } = await import("@/lib/session/cart-lines");
const { loadSummary } = await import("@/lib/cart/browser");

describe("parseCartLines", () => {
  it("is the one parse of the server's and the browser's reads", () => {
    expect(parseCartLines("7")).toBe(7);
    expect(parseCartLines("99")).toBe(20);
    expect(parseCartLines(" 7")).toBeNull();
    expect(parseCartLines(undefined)).toBeNull();
  });
});

describe("loadSummary", () => {
  it("is the loader's summary when it answers", async () => {
    await expect(loadSummary(async () => ({ itemCount: 4, lineCount: 3 }))).resolves.toEqual({
      itemCount: 4,
      lineCount: 3,
    });
  });

  it("is a failed summary, never an empty cart, when the load fails", async () => {
    await expect(
      loadSummary(() => Promise.reject(new TypeError("Failed to fetch"))),
    ).resolves.toEqual({ itemCount: 0, lineCount: 0, failed: true });
  });
});
