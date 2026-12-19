import { describe, expect, it } from "vitest";

import { afterAnswer, afterSummary, compareRead, parseKnown } from "@/lib/cart/known-lines";
import type { KnownLines } from "@/lib/cart/known-lines";

// The browser's memory of the cart's lines and the cart page's comparison (#562).

const known = (lines: string[], owner: "guest" | "customer" = "guest"): KnownLines => ({
  owner,
  lines,
  read: "read-0",
});

describe("compareRead", () => {
  it("raises nothing on the first read with no memory, and remembers its lines", () => {
    expect(compareRead(null, { owner: "guest", lines: ["a", "b"], read: "r1" })).toEqual({
      gone: false,
      next: { owner: "guest", lines: ["a", "b"], read: "r1" },
    });
  });

  it("raises it when a line the browser knew is gone from Magento's answer (removed elsewhere)", () => {
    const result = compareRead(known(["a", "b", "c"]), {
      owner: "guest",
      lines: ["a", "b"],
      read: "r1",
    });
    expect(result.gone).toBe(true);
    expect(result.next).toEqual({ owner: "guest", lines: ["a", "b"], read: "r1" });
  });

  it("raises nothing when a line was removed here (the memory no longer has it)", () => {
    const after = afterAnswer(known(["a", "b", "c"]), "c", ["a", "b"]);
    expect(compareRead(after, { owner: "guest", lines: ["a", "b"], read: "r1" }).gone).toBe(false);
  });

  it("raises nothing when only a quantity changed (the same lines)", () => {
    expect(
      compareRead(known(["a", "b"]), { owner: "guest", lines: ["a", "b"], read: "r1" }).gone,
    ).toBe(false);
  });

  it("raises nothing for lines added elsewhere", () => {
    expect(compareRead(known(["a"]), { owner: "guest", lines: ["a", "z"], read: "r1" }).gone).toBe(
      false,
    );
  });

  it("starts again without a word when the owner changed (a guest's cart merged at sign-in)", () => {
    const result = compareRead(known(["g1", "g2"], "guest"), {
      owner: "customer",
      lines: ["c1", "c2", "c3"],
      read: "r1",
    });
    expect(result).toEqual({
      gone: false,
      next: { owner: "customer", lines: ["c1", "c2", "c3"], read: "r1" },
    });
  });

  it("forgets the lines without a word when there is no usable cart", () => {
    expect(compareRead(known(["a"]), { owner: null, lines: [], read: "r1" })).toEqual({
      gone: false,
      next: null,
    });
  });

  it("compares a read once: the same read shown again (Back) raises nothing and keeps the memory", () => {
    const memory: KnownLines = { owner: "guest", lines: ["a", "b"], read: "r1" };
    expect(compareRead(memory, { owner: "guest", lines: ["a"], read: "r1" })).toEqual({
      gone: false,
      next: memory,
    });
  });

  it("raises it when the last line is gone and the cart is empty", () => {
    expect(compareRead(known(["a"]), { owner: "guest", lines: [], read: "r1" }).gone).toBe(true);
  });
});

describe("afterAnswer", () => {
  it("learns the answer's lines and forgets the one this browser removed or replaced", () => {
    expect(afterAnswer(known(["a", "b"]), "b", ["a", "c"])?.lines).toEqual(["a", "c"]);
  });

  it("keeps a line Magento dropped by itself, so the cart page still tells the shopper", () => {
    expect(afterAnswer(known(["a", "b", "gone"]), "b", ["a"])?.lines).toEqual(["a", "gone"]);
  });

  it("does nothing without a memory (its owner is unknown)", () => {
    expect(afterAnswer(null, null, ["a"])).toBeNull();
  });
});

describe("afterSummary", () => {
  it("seeds the memory with the summary's lines when there is none", () => {
    expect(afterSummary(null, { owner: "guest", cart: true, lines: ["a"] })).toEqual({
      owner: "guest",
      lines: ["a"],
      read: null,
    });
  });

  it("keeps the memory for the same owner, so a dropped line waits for the cart page", () => {
    const memory = known(["a", "gone"]);
    expect(afterSummary(memory, { owner: "guest", cart: true, lines: ["a"] })).toBe(memory);
  });

  it("starts again when the owner changed (sign-in, sign-out)", () => {
    expect(
      afterSummary(known(["g"], "guest"), { owner: "customer", cart: true, lines: ["c"] }),
    ).toEqual({ owner: "customer", lines: ["c"], read: null });
  });

  it("empties the memory when there is no cart (none yet, or the cookie's cart is gone)", () => {
    expect(afterSummary(known(["a"]), { owner: "guest", cart: false, lines: [] })).toEqual({
      owner: "guest",
      lines: [],
      read: null,
    });
  });
});

describe("parseKnown", () => {
  it("reads what writeKnown writes", () => {
    const memory = known(["MQ==", "Mg=="]);
    expect(parseKnown(JSON.stringify(memory))).toEqual(memory);
  });

  it.each([
    null,
    "",
    "not json",
    "[]",
    '{"owner":"admin","lines":[],"read":null}',
    '{"owner":"guest","lines":"a","read":null}',
    '{"owner":"guest","lines":[1],"read":null}',
    '{"owner":"guest","lines":[""],"read":null}',
    '{"owner":"guest","lines":[],"read":5}',
  ])("refuses %j", (value) => {
    expect(parseKnown(value)).toBeNull();
  });
});
