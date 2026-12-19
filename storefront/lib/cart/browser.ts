import { addToCart, applyCoupon, removeCoupon, removeLine, updateLine } from "@/lib/cart/action";
import { addedQuantity, raisesLine } from "@/lib/cart/buy-item";
import {
  afterAnswer,
  afterSummary,
  forget,
  markRemoved,
  readKnown,
  writeKnown,
} from "@/lib/cart/known-lines";
import type { AddToCartInput } from "@/lib/cart/input";
import { EMPTY_CART_SUMMARY, NO_CHOICE } from "@/lib/cart/types";
import type { AddedProduct, Cart, CartActionResult, CartLine, CartSummary } from "@/lib/cart/types";

// The cart's client state (spec 05, section 4.2): the confirmed cart from the last action's answer,
// an optimistic overlay, and a pending set per line. One store per CartProvider, so nothing lives at
// module scope (spec 00 rule 14). The browser never multiplies or adds prices (rule 17): a line
// whose quantity is pending reads "Updating…" for its total, and so do the cart's totals while any
// change is in flight. Clicks on one line are coalesced: one request at a time per line, and when it
// answers, the last quantity chosen meanwhile is sent once (spec 05 check 7). Next.js dispatches
// Server Actions one at a time, so answers arrive in the order they were sent.

/** A line as the views draw it: Magento's line, or the one being added. */
export type ViewLine = CartLine & {
  /** Its quantity (or the whole line, while being added) waits for Magento. */
  readonly pending: boolean;
  /** Not yet in Magento's cart: shown while the add is on its way. */
  readonly optimistic: boolean;
  /** An add to this line is on its way: its quantity cannot be changed until it answers. */
  readonly locked: boolean;
  /** The message of a change Magento refused, shown on the line. */
  readonly failure: string | null;
  /** The line the last add went to, highlighted until the next change. */
  readonly added: boolean;
};

type LineState = {
  /** The quantity the shopper asked for, until Magento's answer agrees; null when none is pending. */
  readonly wanted: number | null;
  readonly inFlight: boolean;
  readonly removing: boolean;
  /** A new choice of the line's options is on its way (#547). */
  readonly changing: boolean;
  readonly failure: string | null;
};

type PendingAdd = {
  readonly product: AddedProduct;
  readonly quantity: number;
  /** The existing line it raises, when the same product and choice is already in the cart. */
  readonly line: string | null;
  /** It raises a line of the same choice, when the cart has one (`raisesLine`). */
  readonly raises: boolean;
  /** Its drawer waits for the page's own read of the cart (#584). */
  readonly held: boolean;
};

export type CartSnapshot = {
  /** The cart as Magento last answered it; null until a cart view or an action has read it. */
  readonly cart: Cart | null;
  readonly lines: Readonly<Record<string, LineState>>;
  readonly adding: PendingAdd | null;
  /** The last add: the line it went to and what to announce, or Magento's refusal. */
  readonly added:
    | { readonly ok: true; readonly line: string | null; readonly product: AddedProduct }
    | { readonly ok: false; readonly product: AddedProduct; readonly message: string }
    | null;
  /** The line a change of options made (#547), highlighted until the next change. */
  readonly changed: string | null;
  /**
   * How many times a cart action's answer has dropped lines this browser knew and did not remove,
   * while the cart page was showing (#562): the page raises its toast when it grows.
   */
  readonly linesGone: number;
  /** The line whose editor is open, and in which view: one line edits at a time (#547). */
  readonly editing: { readonly line: string; readonly compact: boolean } | null;
  readonly coupon: { readonly pending: boolean; readonly failure: string | null };
  /** Changes on their way to Magento. */
  readonly inFlight: number;
  /** How many of Magento's carts the store has taken in from actions: a cart view's read is seeded only if none has arrived since it was rendered. */
  readonly answers: number;
  /**
   * The page's own read of the cart is on its way (`CartProvider`, #584): an add pressed meanwhile
   * opens the drawer only once that read has answered, so the drawer opens with the cart's lines.
   */
  readonly reading: boolean;
  readonly open: boolean;
};

export type CartMessages = {
  /** Shown when Magento could not be reached or answered without a message. */
  readonly unavailable: string;
};

/**
 * Where a cart action that found the session expired sends the browser (spec 05 section 3): sign-in,
 * which says so, and back to the page the shopper was on afterwards.
 */
export function expiredSignInPath(current: string): string {
  return `/sign-in?${new URLSearchParams({ expired: "1", next: current })}`;
}

/** The hard navigation to sign-in (spec 00 rule 18); a unit test passes its own. */
function goToSignIn(): void {
  window.location.assign(expiredSignInPath(window.location.pathname + window.location.search));
}

const IDLE_LINE: LineState = {
  wanted: null,
  inFlight: false,
  removing: false,
  changing: false,
  failure: null,
};

export const INITIAL_SNAPSHOT: CartSnapshot = {
  cart: null,
  lines: {},
  adding: null,
  added: null,
  changed: null,
  editing: null,
  linesGone: 0,
  coupon: { pending: false, failure: null },
  inFlight: 0,
  answers: 0,
  reading: false,
  open: false,
};

const UNREACHABLE: CartActionResult = { ok: false, reason: "unavailable", cart: null, errors: [] };

/** An action whose request failed (the network, a deploy in between) answers as Magento being away. */
async function settle(action: Promise<CartActionResult>): Promise<CartActionResult> {
  try {
    return await action;
  } catch {
    return UNREACHABLE;
  }
}

function sameChoice(line: CartLine, product: AddedProduct): boolean {
  return line.sku === product.sku && line.variantSku === product.variantSku;
}

/**
 * The line an add went to: for a simple or configurable product the line of the same choice; for
 * a bundle, grouped or downloadable product, whose choice the line does not name, the newest line
 * that is new or holds more than before (D-144). With no cart read before the add, every line looks
 * new, so only a line of the SKU added counts.
 */
function addedLineOf(
  before: Cart | null,
  after: Cart | null,
  input: AddToCartInput,
  product: AddedProduct,
): string | null {
  if (!after) return null;
  if (raisesLine(input, product)) {
    return after.lines.find((line) => sameChoice(line, product))?.uid ?? null;
  }
  if (!before) {
    const skus = new Set(
      input.kind === "grouped" ? input.children.map((child) => child.sku) : [input.sku],
    );
    return after.lines.find((line) => skus.has(line.sku))?.uid ?? null;
  }
  const earlier = new Map(before.lines.map((line) => [line.uid, line.quantity]));
  return (
    after.lines.find((line) => {
      const quantity = earlier.get(line.uid);
      return quantity === undefined || line.quantity > quantity;
    })?.uid ?? null
  );
}

/** The lines the views draw, newest first, with the pending overlay applied. */
export function viewLines(snapshot: CartSnapshot): ViewLine[] {
  const { cart, adding, added } = snapshot;
  const addedLine = added?.ok ? added.line : null;
  const lines: ViewLine[] = (cart?.lines ?? []).flatMap((line) => {
    const state = snapshot.lines[line.uid] ?? IDLE_LINE;
    if (state.removing) return [];
    const raised = adding?.line === line.uid ? adding.quantity : 0;
    const quantity = (state.wanted ?? line.quantity) + raised;
    const pending = state.wanted !== null || raised > 0 || state.changing;
    return [
      {
        ...line,
        quantity,
        pending,
        optimistic: false,
        // A line whose new choice is on its way looks as it was (the edit boards); the store
        // ignores its quantity and Remove meanwhile.
        locked: raised > 0,
        failure: state.failure,
        added: line.uid === addedLine || line.uid === snapshot.changed,
      },
    ];
  });
  if (adding && adding.line === null) {
    const { product } = adding;
    lines.unshift({
      uid: "",
      sku: product.sku,
      variantSku: product.variantSku,
      name: product.name,
      urlKey: product.urlKey,
      image: product.image,
      options: product.options,
      kind: "simple",
      choice: NO_CHOICE,
      quantity: adding.quantity,
      unitPrice: 0,
      rowTotal: 0,
      errors: [],
      pending: true,
      optimistic: true,
      locked: true,
      failure: null,
      added: true,
    });
  }
  return lines;
}

/** Whether anything the totals depend on is on its way: they read "Updating…" meanwhile. */
export function isUpdating(snapshot: CartSnapshot): boolean {
  return (
    snapshot.inFlight > 0 ||
    snapshot.adding !== null ||
    Object.values(snapshot.lines).some(
      (line) => line.wanted !== null || line.removing || line.changing,
    )
  );
}

/**
 * The badge's count: Magento's, raised by an add on its way. Before the store knows the cart (a
 * page that has not read it), the count the browser read stands in for Magento's; before that has
 * answered too, an add on its way counts alone, so an early add shows at once (it waits behind the
 * summary's request, D-112); null when nothing is known.
 */
export function viewCount(
  snapshot: CartSnapshot,
  requestCount: number | null = null,
): number | null {
  const known = snapshot.cart?.quantity ?? requestCount;
  if (known === null) return snapshot.adding?.quantity ?? null;
  return known + (snapshot.adding?.quantity ?? 0);
}

export type CartStore = ReturnType<typeof createCartStore>;

export function createCartStore(messages: CartMessages, onExpired: () => void = goToSignIn) {
  let snapshot = INITIAL_SNAPSHOT;
  /** How many cart pages are watching for lines an answer drops (#562). */
  let watching = 0;
  const listeners = new Set<() => void>();

  function set(next: CartSnapshot) {
    snapshot = next;
    for (const listener of listeners) listener();
  }

  function patchLine(uid: string, patch: Partial<LineState>) {
    const current = snapshot.lines[uid] ?? IDLE_LINE;
    set({ ...snapshot, lines: { ...snapshot.lines, [uid]: { ...current, ...patch } } });
  }

  /**
   * Takes Magento's answer in: its cart, when it sent one. Lines it no longer has are forgotten. An
   * answer that the session expired sends the browser to sign-in. The browser's memory of the cart's
   * lines (#562) learns the answer's lines; a line it knew that the answer dropped, and this browser
   * did not remove, is told on the cart page while it shows (`watchGone`), else left for its next
   * read.
   */
  function confirm(result: CartActionResult) {
    if (!result.ok && result.reason === "expired") onExpired();
    let gone = false;
    if (result.cart && typeof window !== "undefined") {
      const lines = result.cart.lines.map((line) => line.uid);
      const answer = afterAnswer(readKnown(), { cart: result.cartKey, lines, at: result.at });
      gone = watching > 0 && answer.gone.length > 0;
      writeKnown(gone ? forget(answer.next, answer.gone) : answer.next);
    }
    const cart = result.cart ?? snapshot.cart;
    const known = new Set((cart?.lines ?? []).map((line) => line.uid));
    const lines = Object.fromEntries(
      Object.entries(snapshot.lines).filter(([uid]) => known.has(uid)),
    );
    set({
      ...snapshot,
      cart,
      lines,
      inFlight: snapshot.inFlight - 1,
      answers: snapshot.answers + (result.cart ? 1 : 0),
      linesGone: snapshot.linesGone + (gone ? 1 : 0),
    });
  }

  /** Before a removal or a change of options is sent (#562): its line is this browser's doing. */
  function removing(uid: string) {
    if (typeof window !== "undefined") writeKnown(markRemoved(readKnown(), uid));
  }

  /**
   * The session expired: `confirm` has sent the browser to sign-in, so the change shows no failure
   * ("Try again" for a change that will not be tried again) and stays as it is until the page goes.
   */
  function expired(result: CartActionResult): boolean {
    return !result.ok && result.reason === "expired";
  }

  function failureOf(result: CartActionResult): string {
    return result.errors[0] ?? messages.unavailable;
  }

  async function sendQuantity(uid: string) {
    const state = snapshot.lines[uid];
    if (!state || state.wanted === null || state.inFlight) return;
    const quantity = state.wanted;
    patchLine(uid, { inFlight: true, failure: null });
    set({ ...snapshot, inFlight: snapshot.inFlight + 1 });
    const result = await settle(updateLine({ line: uid, quantity }));
    confirm(result);
    if (expired(result)) return;
    const after = snapshot.lines[uid];
    if (!after) return;
    // Magento answers a quantity it will not take (not enough stock) with the line unchanged and
    // its message on the line, in that answer only.
    const answered = result.cart?.lines.find((line) => line.uid === uid);
    if (result.ok && answered && answered.quantity !== quantity) {
      patchLine(uid, {
        wanted: null,
        inFlight: false,
        failure: answered.errors[0] ?? messages.unavailable,
      });
      return;
    }
    if (!result.ok) {
      // Rolled back to Magento's quantity, with Magento's message on the line.
      patchLine(uid, { wanted: null, inFlight: false, failure: failureOf(result) });
      return;
    }
    if (after.wanted === quantity) {
      patchLine(uid, { wanted: null, inFlight: false });
      return;
    }
    patchLine(uid, { inFlight: false });
    await sendQuantity(uid);
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => snapshot,

    /**
     * A cart view's server read, taken in only when no action has answered since the view was first
     * rendered (`seen`, the store's `answers` then) and none is on its way. A view shown again (Back
     * to a page Next.js kept hidden) brings its old read; the store's newer cart stays.
     */
    seed(cart: Cart, seen: number) {
      if (snapshot.answers === seen && snapshot.inFlight === 0 && snapshot.adding === null) {
        set({ ...snapshot, cart });
      }
    },

    /**
     * The badge's summary has answered (#562): it seeds the memory of the cart's lines, or starts it
     * again for another cart, unless it failed or an action answered since it was asked for
     * (`seen`, the store's `answers` then): that answer is newer.
     */
    noteSummary(summary: CartSummary, seen: number) {
      if (summary.failed || snapshot.answers !== seen || typeof window === "undefined") return;
      writeKnown(
        afterSummary(readKnown(), {
          cart: summary.cartKey ?? null,
          lines: summary.contents?.lines.map((line) => line.uid) ?? [],
        }),
      );
    },

    /**
     * The cart page shows (#562): while it does, an answer that drops a line raises its toast. Returns
     * the function that stops watching.
     */
    watchGone(): () => void {
      watching += 1;
      return () => {
        watching -= 1;
      };
    },

    /** The page's own read of the cart has started (`CartProvider`, #584). */
    startReading() {
      set({ ...snapshot, reading: true });
    },

    /**
     * The page's own read of the cart has answered (#584): its cart, taken in when no action has
     * answered since the read started (`seen`, the store's `answers` then), or null when it could
     * not be read. An add pressed while it was on its way now finds the line it raises, and the
     * drawer it waited for opens.
     */
    know(cart: Cart | null, seen: number) {
      const fresh = cart !== null && snapshot.answers === seen ? cart : null;
      const { adding } = snapshot;
      const line =
        fresh && adding && adding.line === null && adding.raises
          ? (fresh.lines.find((entry) => sameChoice(entry, adding.product))?.uid ?? null)
          : null;
      set({
        ...snapshot,
        ...(fresh && { cart: fresh }),
        ...(adding && line && { adding: { ...adding, line } }),
        reading: false,
        // Only the drawer an add was holding opens: one the shopper closed stays closed.
        open: snapshot.open || adding?.held === true,
      });
    },

    setOpen(open: boolean) {
      // Closing ends the last add's announcement and highlight, and the drawer's open editor.
      set({
        ...snapshot,
        open,
        ...(!open && {
          added: null,
          changed: null,
          editing: snapshot.editing?.compact ? null : snapshot.editing,
        }),
      });
    },

    /** Dismiss on a refused add's line (#546): the drawer shows the cart without it. */
    dismissAdded() {
      if (snapshot.added?.ok === false) set({ ...snapshot, added: null });
    },

    /**
     * Opens a line's editor in one view, closing any other; null closes it. Opening one ends the
     * last add's announcement and highlight, as the edit boards draw it (#547).
     */
    setEditing(editing: { readonly line: string; readonly compact: boolean } | null) {
      set({ ...snapshot, editing, ...(editing && { added: null, changed: null }) });
    },

    /**
     * `waitForCart`: the buy box's add, whose button shows its spinner, keeps the drawer closed
     * while the page's own read of the cart is on its way (#584); others open it at once.
     */
    async add(input: AddToCartInput, product: AddedProduct, { waitForCart = false } = {}) {
      // One add at a time (the button is disabled meanwhile): a second one would lose the first's
      // pending line.
      if (snapshot.adding !== null) return;
      const raises = raisesLine(input, product);
      const existing = raises
        ? snapshot.cart?.lines.find((line) => sameChoice(line, product))
        : undefined;
      // While the page's own read of the cart is on its way, the drawer waits for it (#584).
      const held = waitForCart && snapshot.reading && snapshot.cart === null;
      set({
        ...snapshot,
        open: !held,
        adding: {
          product,
          quantity: addedQuantity(input),
          line: existing?.uid ?? null,
          raises,
          held,
        },
        added: null,
        inFlight: snapshot.inFlight + 1,
      });
      const result = await settle(addToCart(input));
      if (expired(result)) {
        confirm(result);
        return;
      }
      // The cart before the add: the page's own read may have answered while the add waited.
      const before = snapshot.cart;
      const line = addedLineOf(before, result.cart ?? before, input, product);
      confirm(result);
      set({
        ...snapshot,
        // An add that waited for a read which has not answered opens the drawer on its own answer.
        open: snapshot.open || (held && snapshot.reading),
        reading: false,
        adding: null,
        added: result.ok
          ? { ok: true, line, product }
          : { ok: false, product, message: failureOf(result) },
      });
    },

    setQuantity(uid: string, quantity: number) {
      // The line an add is raising waits for that add (its quantity would count the add twice);
      // a line being changed waits for its change (#547), which replaces it.
      if (snapshot.adding?.line === uid || snapshot.lines[uid]?.changing) return;
      patchLine(uid, { wanted: quantity, failure: null });
      set({ ...snapshot, added: null, changed: null });
      void sendQuantity(uid);
    },

    async remove(uid: string) {
      if (snapshot.adding?.line === uid || snapshot.lines[uid]?.changing) return;
      patchLine(uid, { removing: true, failure: null });
      set({ ...snapshot, added: null, changed: null, inFlight: snapshot.inFlight + 1 });
      removing(uid);
      const result = await settle(removeLine({ line: uid }));
      confirm(result);
      if (expired(result)) return;
      if (!result.ok && snapshot.lines[uid]) {
        patchLine(uid, { removing: false, failure: failureOf(result) });
      }
    },

    /**
     * Changes a line's options (#547): `send` is the line editor's request, so the cart's first
     * load carries none of it. The line and the totals read "Updating…" meanwhile, and the line
     * takes no other change. Answers null when the change is made (`kept` and `raised` are: the
     * new line is there) or the session ended, else the result, for the editor's message; `note`
     * gives the old line's message for the answer. The new line is highlighted until the next
     * change.
     */
    async change(
      uid: string,
      send: () => Promise<CartActionResult>,
      note: (result: CartActionResult) => string | null,
    ): Promise<CartActionResult | null> {
      if (snapshot.adding?.line === uid || snapshot.lines[uid]?.changing) return null;
      const before = new Set((snapshot.cart?.lines ?? []).map((line) => line.uid));
      patchLine(uid, { changing: true, failure: null });
      set({ ...snapshot, added: null, changed: null, inFlight: snapshot.inFlight + 1 });
      removing(uid);
      const result = await settle(send());
      confirm(result);
      if (expired(result)) return null;
      const made = result.ok || result.reason === "kept" || result.reason === "raised";
      const fresh = made ? result.cart?.lines.find((line) => !before.has(line.uid)) : undefined;
      if (snapshot.lines[uid]) patchLine(uid, { changing: false, failure: note(result) });
      if (fresh) set({ ...snapshot, changed: fresh.uid });
      return made ? null : result;
    },

    /**
     * `send` wraps the action's request (the bot check's client half, `coupon.tsx`). Answers
     * Magento's message when the code is refused, null when it is applied; the form shows it on its
     * field (D-121).
     */
    async applyCoupon(
      code: string,
      send: (request: () => Promise<CartActionResult>) => Promise<CartActionResult> = (request) =>
        request(),
    ): Promise<string | null> {
      set({
        ...snapshot,
        coupon: { pending: true, failure: null },
        inFlight: snapshot.inFlight + 1,
      });
      // `send` runs inside the promise, so a throw of its own (the bot check failing to load) is
      // settled as Magento being away, like a failed request.
      const result = await settle(Promise.resolve().then(() => send(() => applyCoupon({ code }))));
      confirm(result);
      set({ ...snapshot, coupon: { pending: false, failure: null } });
      return result.ok || expired(result) ? null : failureOf(result);
    },

    async removeCoupon() {
      set({
        ...snapshot,
        coupon: { pending: true, failure: null },
        inFlight: snapshot.inFlight + 1,
      });
      const result = await settle(removeCoupon());
      confirm(result);
      set({
        ...snapshot,
        coupon: {
          pending: false,
          failure: result.ok || expired(result) ? null : failureOf(result),
        },
      });
    },
  };
}

/**
 * The badge's summary from its loader (the Server Action): a load that fails (the connection
 * dropped, a deploy's skew, a server error) is a failed summary, never an empty cart (D-123).
 */
export function loadSummary(load: () => Promise<CartSummary>): Promise<CartSummary> {
  return load().catch(() => ({ ...EMPTY_CART_SUMMARY, failed: true }));
}
