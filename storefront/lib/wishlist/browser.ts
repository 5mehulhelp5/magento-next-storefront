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
 * it (or refused it as a whole, which a retry would not change). Nothing is sent when it is empty. Waits at most `MERGE_WAIT_MS`; a failure keeps the list
 * for the next try (the wishlist page and the product page's heart try again). True when the list
 * is empty afterwards.
 */
export async function mergeGuestWishlistNow(): Promise<boolean> {
  const skus = readGuestWishlist();
  if (skus.length === 0) return true;
  // A merge Magento refused as a whole (a wishlist switched off) or the schema refused can never
  // succeed: the list goes as if taken, or every page would send it again.
  const merged = mergeGuestWishlist({ skus }).then(
    (result) => result.ok || result.reason === "refused" || result.reason === "invalid",
    () => false,
  );
  const waited = new Promise<false>((resolve) =>
    window.setTimeout(() => resolve(false), MERGE_WAIT_MS),
  );
  if (!(await Promise.race([merged, waited]))) return false;
  // Only what was sent: a product kept in another tab meanwhile stays for the next merge.
  write(readGuestWishlist().filter((sku) => !skus.includes(sku)));
  return true;
}
