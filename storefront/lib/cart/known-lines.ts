// The lines of the cart this browser last knew (#562): Magento 2.4.9 drops a line whose product was
// disabled or deleted from the cart it answers, with no error of its own, so the cart page tells
// the shopper by comparing Magento's lines with these. A storefront inference, never a fact about
// stock (spec 00 rule 17): a line removed on another device reads the same. Kept in the browser's
// own storage, never sent to the server; a browser without it (a private window, storage blocked)
// shows no message.

/** Whose cart the cart cookie names: a guest's, or the signed-in customer's. */
export type CartOwner = "guest" | "customer";

export type KnownLines = {
  readonly owner: CartOwner;
  /** The line uids this browser last knew in that cart. */
  readonly lines: readonly string[];
  /** The cart page's read these lines were last compared with, so an old read shown again is not. */
  readonly read: string | null;
};

/** The cart page's read of Magento's cart: its owner (null: no usable cart) and its lines. */
export type CartRead = {
  readonly owner: CartOwner | null;
  readonly lines: readonly string[];
  /** A new id for each read the server makes. */
  readonly read: string;
};

/**
 * The cart page's read against what the browser knew: `gone` when a line it knew in the same cart
 * is not in Magento's answer. Nothing is gone on the first read with no memory, after the owner
 * changed (a guest's cart merged into the customer's at sign-in, a sign-out), without a usable cart,
 * or when the same read is shown again (Back to the page).
 */
export function compareRead(
  known: KnownLines | null,
  read: CartRead,
): { readonly gone: boolean; readonly next: KnownLines | null } {
  if (read.owner === null) return { gone: false, next: null };
  const next: KnownLines = { owner: read.owner, lines: [...read.lines], read: read.read };
  if (known === null || known.owner !== read.owner) return { gone: false, next };
  if (known.read === read.read) return { gone: false, next: known };
  const answered = new Set(read.lines);
  return { gone: known.lines.some((uid) => !answered.has(uid)), next };
}

/**
 * A cart action's answer (an add, a quantity, a removal, a change of options, a coupon): the lines
 * it answered are known; `removed`, the line this browser removed or replaced, is forgotten. A
 * line Magento dropped by itself stays known, so the cart page still tells the shopper.
 */
export function afterAnswer(
  known: KnownLines | null,
  removed: string | null,
  lines: readonly string[],
): KnownLines | null {
  if (known === null) return null;
  const kept = known.lines.filter((uid) => uid !== removed);
  return { ...known, lines: [...new Set([...kept, ...lines])] };
}

/**
 * The badge's summary, read on every shop page: it seeds the memory when there is none and starts
 * it again when the owner changed or there is no cart; otherwise it changes nothing, so a line
 * Magento dropped is still known when the cart page compares.
 */
export function afterSummary(
  known: KnownLines | null,
  summary: { readonly owner: CartOwner; readonly cart: boolean; readonly lines: readonly string[] },
): KnownLines | null {
  if (!summary.cart) return { owner: summary.owner, lines: [], read: null };
  if (known === null || known.owner !== summary.owner) {
    return { owner: summary.owner, lines: [...summary.lines], read: null };
  }
  return known;
}

const STORAGE_KEY = "sf_cart_known";
const MAX_LINES = 200;

/** The stored value, checked by hand (no Zod in the browser, spec 00 section 3.1); null if unusable. */
export function parseKnown(value: string | null): KnownLines | null {
  if (!value) return null;
  try {
    const data: unknown = JSON.parse(value);
    if (typeof data !== "object" || data === null) return null;
    const { owner, lines, read } = data as Record<string, unknown>;
    if (owner !== "guest" && owner !== "customer") return null;
    if (!Array.isArray(lines) || lines.length > MAX_LINES) return null;
    if (!lines.every((uid) => typeof uid === "string" && uid.length > 0 && uid.length <= 64)) {
      return null;
    }
    if (read !== null && (typeof read !== "string" || read.length > 64)) return null;
    return { owner, lines: lines as string[], read };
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
