import { describe, expect, it } from "vitest";

import { afterAnswer, afterSummary, compareRead, parseKnown } from "@/lib/cart/known-lines";
import type { KnownLines } from "@/lib/cart/known-lines";

// The browser's memory of the cart's lines and the cart page's comparison (#562).

const CART = "0123456789abcdef";
const OTHER = "fedcba9876543210";
const read = (time: number) => `${time}.6f1c7a2e-0000-4000-8000-000000000000`;

const known = (lines: string[], cart: string | null = CART, at = 1000): KnownLines => ({
  cart,
  lines,
  read: read(at),
});

describe("compareRead", () => {
  it("raises nothing on the first read with no memory, and remembers its lines", () => {
    expect(compareRead(null, { cart: CART, lines: ["a", "b"], read: read(2000) })).toEqual({
      gone: false,
      next: { cart: CART, lines: ["a", "b"], read: read(2000) },
    });
  });

  it("raises it when a line the browser knew is gone from Magento's answer (removed elsewhere)", () => {
    const result = compareRead(known(["a", "b", "c"]), {
      cart: CART,
      lines: ["a", "b"],
      read: read(2000),
    });
    expect(result.gone).toBe(true);
    expect(result.next).toEqual({ cart: CART, lines: ["a", "b"], read: read(2000) });
  });

  it("raises nothing when a line was removed here (the memory no longer has it)", () => {
    const after = afterAnswer(known(["a", "b", "c"]), "c", { cart: CART, lines: ["a", "b"] });
    expect(compareRead(after, { cart: CART, lines: ["a", "b"], read: read(2000) }).gone).toBe(
      false,
    );
  });

  it("raises nothing when only a quantity changed (the same lines)", () => {
    expect(
      compareRead(known(["a", "b"]), { cart: CART, lines: ["a", "b"], read: read(2000) }).gone,
    ).toBe(false);
  });

  it("raises nothing for lines added elsewhere", () => {
    expect(
      compareRead(known(["a"]), { cart: CART, lines: ["a", "z"], read: read(2000) }).gone,
    ).toBe(false);
  });

  it("starts again without a word for another cart (a guest's cart merged at sign-in)", () => {
    expect(
      compareRead(known(["g1", "g2"]), { cart: OTHER, lines: ["c1", "c2"], read: read(2000) }),
    ).toEqual({ gone: false, next: { cart: OTHER, lines: ["c1", "c2"], read: read(2000) } });
  });

  it("leaves the memory to the summary when there is no usable cart", () => {
    const memory = known(["a"]);
    expect(compareRead(memory, { cart: null, lines: [], read: "none" })).toEqual({
      gone: false,
      next: memory,
    });
  });

  it("compares a read once: the same read shown again raises nothing", () => {
    const memory = known(["a", "b"], CART, 2000);
    expect(compareRead(memory, { cart: CART, lines: ["a"], read: read(2000) })).toEqual({
      gone: false,
      next: memory,
    });
  });

  it("never compares an older read (Back to an earlier cart page): no toast, the memory kept", () => {
    // R1 [a] was read, then y was added and R2 [a, y] read; Back shows R1 again.
    const memory = known(["a", "y"], CART, 2000);
    expect(compareRead(memory, { cart: CART, lines: ["a"], read: read(1000) })).toEqual({
      gone: false,
      next: memory,
    });
  });

  it("raises it when the last line is gone and the cart is empty", () => {
    expect(compareRead(known(["a"]), { cart: CART, lines: [], read: read(2000) }).gone).toBe(true);
  });
});

describe("afterAnswer", () => {
  it("learns the answer's lines and forgets the one this browser removed or replaced", () => {
    expect(afterAnswer(known(["a", "b"]), "b", { cart: CART, lines: ["a", "c"] })?.lines).toEqual([
      "a",
      "c",
    ]);
  });

  it("keeps a line Magento dropped by itself, so the cart page still tells the shopper", () => {
    expect(
      afterAnswer(known(["a", "b", "gone"]), "b", { cart: CART, lines: ["a"] })?.lines,
    ).toEqual(["a", "gone"]);
  });

  it("starts again with an answer from another cart (a new cart for the same shopper)", () => {
    expect(afterAnswer(known(["old"]), null, { cart: OTHER, lines: ["n"] })).toEqual({
      cart: OTHER,
      lines: ["n"],
      read: read(1000),
    });
  });

  it("seeds the memory without one", () => {
    expect(afterAnswer(null, null, { cart: CART, lines: ["a"] })).toEqual({
      cart: CART,
      lines: ["a"],
      read: null,
    });
  });

  it("changes nothing for an answer that names no cart", () => {
    const memory = known(["a"]);
    expect(afterAnswer(memory, null, { cart: undefined, lines: [] })).toBe(memory);
  });
});

describe("afterSummary", () => {
  it("seeds the memory with the summary's lines when there is none", () => {
    expect(afterSummary(null, { cart: CART, lines: ["a"] })).toEqual({
      cart: CART,
      lines: ["a"],
      read: null,
    });
  });

  it("keeps the memory for the same cart, so a dropped line waits for the cart page", () => {
    const memory = known(["a", "gone"]);
    expect(afterSummary(memory, { cart: CART, lines: ["a"] })).toBe(memory);
  });

  it("starts again for another cart (sign-in, sign-out), keeping the newest read", () => {
    expect(afterSummary(known(["g"]), { cart: OTHER, lines: ["c"] })).toEqual({
      cart: OTHER,
      lines: ["c"],
      read: read(1000),
    });
  });

  it("empties the memory without a cart (none yet, or the cookie's cart is gone)", () => {
    expect(afterSummary(known(["a"]), { cart: null, lines: [] })).toEqual({
      cart: null,
      lines: [],
      read: read(1000),
    });
  });
});

describe("parseKnown", () => {
  it("reads what writeKnown writes", () => {
    const memory = known(["MQ==", "Mg=="]);
    expect(parseKnown(JSON.stringify(memory))).toEqual(memory);
    expect(parseKnown(JSON.stringify({ cart: null, lines: [], read: null }))).toEqual({
      cart: null,
      lines: [],
      read: null,
    });
  });

  it.each([
    null,
    "",
    "not json",
    "[]",
    '{"cart":"not-a-key","lines":[],"read":null}',
    '{"cart":"0123456789abcdef","lines":"a","read":null}',
    '{"cart":"0123456789abcdef","lines":[1],"read":null}',
    '{"cart":"0123456789abcdef","lines":[""],"read":null}',
    '{"cart":"0123456789abcdef","lines":[],"read":5}',
  ])("refuses %j", (value) => {
    expect(parseKnown(value)).toBeNull();
  });
});
