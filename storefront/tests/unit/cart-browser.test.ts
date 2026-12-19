import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NO_CHOICE } from "@/lib/cart/types";
import type { Cart, CartActionResult, CartLine } from "@/lib/cart/types";
import type { LineChoiceInput } from "@/lib/cart/input";

// The cart's client store (spec 05, section 4.2): the optimistic overlay, the pending set per line,
// coalescing (spec 05 check 7), rollback with Magento's message, and "Updating…" totals (D-087).

const actions = vi.hoisted(() => ({
  addToCart: vi.fn(),
  updateLine: vi.fn(),
  removeLine: vi.fn(),
  applyCoupon: vi.fn(),
  removeCoupon: vi.fn(),
  changeLine: vi.fn(),
}));
vi.mock("@/lib/cart/action", () => actions);

const { createCartStore, expiredSignInPath, isUpdating, viewCount, viewLines } =
  await import("@/lib/cart/browser");

function line(
  uid: string,
  quantity: number,
  sku = "E2E-SIMPLE",
  variantSku: string | null = null,
): CartLine {
  return {
    uid,
    sku,
    variantSku,
    name: sku,
    urlKey: sku.toLowerCase(),
    image: null,
    options: [],
    kind: variantSku ? "configurable" : "simple",
    choice: NO_CHOICE,
    quantity,
    unitPrice: 25,
    rowTotal: 25 * quantity,
    errors: [],
  };
}

function cart(...lines: CartLine[]): Cart {
  const quantity = lines.reduce((sum, entry) => sum + entry.quantity, 0);
  return { quantity, lines, coupons: [], subtotal: 1, discounts: [], total: 1 };
}

const ok = (value: Cart): CartActionResult => ({ ok: true, cart: value, errors: [] });

/** A promise the test resolves by hand, to hold an action in flight. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

const flush = () => new Promise((done) => setTimeout(done, 0));

const product = {
  sku: "E2E-SIMPLE",
  variantSku: null,
  name: "E2E Simple",
  urlKey: "e2e-simple",
  image: null,
  options: [],
};

beforeEach(() => {
  for (const action of Object.values(actions)) action.mockReset();
});

describe("setQuantity: five quick clicks (spec 05 check 7)", () => {
  it("sends one request at a time, then only the last quantity, and ends on it", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("A", 1)), 0);
    const first = deferred<CartActionResult>();
    actions.updateLine
      .mockReturnValueOnce(first.promise)
      .mockImplementation(async ({ quantity }: { quantity: number }) =>
        ok(cart(line("A", quantity))),
      );

    for (const quantity of [2, 3, 4, 5, 6]) store.setQuantity("A", quantity);
    expect(actions.updateLine).toHaveBeenCalledTimes(1);
    expect(actions.updateLine).toHaveBeenLastCalledWith({ line: "A", quantity: 2 });
    expect(viewLines(store.get())[0]).toMatchObject({ quantity: 6, pending: true });
    expect(isUpdating(store.get())).toBe(true);

    first.resolve(ok(cart(line("A", 2))));
    await flush();
    await flush();
    expect(actions.updateLine).toHaveBeenCalledTimes(2);
    expect(actions.updateLine).toHaveBeenLastCalledWith({ line: "A", quantity: 6 });
    expect(viewLines(store.get())[0]).toMatchObject({ quantity: 6, pending: false });
    expect(store.get().cart?.lines[0]?.quantity).toBe(6);
    expect(isUpdating(store.get())).toBe(false);
  });

  it("rolls the line back with Magento's message when it refuses the quantity", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("A", 1)), 0);
    actions.updateLine.mockResolvedValue(
      ok(cart({ ...line("A", 1), errors: ["Not enough items for sale"] })),
    );
    store.setQuantity("A", 3);
    await flush();
    expect(viewLines(store.get())[0]).toMatchObject({
      quantity: 1,
      pending: false,
      failure: "Not enough items for sale",
    });
  });

  it("rolls back with the general message when the action fails", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("A", 1)), 0);
    actions.updateLine.mockRejectedValue(new Error("network"));
    store.setQuantity("A", 2);
    await flush();
    expect(viewLines(store.get())[0]).toMatchObject({ quantity: 1, failure: "Try again" });
  });
});

describe("add (D-087)", () => {
  it("opens the drawer at once with the line in it, then takes Magento's line", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    const answer = deferred<CartActionResult>();
    actions.addToCart.mockReturnValue(answer.promise);
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 2 }, product);

    expect(store.get().open).toBe(true);
    expect(viewLines(store.get())).toMatchObject([
      { optimistic: true, pending: true, quantity: 2 },
    ]);
    // Nothing known yet: the add on its way counts alone (D-112).
    expect(viewCount(store.get())).toBe(2);

    answer.resolve(ok(cart(line("A", 2))));
    await flush();
    expect(viewLines(store.get())).toMatchObject([
      { uid: "A", optimistic: false, pending: false, added: true },
    ]);
    expect(store.get().added).toMatchObject({ ok: true, line: "A" });
    expect(viewCount(store.get())).toBe(2);
  });

  it("raises the line already in the cart instead of drawing a new one", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("A", 1)), 0);
    actions.addToCart.mockReturnValue(new Promise(() => {}));
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product);
    expect(viewLines(store.get())).toMatchObject([{ uid: "A", quantity: 2, pending: true }]);
    expect(viewCount(store.get())).toBe(2);
  });

  it("drops the optimistic line and keeps Magento's message when it refuses the add", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("A", 1, "OTHER")), 0);
    actions.addToCart.mockResolvedValue({
      ok: false,
      reason: "refused",
      cart: cart(line("A", 1, "OTHER")),
      errors: ["Not enough items for sale"],
    });
    await store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 2 }, product);
    expect(viewLines(store.get())).toMatchObject([{ uid: "A", sku: "OTHER" }]);
    expect(store.get().added).toMatchObject({ ok: false, message: "Not enough items for sale" });
  });
});

/** The buy box's add: its drawer waits for the page's own read of the cart. */
const BUY_BOX = { waitForCart: true };

describe("the page's own read of the cart (#584)", () => {
  it("opens the drawer with the cart's lines when the read answered before the add", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.startReading();
    store.know(cart(line("A", 1, "OTHER")), 0);
    expect(store.get()).toMatchObject({ reading: false, open: false });
    actions.addToCart.mockReturnValue(new Promise(() => {}));
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product, BUY_BOX);
    expect(store.get().open).toBe(true);
    expect(viewLines(store.get())).toMatchObject([
      { optimistic: true, pending: true },
      { uid: "A", pending: false },
    ]);
    expect(isUpdating(store.get())).toBe(true);
  });

  it("holds the drawer for an add pressed while the read is on its way, then opens it with the cart", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.startReading();
    actions.addToCart.mockReturnValue(new Promise(() => {}));
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product, BUY_BOX);
    expect(store.get().open).toBe(false);
    expect(store.get().adding).not.toBeNull();
    store.know(cart(line("A", 1, "OTHER")), 0);
    expect(store.get().open).toBe(true);
    expect(viewLines(store.get()).map((entry) => entry.uid)).toEqual(["", "A"]);
  });

  it("raises the line the read found for an add pressed while it was on its way", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.startReading();
    actions.addToCart.mockReturnValue(new Promise(() => {}));
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product, BUY_BOX);
    store.know(cart(line("A", 1)), 0);
    expect(viewLines(store.get())).toMatchObject([
      { uid: "A", quantity: 2, pending: true, locked: true },
    ]);
  });

  it("opens the drawer without the cart when the read failed", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.startReading();
    actions.addToCart.mockReturnValue(new Promise(() => {}));
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product, BUY_BOX);
    store.know(null, 0);
    expect(store.get()).toMatchObject({ open: true, cart: null, reading: false });
  });

  it("opens the drawer on the add's answer when the read never answered", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.startReading();
    actions.addToCart.mockResolvedValue(ok(cart(line("A", 1))));
    await store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product, BUY_BOX);
    expect(store.get()).toMatchObject({ open: true, reading: false });
    // A read that answers after the add's answer is older: it is not taken in.
    store.know(cart(), 0);
    expect(viewLines(store.get())).toMatchObject([{ uid: "A" }]);
  });

  it("does not reopen, when the read answers, a drawer the shopper closed (#609)", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    // A cart view's read seeded the store before the page's own read answered.
    store.seed(cart(line("A", 1, "OTHER")), 0);
    store.startReading();
    actions.addToCart.mockReturnValue(new Promise(() => {}));
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product, BUY_BOX);
    expect(store.get().open).toBe(true);
    store.setOpen(false);
    store.know(cart(line("A", 1, "OTHER")), 0);
    expect(store.get().open).toBe(false);
  });

  it("opens the drawer at once for an add that does not wait for the cart (the wishlist's)", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.startReading();
    actions.addToCart.mockReturnValue(new Promise(() => {}));
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product);
    expect(store.get().open).toBe(true);
  });

  it("does not open a drawer the shopper closed while the add was on its way", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.startReading();
    store.know(cart(), 0);
    const answer = deferred<CartActionResult>();
    actions.addToCart.mockReturnValue(answer.promise);
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product, BUY_BOX);
    store.setOpen(false);
    answer.resolve(ok(cart(line("A", 1))));
    await flush();
    expect(store.get().open).toBe(false);
  });
});

describe("the added line of a bundle, grouped or downloadable product (D-144)", () => {
  const bundle = { ...product, sku: "E2E-BUNDLE", name: "E2E Bundle", urlKey: "e2e-bundle" };
  const input = {
    kind: "bundle" as const,
    sku: "E2E-BUNDLE",
    selections: [{ uid: "YnVuZGxlLzEvMS8x" }],
    quantity: 1,
  };

  it("marks the line that grew, with the cart known before the add", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("B", 1, "OTHER"), line("A", 1, "E2E-BUNDLE")), 0);
    actions.addToCart.mockResolvedValue(
      ok(cart(line("B", 1, "OTHER"), line("A", 2, "E2E-BUNDLE"))),
    );
    await store.add(input, bundle);
    expect(store.get().added).toMatchObject({ ok: true, line: "A" });
  });

  it("marks a line of the SKU added, not the newest, when the cart was not read before (#447)", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    // Magento merged the set into its older line; another product's line is newer.
    actions.addToCart.mockResolvedValue(
      ok(cart(line("B", 1, "OTHER"), line("A", 2, "E2E-BUNDLE"))),
    );
    await store.add(input, bundle);
    expect(store.get().added).toMatchObject({ ok: true, line: "A" });
  });

  it("marks a grouped product's child, and no line when none of its SKUs is there", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    const grouped = { kind: "grouped" as const, children: [{ sku: "E2E-PART-A", quantity: 2 }] };
    actions.addToCart.mockResolvedValue(
      ok(cart(line("B", 1, "OTHER"), line("A", 2, "E2E-PART-A"))),
    );
    await store.add(grouped, { ...product, sku: "E2E-GROUPED" });
    expect(store.get().added).toMatchObject({ ok: true, line: "A" });
    const other = createCartStore({ unavailable: "Try again" });
    actions.addToCart.mockResolvedValue(ok(cart(line("B", 1, "OTHER"))));
    await other.add(grouped, { ...product, sku: "E2E-GROUPED" });
    expect(other.get().added).toMatchObject({ ok: true, line: null });
  });
});

describe("an expired session (P5-3, spec 05 check 5)", () => {
  it("sends the browser to sign-in once an action answers `expired`, and back afterwards", async () => {
    const onExpired = vi.fn();
    const store = createCartStore({ unavailable: "Try again" }, onExpired);
    store.seed(cart(line("a", 1)), 0);
    actions.updateLine.mockResolvedValue({
      ok: false,
      reason: "expired",
      cart: cart(),
      errors: [],
    } satisfies CartActionResult);
    store.setQuantity("a", 2);
    await vi.waitFor(() => expect(onExpired).toHaveBeenCalledTimes(1));
    expect(expiredSignInPath("/cart?x=1")).toBe("/sign-in?expired=1&next=%2Fcart%3Fx%3D1");
  });

  it("shows no failure for a change the expired session stopped", async () => {
    const store = createCartStore({ unavailable: "Try again" }, vi.fn());
    store.seed(cart(line("a", 1)), 0);
    const expired = { ok: false, reason: "expired", cart: cart(), errors: [] } as const;
    actions.removeLine.mockResolvedValue(expired);
    actions.applyCoupon.mockResolvedValue(expired);
    await store.remove("a");
    expect(viewLines(store.get()).every((line) => line.failure === null)).toBe(true);
    await expect(store.applyCoupon("E2E10")).resolves.toBeNull();
    actions.addToCart.mockResolvedValue(expired);
    await store.add(
      { kind: "simple", sku: "E2E-SIMPLE", quantity: 1 },
      {
        sku: "E2E-SIMPLE",
        variantSku: null,
        name: "E2E Simple",
        urlKey: "e2e-simple",
        image: null,
        options: [],
      },
    );
    expect(store.get().added).toBeNull();
  });

  it("does not for any other refusal", async () => {
    const onExpired = vi.fn();
    const store = createCartStore({ unavailable: "Try again" }, onExpired);
    store.seed(cart(line("a", 1)), 0);
    actions.updateLine.mockResolvedValue({
      ok: false,
      reason: "unavailable",
      cart: null,
      errors: [],
    } satisfies CartActionResult);
    store.setQuantity("a", 2);
    await vi.waitFor(() => expect(store.get().inFlight).toBe(0));
    expect(onExpired).not.toHaveBeenCalled();
  });
});

describe("totals", () => {
  it("read as updating while any change is on its way, and not otherwise", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("A", 1)), 0);
    expect(isUpdating(store.get())).toBe(false);
    const answer = deferred<CartActionResult>();
    actions.removeLine.mockReturnValue(answer.promise);
    void store.remove("A");
    expect(isUpdating(store.get())).toBe(true);
    expect(viewLines(store.get())).toEqual([]);
    answer.resolve(ok(cart()));
    await flush();
    expect(isUpdating(store.get())).toBe(false);
  });

  it("are not replaced by a server read while a change is on its way", () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("A", 1)), 0);
    actions.updateLine.mockReturnValue(new Promise(() => {}));
    store.setQuantity("A", 2);
    store.seed(cart(line("A", 9)), 0);
    expect(store.get().cart?.lines[0]?.quantity).toBe(1);
  });
});

describe("review round (#336)", () => {
  it("does not let an older cart view's read replace a newer answer (Back to /cart)", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    // The cart page was rendered with one line; its read is taken in.
    const read = cart(line("A", 1));
    const seen = store.get().answers;
    store.seed(read, seen);
    // On a product page, an add answers with two lines.
    actions.addToCart.mockResolvedValue(ok(cart(line("B", 1), line("A", 1))));
    await store.add({ kind: "simple", sku: "B", quantity: 1 }, { ...product, sku: "B" });
    // Back to the cart page: its layout effect seeds the old read again.
    store.seed(read, seen);
    expect(store.get().cart?.lines.map((entry) => entry.uid)).toEqual(["B", "A"]);
    expect(viewCount(store.get())).toBe(2);
    // A view first rendered after that answer takes its read in.
    store.seed(cart(line("B", 1), line("A", 2)), store.get().answers);
    expect(viewCount(store.get())).toBe(3);
  });

  it("locks a line while an add raises it, so its quantity is not counted twice", () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("A", 2)), 0);
    actions.addToCart.mockReturnValue(new Promise(() => {}));
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product);
    expect(viewLines(store.get())[0]).toMatchObject({ uid: "A", quantity: 3, locked: true });
    store.setQuantity("A", 4);
    void store.remove("A");
    expect(actions.updateLine).not.toHaveBeenCalled();
    expect(actions.removeLine).not.toHaveBeenCalled();
    expect(viewLines(store.get())[0]).toMatchObject({ quantity: 3 });
  });

  it("ignores a second add while the first is on its way, keeping the first's pending line", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    const first = deferred<CartActionResult>();
    actions.addToCart.mockReturnValueOnce(first.promise);
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product);
    void store.add({ kind: "simple", sku: "OTHER", quantity: 1 }, { ...product, sku: "OTHER" });
    expect(actions.addToCart).toHaveBeenCalledTimes(1);
    expect(viewLines(store.get())).toMatchObject([{ sku: "E2E-SIMPLE", optimistic: true }]);
    first.resolve(ok(cart(line("A", 1))));
    await flush();
    expect(store.get().adding).toBeNull();
  });

  it("keeps the cart unknown (not empty) when the first add on a page fails", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    actions.addToCart.mockResolvedValue({
      ok: false,
      reason: "unavailable",
      cart: null,
      errors: [],
    });
    await store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 1 }, product);
    expect(store.get().cart).toBeNull();
    expect(store.get().added).toMatchObject({ ok: false, message: "Try again" });
    // The badge and the drawer's count keep the request's count.
    expect(viewCount(store.get(), 3)).toBe(3);
  });

  it("counts an add on its way on the request's count before the page knows the cart", () => {
    const store = createCartStore({ unavailable: "Try again" });
    actions.addToCart.mockReturnValue(new Promise(() => {}));
    void store.add({ kind: "simple", sku: "E2E-SIMPLE", quantity: 2 }, product);
    expect(viewCount(store.get(), 3)).toBe(5);
    // Neither Magento's count nor the one the browser read: the add on its way alone (D-112).
    expect(viewCount(store.get())).toBe(2);
    expect(viewCount(createCartStore({ unavailable: "Try again" }).get())).toBeNull();
  });
});

describe("applyCoupon (D-121)", () => {
  it("answers Magento's message for a refused code and null for an applied one", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("A", 1)), 0);
    actions.applyCoupon.mockResolvedValueOnce({
      ok: false,
      reason: "refused",
      cart: null,
      errors: ["The coupon code isn't valid."],
    });
    await expect(store.applyCoupon("NOPE")).resolves.toBe("The coupon code isn't valid.");
    actions.applyCoupon.mockResolvedValueOnce(ok(cart(line("A", 1))));
    await expect(store.applyCoupon("E2E10")).resolves.toBeNull();
    expect(store.get().coupon).toEqual({ pending: false, failure: null });
  });

  it("clears its pending state when the bot check throws before the request (#346)", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("A", 1)), 0);
    const refusal = await store.applyCoupon("E2E10", () => {
      throw new Error("botid failed to load");
    });
    expect(refusal).toBe("Try again");
    expect(store.get().coupon.pending).toBe(false);
    expect(store.get().inFlight).toBe(0);
    expect(actions.applyCoupon).not.toHaveBeenCalled();
  });
});

describe("change: a line's new options (#547)", () => {
  const CHOICE: LineChoiceInput = { kind: "configurable", sku: "DRESS", selected: ["sand", "m"] };
  // The editor's request and its note for the old line (`line-editor.tsx`).
  const send = () => actions.changeLine({ line: "old", choice: CHOICE });
  const note = (result: CartActionResult) =>
    !result.ok && result.reason === "kept" ? "Kept" : null;

  it("shows the line and the totals updating, then the new line highlighted", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("old", 2, "DRESS", "DRESS-OLIVE-S")), 0);
    const answer = deferred<CartActionResult>();
    actions.changeLine.mockReturnValue(answer.promise);
    const done = store.change("old", send, note);
    expect(actions.changeLine).toHaveBeenCalledWith({ line: "old", choice: CHOICE });
    expect(viewLines(store.get())[0]).toMatchObject({ uid: "old", pending: true, locked: false });
    // Its quantity and Remove wait for the change, which replaces the line.
    store.setQuantity("old", 5);
    void store.remove("old");
    expect(actions.updateLine).not.toHaveBeenCalled();
    expect(actions.removeLine).not.toHaveBeenCalled();
    expect(isUpdating(store.get())).toBe(true);
    answer.resolve(ok(cart(line("new", 2, "DRESS", "DRESS-SAND-M"))));
    await expect(done).resolves.toBeNull();
    expect(isUpdating(store.get())).toBe(false);
    expect(viewLines(store.get()).map((entry) => [entry.uid, entry.added])).toEqual([
      ["new", true],
    ]);
  });

  it("answers Magento's message and keeps the line when the change is refused", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    const before = cart(line("old", 2, "DRESS", "DRESS-OLIVE-S"));
    store.seed(before, 0);
    actions.changeLine.mockResolvedValue({
      ok: false,
      reason: "refused",
      cart: before,
      errors: ["The requested qty is not available"],
    });
    await expect(store.change("old", send, note)).resolves.toMatchObject({
      errors: ["The requested qty is not available"],
    });
    expect(viewLines(store.get())[0]).toMatchObject({ uid: "old", pending: false, failure: null });
  });

  it("closes the editor and marks the old line when the cart kept both", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("old", 2, "DRESS", "DRESS-OLIVE-S")), 0);
    actions.changeLine.mockResolvedValue({
      ok: false,
      reason: "kept",
      cart: cart(line("new", 2, "DRESS", "DRESS-SAND-M"), line("old", 2, "DRESS", "DRESS-OLIVE-S")),
      errors: [],
    });
    await expect(store.change("old", send, note)).resolves.toBeNull();
    const lines = viewLines(store.get());
    expect(lines.map((entry) => [entry.uid, entry.failure])).toEqual([
      ["new", null],
      ["old", "Kept"],
    ]);
  });

  it("answers a refusal with no message when Magento cannot be reached", async () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.seed(cart(line("old", 1)), 0);
    actions.changeLine.mockRejectedValue(new Error("network"));
    await expect(store.change("old", send, note)).resolves.toMatchObject({ ok: false, errors: [] });
  });
});

describe("setEditing (#547)", () => {
  it("keeps one line's editor open, and closing the drawer closes the drawer's", () => {
    const store = createCartStore({ unavailable: "Try again" });
    store.setEditing({ line: "a", compact: true });
    store.setEditing({ line: "b", compact: true });
    expect(store.get().editing).toEqual({ line: "b", compact: true });
    store.setOpen(false);
    expect(store.get().editing).toBeNull();
    store.setEditing({ line: "c", compact: false });
    store.setOpen(false);
    expect(store.get().editing).toEqual({ line: "c", compact: false });
  });
});

describe("the memory of the cart's lines (#562): the store's wiring", () => {
  const CART = "0123456789abcdef";
  const KEY = "sf_cart_known";
  let stored: Map<string, string>;
  const memory = () => JSON.parse(stored.get(KEY) ?? "null") as Record<string, unknown> | null;
  const keyed = (value: Cart, at = 5000): CartActionResult => ({
    ok: true,
    cart: value,
    errors: [],
    cartKey: CART,
    at,
  });
  const lost: CartActionResult = { ok: false, reason: "unavailable", cart: null, errors: [] };

  beforeEach(() => {
    stored = new Map();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => void stored.set(key, value),
        removeItem: (key: string) => void stored.delete(key),
      },
    });
    stored.set(
      KEY,
      JSON.stringify({ cart: CART, lines: ["a", "b", "c"], removed: [], read: "1000.x" }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("marks a removal before its request is sent, and keeps it when the answer is lost (A)", async () => {
    const store = createCartStore({ unavailable: "Unavailable" });
    const answer = deferred<CartActionResult>();
    actions.removeLine.mockReturnValue(answer.promise);
    const done = store.remove("c");
    expect(memory()?.removed).toEqual(["c"]);
    answer.resolve(lost);
    await done;
    expect(memory()?.removed).toEqual(["c"]);
    expect(memory()?.lines).toEqual(["a", "b", "c"]);
  });

  it("marks a change of options before its request is sent (A)", async () => {
    const store = createCartStore({ unavailable: "Unavailable" });
    const answer = deferred<CartActionResult>();
    const done = store.change(
      "b",
      () => answer.promise,
      () => null,
    );
    expect(memory()?.removed).toEqual(["b"]);
    answer.resolve(keyed(cart(line("a", 1), line("c", 1), line("n", 1))));
    await done;
    expect(memory()).toMatchObject({ lines: ["a", "c", "n"], removed: [], read: "5000.answer" });
  });

  it("counts a line an answer drops while the cart page watches, and forgets it (C)", async () => {
    const store = createCartStore({ unavailable: "Unavailable" });
    const stop = store.watchGone();
    actions.updateLine.mockResolvedValue(keyed(cart(line("a", 2), line("b", 1))));
    store.setQuantity("a", 2);
    await flush();
    expect(store.get().linesGone).toBe(1);
    expect(memory()?.lines).toEqual(["a", "b"]);
    stop();
  });

  it("keeps such a line for the cart page when no cart page watches", async () => {
    const store = createCartStore({ unavailable: "Unavailable" });
    actions.updateLine.mockResolvedValue(keyed(cart(line("a", 2), line("b", 1))));
    store.setQuantity("a", 2);
    await flush();
    expect(store.get().linesGone).toBe(0);
    expect(memory()?.lines).toEqual(["a", "b", "c"]);
  });

  it("does not count the line this browser removed", async () => {
    const store = createCartStore({ unavailable: "Unavailable" });
    const stop = store.watchGone();
    actions.removeLine.mockResolvedValue(keyed(cart(line("a", 1), line("b", 1))));
    await store.remove("c");
    expect(store.get().linesGone).toBe(0);
    expect(memory()).toMatchObject({ lines: ["a", "b"], removed: [] });
    stop();
  });

  it("writes the summary only when no action answered while it was on its way", async () => {
    const store = createCartStore({ unavailable: "Unavailable" });
    const seen = store.get().answers;
    actions.updateLine.mockResolvedValue(keyed(cart(line("a", 2), line("b", 1), line("c", 1))));
    store.setQuantity("a", 2);
    await flush();
    const other = "fedcba9876543210";
    store.noteSummary(
      { itemCount: 1, lineCount: 1, cart: true, cartKey: other, contents: cart(line("z", 1)) },
      seen,
    );
    expect(memory()?.cart).toBe(CART);
    store.noteSummary(
      { itemCount: 1, lineCount: 1, cart: true, cartKey: other, contents: cart(line("z", 1)) },
      store.get().answers,
    );
    expect(memory()).toMatchObject({ cart: other, lines: ["z"] });
  });
});
