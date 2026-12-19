import { describe, expect, it } from "vitest";

import {
  afterAnswer,
  afterSummary,
  compareRead,
  forget,
  markRemoved,
  parseKnown,
} from "@/lib/cart/known-lines";
import type { KnownLines } from "@/lib/cart/known-lines";

// The browser's memory of the cart's lines and the cart page's comparison (#562, D-203).

const CART = "0123456789abcdef";
const OTHER = "fedcba9876543210";
const read = (time: number) => `${time}.6f1c7a2e-0000-4000-8000-000000000000`;

const known = (
  lines: string[],
  {
    cart = CART,
    at = 1000,
    removed = [],
  }: { cart?: string | null; at?: number; removed?: string[] } = {},
): KnownLines => ({ cart, lines, removed, read: read(at) });

describe("compareRead", () => {
  it("raises nothing on the first read with no memory, and remembers its lines", () => {
    expect(compareRead(null, { cart: CART, lines: ["a", "b"], read: read(2000) })).toEqual({
      gone: false,
      next: { cart: CART, lines: ["a", "b"], removed: [], read: read(2000) },
    });
  });

  it("raises it when a line the browser knew is gone from Magento's answer (removed elsewhere)", () => {
    const result = compareRead(known(["a", "b", "c"]), {
      cart: CART,
      lines: ["a", "b"],
      read: read(2000),
    });
    expect(result.gone).toBe(true);
    expect(result.next).toEqual({ cart: CART, lines: ["a", "b"], removed: [], read: read(2000) });
  });

  it("raises nothing for a line removed here, even when the removal's answer was lost (A)", () => {
    // Remove c: marked before the request; Magento removed it, the connection dropped, no answer.
    const memory = markRemoved(known(["a", "b", "c"]), "c");
    const result = compareRead(memory, { cart: CART, lines: ["a", "b"], read: read(2000) });
    expect(result.gone).toBe(false);
    expect(result.next?.removed).toEqual([]);
  });

  it("keeps a removal marked while a read still has its line, so a later read raises nothing", () => {
    const memory = markRemoved(known(["a", "c"]), "c");
    const first = compareRead(memory, { cart: CART, lines: ["a", "c"], read: read(2000) });
    expect(first.gone).toBe(false);
    expect(first.next?.removed).toEqual(["c"]);
    expect(compareRead(first.next, { cart: CART, lines: ["a"], read: read(3000) }).gone).toBe(
      false,
    );
  });

  it("never compares a read taken before an answer the memory holds (B: two tabs, Remove then /cart)", () => {
    // A read R at 1500 has a, b, c. Then c is removed here, and Magento answers at 2000.
    const before = markRemoved(known(["a", "b", "c"]), "c");
    const answered = afterAnswer(before, { cart: CART, lines: ["a", "b"], at: 2000 }).next;
    // R is compared only now: it must not teach c again.
    expect(compareRead(answered, { cart: CART, lines: ["a", "b", "c"], read: read(1500) })).toEqual(
      {
        gone: false,
        next: answered,
      },
    );
    // A fresh read without c raises nothing.
    expect(compareRead(answered, { cart: CART, lines: ["a", "b"], read: read(2500) }).gone).toBe(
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
    ).toEqual({
      gone: false,
      next: { cart: OTHER, lines: ["c1", "c2"], removed: [], read: read(2000) },
    });
  });

  it("leaves the memory to the summary when there is no usable cart", () => {
    const memory = known(["a"]);
    expect(compareRead(memory, { cart: null, lines: [], read: "none" })).toEqual({
      gone: false,
      next: memory,
    });
  });

  it("compares a read once: the same read shown again raises nothing", () => {
    const memory = known(["a", "b"], { at: 2000 });
    expect(compareRead(memory, { cart: CART, lines: ["a"], read: read(2000) })).toEqual({
      gone: false,
      next: memory,
    });
  });

  it("never compares an older read (Back to an earlier cart page): no toast, the memory kept", () => {
    const memory = known(["a", "y"], { at: 2000 });
    expect(compareRead(memory, { cart: CART, lines: ["a"], read: read(1000) })).toEqual({
      gone: false,
      next: memory,
    });
  });

  it("learns a line again without a word when Magento brings it back, and tells it again if it goes again", () => {
    // Magento 2.4.9 only leaves a disabled product's line out, and brings it back when the product
    // is enabled again (the Magento check of 023629e).
    const told = compareRead(known(["a", "b"]), { cart: CART, lines: ["a"], read: read(2000) });
    expect(told.gone).toBe(true);
    const back = compareRead(told.next, { cart: CART, lines: ["a", "b"], read: read(3000) });
    expect(back).toEqual({
      gone: false,
      next: { cart: CART, lines: ["a", "b"], removed: [], read: read(3000) },
    });
    expect(compareRead(back.next, { cart: CART, lines: ["a"], read: read(4000) }).gone).toBe(true);
  });

  it("learns a line again from an action's answer too, without a word", () => {
    const told = afterAnswer(known(["a", "b"]), { cart: CART, lines: ["a"], at: 2000 });
    expect(told.gone).toEqual(["b"]);
    const back = afterAnswer(forget(told.next, told.gone), {
      cart: CART,
      lines: ["a", "b"],
      at: 3000,
    });
    expect(back.gone).toEqual([]);
    expect(back.next?.lines).toEqual(["a", "b"]);
  });

  it("raises it when the last line is gone and the cart is empty", () => {
    expect(compareRead(known(["a"]), { cart: CART, lines: [], read: read(2000) }).gone).toBe(true);
  });
});

describe("afterAnswer", () => {
  it("learns the answer's lines, forgets the line removed here, and holds the answer's time", () => {
    const memory = markRemoved(known(["a", "b"]), "b");
    expect(afterAnswer(memory, { cart: CART, lines: ["a", "c"], at: 3000 })).toEqual({
      gone: [],
      next: { cart: CART, lines: ["a", "c"], removed: [], read: "3000.answer" },
    });
  });

  it("names a line Magento dropped while answering, and keeps it for the cart page (C)", () => {
    const result = afterAnswer(known(["a", "b", "gone"]), {
      cart: CART,
      lines: ["a", "b"],
      at: 3000,
    });
    expect(result.gone).toEqual(["gone"]);
    expect(result.next?.lines).toEqual(["a", "b", "gone"]);
    expect(forget(result.next, result.gone)?.lines).toEqual(["a", "b"]);
  });

  it("keeps a removal marked while Magento's answer still has the line (a refused removal)", () => {
    const memory = markRemoved(known(["a", "b"]), "b");
    expect(afterAnswer(memory, { cart: CART, lines: ["a", "b"], at: 3000 }).next?.removed).toEqual([
      "b",
    ]);
  });

  it("starts again with an answer from another cart (a new cart for the same shopper)", () => {
    expect(afterAnswer(known(["old"]), { cart: OTHER, lines: ["n"], at: 3000 })).toEqual({
      gone: [],
      next: { cart: OTHER, lines: ["n"], removed: [], read: "3000.answer" },
    });
  });

  it("seeds the memory without one", () => {
    expect(afterAnswer(null, { cart: CART, lines: ["a"], at: 3000 }).next).toEqual({
      cart: CART,
      lines: ["a"],
      removed: [],
      read: "3000.answer",
    });
  });

  it("changes nothing for an answer that names no cart (Magento away, the session ended)", () => {
    const memory = known(["a"]);
    expect(afterAnswer(memory, { cart: undefined, lines: [], at: undefined })).toEqual({
      gone: [],
      next: memory,
    });
  });

  it("does not move the memory's time back for an answer older than it", () => {
    expect(
      afterAnswer(known(["a"], { at: 5000 }), { cart: CART, lines: ["a"], at: 3000 }).next?.read,
    ).toBe(read(5000));
  });
});

describe("afterSummary", () => {
  it("seeds the memory with the summary's lines when there is none", () => {
    expect(afterSummary(null, { cart: CART, lines: ["a"] })).toEqual({
      cart: CART,
      lines: ["a"],
      removed: [],
      read: null,
    });
  });

  it("writes nothing for a visitor who never had a cart", () => {
    expect(afterSummary(null, { cart: null, lines: [] })).toBeNull();
  });

  it("keeps the memory for the same cart, so a dropped line waits for the cart page", () => {
    const memory = known(["a", "gone"]);
    expect(afterSummary(memory, { cart: CART, lines: ["a"] })).toBe(memory);
  });

  it("starts again for another cart (sign-in, sign-out), keeping the newest time", () => {
    expect(afterSummary(known(["g"]), { cart: OTHER, lines: ["c"] })).toEqual({
      cart: OTHER,
      lines: ["c"],
      removed: [],
      read: read(1000),
    });
  });

  it("empties the memory when the visitor's cart is gone", () => {
    expect(afterSummary(known(["a"]), { cart: null, lines: [] })).toEqual({
      cart: null,
      lines: [],
      removed: [],
      read: read(1000),
    });
  });
});

describe("parseKnown", () => {
  it("reads what writeKnown writes", () => {
    const memory = known(["MQ==", "Mg=="], { removed: ["Mg=="] });
    expect(parseKnown(JSON.stringify(memory))).toEqual(memory);
  });

  it.each([
    null,
    "",
    "not json",
    "[]",
    '{"cart":"not-a-key","lines":[],"removed":[],"read":null}',
    '{"cart":"0123456789abcdef","lines":"a","removed":[],"read":null}',
    '{"cart":"0123456789abcdef","lines":[1],"removed":[],"read":null}',
    '{"cart":"0123456789abcdef","lines":[""],"removed":[],"read":null}',
    '{"cart":"0123456789abcdef","lines":[],"read":null}',
    '{"cart":"0123456789abcdef","lines":[],"removed":[],"read":5}',
  ])("refuses %j", (value) => {
    expect(parseKnown(value)).toBeNull();
  });
});
