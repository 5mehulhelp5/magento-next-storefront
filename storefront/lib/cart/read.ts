import "server-only";

import { randomUUID } from "node:crypto";

import { MagentoUnauthenticated, MagentoUnavailable } from "@/lib/magento/magento";
import { circuitOpen } from "@/lib/platform/circuit-breaker";
import { readCartCookie, readSession } from "@/lib/session/cookies";
import type { StoreContext } from "@/lib/store/request";

import { cartKey } from "./cart-key";
import { isCartGone } from "./errors";
import { fetchCart } from "./operations";
import { EMPTY_CART } from "./types";
import type { CartPageRead } from "./types";

const NONE: CartPageRead = { cart: EMPTY_CART, cartKey: null, read: "none" };

/**
 * The visitor's cart for a cart view's hole (spec 05, section 4.1), read at request time and never
 * cached. Without a cookie, or with one that names no usable cart, it is empty; clearing such a
 * cookie is the provider's `repairCart` (a Server Component cannot set cookies). So is a customer's
 * cart whose token Magento refuses: the signed-out state, while `repairCart` ends the session (spec
 * 05 section 3, Expiry). A failure to reach Magento throws, so the hole shows its error and retry
 * (spec 00 rule 21). With the cart: which cart it is (null without a usable cart) and an id for
 * this read, for the browser's comparison with the lines it last knew (#562).
 */
export async function readCart(store: StoreContext): Promise<CartPageRead> {
  const [cookie, session] = await Promise.all([readCartCookie(), readSession()]);
  // Without a usable cart the browser's memory is the summary's to change (`known-lines.ts`).
  if (!cookie || cookie.store !== store.code) return NONE;
  if ((cookie.owner === "customer") !== (session !== null)) return NONE;
  // Magento has just failed repeatedly: the hole's error at once, not after a timeout.
  if (circuitOpen()) throw new MagentoUnavailable("The circuit is open", { operation: "Cart" });
  try {
    const cart = await fetchCart(
      { store, ...(cookie.owner === "customer" && session && { token: session.token }) },
      cookie.cartId,
    );
    // The id after Magento's answer, so it is a request's own value and never a prerender's (Cache
    // Components refuses a time or a random value before any IO): the server's time orders the
    // reads, so Back to an older cart page is not compared (`known-lines.ts`).
    return cart
      ? { cart, cartKey: cartKey(cookie.cartId), read: `${Date.now()}.${randomUUID()}` }
      : NONE;
  } catch (error) {
    if (isCartGone(error) || error instanceof MagentoUnauthenticated) return NONE;
    throw error;
  }
}
