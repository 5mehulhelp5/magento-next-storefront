import { mergeGuestWishlist } from "./action";
import { MAX_GUEST_WISHLIST } from "./types";

// A guest's wishlist (spec 05 section 5, D-165): the SKUs of the products kept, newest last, in
// the browser's local storage under one key. It never reaches the server until the visitor signs
// in, when `mergeGuestWishlistNow` sends it to `mergeGuestWishlist` and empties it once Magento has
// taken it. Storage that is full, off or not allowed reads as an empty list and keeps nothing.

const KEY = "sf_wishlist";
const SKU_MAX = 64;
/** How long a sign-in waits for the merge before it navigates anyway (the next try merges). */
const MERGE_WAIT_MS = 3000;
/** The Web Locks name the merges of this browser take in turn. */
const MERGE_LOCK = "sf_wishlist_merge";

function parse(text: string | null): string[] {
  if (!text) return [];
  try {
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value)) return [];
    const skus = value.filter(
      (sku): sku is string => typeof sku === "string" && sku.length > 0 && sku.length <= SKU_MAX,
    );
    return [...new Set(skus)].slice(-MAX_GUEST_WISHLIST);
  } catch {
    return [];
  }
}

export function readGuestWishlist(): string[] {
  try {
    return parse(window.localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

function write(skus: readonly string[]): void {
  try {
    if (skus.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(skus.slice(-MAX_GUEST_WISHLIST)));
  } catch {
    // Storage full, off or not allowed: the guest's wishlist is not kept.
  }
}

/** Keeps a product in the guest's wishlist; the oldest goes when it is full. */
export function addGuestSku(sku: string): void {
  write([...readGuestWishlist().filter((kept) => kept !== sku), sku]);
}

export function removeGuestSku(sku: string): void {
  write(readGuestWishlist().filter((kept) => kept !== sku));
}

/**
 * Sends the guest's wishlist into the signed-in customer's, and empties it once Magento has taken
 * it (or refused it as a whole, which a retry would not change). Nothing is sent when it is empty,
 * and a merge already running in this browser goes first. Waits at most `MERGE_WAIT_MS`, the wait
 * for that merge included, and one that gave up while waiting sends nothing later; a failure keeps
 * the list for the next try (the wishlist page and the product page's heart try again). True when
 * the list is empty afterwards.
 */
export async function mergeGuestWishlistNow(): Promise<boolean> {
  if (readGuestWishlist().length === 0) return true;
  const gaveUp = new AbortController();
  const waited = new Promise<false>((resolve) =>
    window.setTimeout(() => {
      gaveUp.abort();
      resolve(false);
    }, MERGE_WAIT_MS),
  );
  return Promise.race([oneMergeAtATime(mergeOnce, gaveUp.signal), waited]);
}

/**
 * Runs the merges of this browser one after the other (#616): two that overlapped would each read
 * the customer's wishlist before either added, and each add the same products, which Magento then
 * counts twice. The next one reads the list again and finds what the first took gone. Without the
 * Web Locks API, or when it refuses the lock (an opaque origin, a document no longer active), the
 * merge runs as it comes: a sign-in must still navigate. A caller that gave up leaves the queue
 * (`signal`). The lock stays held until the merge's answer comes, however long: letting the next
 * merge in while one is still on its way would send the same products twice again.
 */
function oneMergeAtATime(merge: () => Promise<boolean>, signal: AbortSignal): Promise<boolean> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return merge();
  return locks
    .request(MERGE_LOCK, { signal }, merge)
    .catch(() => (signal.aborted ? false : merge()));
}

async function mergeOnce(): Promise<boolean> {
  const skus = readGuestWishlist();
  if (skus.length === 0) return true;
  // A merge Magento refused as a whole (a wishlist switched off) or the schema refused can never
  // succeed: the list goes as if taken, or every page would send it again.
  const merged = await mergeGuestWishlist({ skus }).then(
    (result) => result.ok || result.reason === "refused" || result.reason === "invalid",
    () => false,
  );
  if (!merged) return false;
  // Only what was sent: a product kept in another tab meanwhile stays for the next merge.
  write(readGuestWishlist().filter((sku) => !skus.includes(sku)));
  return true;
}
