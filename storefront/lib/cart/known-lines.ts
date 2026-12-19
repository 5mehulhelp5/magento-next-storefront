// The lines of the cart this browser last knew (#562, D-203): Magento 2.4.9 drops a line whose
// product was disabled or deleted from the cart it answers, with no error of its own, so the cart
// page tells the shopper by comparing Magento's lines with these. A storefront inference, never a
// fact about stock (spec 00 rule 17): a line removed on another device reads the same. Kept in the
// browser's own storage, never sent to the server; a browser without it (a private window, storage
// blocked) shows no message.

export type KnownLines = {
  /**
   * Which cart the lines are of: the server's keyed hash of its masked ID (`cart-key.ts`), never
   * the ID. Null without a cart. Another cart (a guest's merged into the customer's at sign-in, a
   * cart Magento no longer had) starts the memory again.
   */
  readonly cart: string | null;
  /** The line uids this browser last knew in that cart. */
  readonly lines: readonly string[];
  /**
   * Lines this browser asked to remove or replace, written before the request is sent: a line
   * missing from a later answer that is one of these is never "gone", even when the request's
   * answer was lost (the connection dropped after Magento removed it).
   */
  readonly removed: readonly string[];
  /**
   * The server time of the newest read or answer the memory holds (`<ms>.<uuid>`, or
   * `<ms>.answer`): no read older than it is compared, so a read taken before a removal and shown
   * after it (Back, another tab) does not teach the removed line again.
   */
  readonly read: string | null;
};

/** The cart page's read of Magento's cart: which cart (null: no usable cart) and its lines. */
export type CartRead = {
  readonly cart: string | null;
  readonly lines: readonly string[];
  /** The read's id: the server's time in ms, a dot and a uuid; "none" without a usable cart. */
  readonly read: string;
};

/** A cart action's answer: which cart (absent without one), its lines and the server's time. */
export type CartAnswer = {
  readonly cart: string | undefined;
  readonly lines: readonly string[];
  readonly at: number | undefined;
};

const MAX_LINES = 200;

/** A read's server time, or -1 for none (no usable cart, or an unreadable id). */
function readTime(read: string | null): number {
  const time = Number(read?.split(".")[0]);
  return read === null || !Number.isFinite(time) ? -1 : time;
}

const unique = (uids: readonly string[]) => [...new Set(uids)].slice(-MAX_LINES);

/**
 * The cart page's read against what the browser knew: `gone` when a line it knew in the same cart
 * is not in Magento's answer and this browser did not remove it. Nothing is gone on the first read
 * with no memory, for another cart, without a usable cart (the summary changes the memory then), or
 * for a read no newer than the memory (the same read, an older one that Back shows again, or one
 * taken before an answer the memory already holds).
 */
export function compareRead(
  known: KnownLines | null,
  read: CartRead,
): { readonly gone: boolean; readonly next: KnownLines | null } {
  const time = readTime(read.read);
  if (read.cart === null || time < 0) return { gone: false, next: known };
  if (known !== null && time <= readTime(known.read)) return { gone: false, next: known };
  const answered = new Set(read.lines);
  if (known === null || known.cart !== read.cart) {
    return {
      gone: false,
      next: { cart: read.cart, lines: [...read.lines], removed: [], read: read.read },
    };
  }
  const removed = new Set(known.removed);
  return {
    gone: known.lines.some((uid) => !answered.has(uid) && !removed.has(uid)),
    next: {
      cart: read.cart,
      lines: [...read.lines],
      // A removal whose line is still there (its answer lost before Magento took it, or a read
      // taken before it) stays marked; one Magento confirmed is done.
      removed: known.removed.filter((uid) => answered.has(uid)),
      read: read.read,
    },
  };
}

/** Before a removal or a change of options is sent: its line is this browser's own doing. */
export function markRemoved(known: KnownLines | null, uid: string): KnownLines | null {
  return known === null ? null : { ...known, removed: unique([...known.removed, uid]) };
}

/**
 * A cart action's answer (an add, a quantity, a removal, a change of options, a coupon) for the
 * same cart: `gone` lists the lines the memory knew that the answer no longer has and this browser
 * did not remove (Magento dropped them while answering, a product disabled meanwhile). The next
 * memory keeps them, so the cart page can still say so; `forget` drops them once it has. The
 * answer's lines are learnt, and its time is the newest the memory holds. An answer from another
 * cart starts the memory again; one without a cart changes nothing.
 */
export function afterAnswer(
  known: KnownLines | null,
  answer: CartAnswer,
): { readonly gone: readonly string[]; readonly next: KnownLines | null } {
  if (answer.cart === undefined) return { gone: [], next: known };
  const read =
    answer.at !== undefined && answer.at > readTime(known?.read ?? null)
      ? `${answer.at}.answer`
      : (known?.read ?? null);
  if (known === null || known.cart !== answer.cart) {
    return {
      gone: [],
      next: { cart: answer.cart, lines: unique(answer.lines), removed: [], read },
    };
  }
  const answered = new Set(answer.lines);
  const removed = new Set(known.removed);
  const gone = known.lines.filter((uid) => !answered.has(uid) && !removed.has(uid));
  return {
    gone,
    next: {
      cart: known.cart,
      lines: unique([
        ...known.lines.filter((uid) => !removed.has(uid) || answered.has(uid)),
        ...answer.lines,
      ]),
      removed: known.removed.filter((uid) => answered.has(uid)),
      read,
    },
  };
}

/** The memory without these lines: the cart page has told the shopper they are gone. */
export function forget(known: KnownLines | null, uids: readonly string[]): KnownLines | null {
  if (known === null || uids.length === 0) return known;
  const dropped = new Set(uids);
  return { ...known, lines: known.lines.filter((uid) => !dropped.has(uid)) };
}

/**
 * The badge's summary, read on every shop page: it seeds the memory when there is none, starts it
 * again for another cart, and empties it when the visitor's cart is gone; for the same cart it
 * changes nothing, so a line Magento dropped is still known when the cart page compares. A visitor
 * who never had a cart gets no memory. The newest time stays, so no older read is compared.
 */
export function afterSummary(
  known: KnownLines | null,
  summary: { readonly cart: string | null; readonly lines: readonly string[] },
): KnownLines | null {
  if (summary.cart === null && known === null) return null;
  if (known !== null && known.cart !== null && known.cart === summary.cart) return known;
  return {
    cart: summary.cart,
    lines: summary.cart === null ? [] : unique(summary.lines),
    removed: [],
    read: known?.read ?? null,
  };
}

const STORAGE_KEY = "sf_cart_known";

const isUid = (uid: unknown) => typeof uid === "string" && uid.length > 0 && uid.length <= 64;

/** The stored value, checked by hand (no Zod in the browser, spec 00 section 3.1); null if unusable. */
export function parseKnown(value: string | null): KnownLines | null {
  if (!value) return null;
  try {
    const data: unknown = JSON.parse(value);
    if (typeof data !== "object" || data === null) return null;
    const { cart, lines, removed, read } = data as Record<string, unknown>;
    if (cart !== null && (typeof cart !== "string" || !/^[0-9a-f]{16}$/.test(cart))) return null;
    for (const list of [lines, removed]) {
      if (!Array.isArray(list) || list.length > MAX_LINES || !list.every(isUid)) return null;
    }
    if (read !== null && (typeof read !== "string" || read.length > 64)) return null;
    return { cart, lines: lines as string[], removed: removed as string[], read };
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
