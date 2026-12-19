// The lines of the cart this browser last knew (#562): Magento 2.4.9 drops a line whose product was
// disabled or deleted from the cart it answers, with no error of its own, so the cart page tells
// the shopper by comparing Magento's lines with these. A storefront inference, never a fact about
// stock (spec 00 rule 17): a line removed on another device reads the same. Kept in the browser's
// own storage, never sent to the server; a browser without it (a private window, storage blocked)
// shows no message.

export type KnownLines = {
  /**
   * Which cart the lines are of: the server's hash of its masked ID (`cart-key.ts`), never the ID.
   * Null without a cart. A new cart (a guest's merged into the customer's at sign-in, a sign-out,
   * a cart Magento no longer had) is another key, and the memory starts again.
   */
  readonly cart: string | null;
  /** The line uids this browser last knew in that cart. */
  readonly lines: readonly string[];
  /** The newest cart page read compared (`<server time in ms>.<uuid>`), so no older one is. */
  readonly read: string | null;
};

/** The cart page's read of Magento's cart: which cart (null: no usable cart) and its lines. */
export type CartRead = {
  readonly cart: string | null;
  readonly lines: readonly string[];
  /** The read's id: the server's time in ms, a dot and a uuid; "none" without a usable cart. */
  readonly read: string;
};

/** A read's server time, or -1 for none (no usable cart, or an unreadable id). */
function readTime(read: string | null): number {
  const time = Number(read?.split(".")[0]);
  return read === null || !Number.isFinite(time) ? -1 : time;
}

/**
 * The cart page's read against what the browser knew: `gone` when a line it knew in the same cart
 * is not in Magento's answer. Nothing is gone on the first read with no memory, for another cart,
 * without a usable cart (the summary changes the memory then), or for a read no newer than the last
 * one compared (the same read, or an older one that Back shows again).
 */
export function compareRead(
  known: KnownLines | null,
  read: CartRead,
): { readonly gone: boolean; readonly next: KnownLines | null } {
  const time = readTime(read.read);
  if (read.cart === null || time < 0) return { gone: false, next: known };
  if (known !== null && time <= readTime(known.read)) return { gone: false, next: known };
  const next: KnownLines = { cart: read.cart, lines: [...read.lines], read: read.read };
  if (known === null || known.cart !== read.cart) return { gone: false, next };
  const answered = new Set(read.lines);
  return { gone: known.lines.some((uid) => !answered.has(uid)), next };
}

/**
 * A cart action's answer (an add, a quantity, a removal, a change of options, a coupon): the lines
 * it answered are known; `removed`, the line this browser removed or replaced, is forgotten. A
 * line Magento dropped by itself stays known, so the cart page still tells the shopper. An answer
 * from another cart starts the memory again with its lines.
 */
export function afterAnswer(
  known: KnownLines | null,
  removed: string | null,
  answer: { readonly cart: string | undefined; readonly lines: readonly string[] },
): KnownLines | null {
  if (answer.cart === undefined) return known;
  if (known === null || known.cart !== answer.cart) {
    return { cart: answer.cart, lines: [...answer.lines], read: known?.read ?? null };
  }
  const kept = known.lines.filter((uid) => uid !== removed);
  return { ...known, lines: [...new Set([...kept, ...answer.lines])] };
}

/**
 * The badge's summary, read on every shop page: it seeds the memory when there is none, starts it
 * again for another cart, and empties it without one; for the same cart it changes nothing, so a
 * line Magento dropped is still known when the cart page compares. The newest read stays, so Back
 * to an older cart page is never compared.
 */
export function afterSummary(
  known: KnownLines | null,
  summary: { readonly cart: string | null; readonly lines: readonly string[] },
): KnownLines | null {
  if (known !== null && known.cart !== null && known.cart === summary.cart) return known;
  return {
    cart: summary.cart,
    lines: summary.cart === null ? [] : [...summary.lines],
    read: known?.read ?? null,
  };
}

const STORAGE_KEY = "sf_cart_known";
const MAX_LINES = 200;

/** The stored value, checked by hand (no Zod in the browser, spec 00 section 3.1); null if unusable. */
export function parseKnown(value: string | null): KnownLines | null {
  if (!value) return null;
  try {
    const data: unknown = JSON.parse(value);
    if (typeof data !== "object" || data === null) return null;
    const { cart, lines, read } = data as Record<string, unknown>;
    if (cart !== null && (typeof cart !== "string" || !/^[0-9a-f]{16}$/.test(cart))) return null;
    if (!Array.isArray(lines) || lines.length > MAX_LINES) return null;
    if (!lines.every((uid) => typeof uid === "string" && uid.length > 0 && uid.length <= 64)) {
      return null;
    }
    if (read !== null && (typeof read !== "string" || read.length > 64)) return null;
    return { cart, lines: lines as string[], read };
  } catch {
    return null;
  }
}

/** In the browser: the memory, or null (none, unusable, or storage unavailable). */
export function readKnown(): KnownLines | null {
  try {
    return parseKnown(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** In the browser: writes the memory, or removes it for null; storage that refuses is ignored. */
export function writeKnown(known: KnownLines | null): void {
  try {
    if (known === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(known));
  } catch {
    // A private window or blocked storage: the cart page then shows no message.
  }
}
