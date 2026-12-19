import "server-only";

import { createHmac } from "node:crypto";

import { env } from "@/lib/config/env";

/**
 * Which cart a read or an answer is of, for the browser's memory of its lines (#562, D-203): the
 * first 16 hex characters of an HMAC-SHA-256 of the masked cart ID, keyed with the session seal's
 * secret under its own label. It names the cart without giving the browser the ID, which is the
 * guest cart's only credential (it stays sealed in `sf_cart`), and without a value anyone could
 * compute from an ID. A new secret gives every cart a new key: the memory starts again, and no
 * toast is raised.
 */
export function cartKey(cartId: string): string {
  return createHmac("sha256", env.sessionSealSecret)
    .update(`sf-cart-key:${cartId}`)
    .digest("hex")
    .slice(0, 16);
}
