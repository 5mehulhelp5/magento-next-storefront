import "server-only";

import { createHash } from "node:crypto";

/**
 * Which cart a read or an answer is of, for the browser's memory of its lines (#562): the first 16
 * hex characters of the masked cart ID's SHA-256. It names the cart without giving the browser the
 * ID, which is the guest cart's only credential (it stays sealed in `sf_cart`).
 */
export function cartKey(cartId: string): string {
  return createHash("sha256").update(cartId).digest("hex").slice(0, 16);
}
