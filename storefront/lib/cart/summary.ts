import "server-only";

import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { MagentoUnauthenticated } from "@/lib/magento/magento";

import { circuitOpen } from "@/lib/platform/circuit-breaker";
import { readCartCookie, readSession } from "@/lib/session/cookies";
import type { StoreContext } from "@/lib/store/request";

import { cartKey } from "./cart-key";
import { isCartGone } from "./errors";
import { fetchCart } from "./operations";
import { EMPTY_CART_SUMMARY } from "./types";
import type { CartSummary } from "./types";

const STALE: CartSummary = { itemCount: 0, lineCount: 0, stale: true };

/**
 * The visitor's cart summary, once per request (spec 03, section 2; spec 05, section 4.1): the
 * badge's counts and the cart itself, which the drawer opens with (#584). Read
 * by the browser through `loadCartSummary` once a shop page shows (D-112), and started without
 * awaiting by the global 404 page, where only the badge waits for the request. Without a cart
 * cookie it is empty and Magento is not called. A cookie that names no usable cart (Magento no longer
 * has it, a customer's cart without a session, or a session whose token Magento refuses) is `stale`:
 * the badge shows an empty cart and the provider asks `repairCart` to clear the cookie, and the
 * session with it when its token is refused (spec 05, sections 3 and 4.3). A failure resolves to empty,
 * never throws.
 */
export const cartSummary = cache(async (store: StoreContext): Promise<CartSummary> => {
  try {
    const [cookie, session] = await Promise.all([readCartCookie(), readSession()]);
    if (!cookie) return EMPTY_CART_SUMMARY;
    if (cookie.store !== store.code || (cookie.owner === "customer") !== (session !== null)) {
      return STALE;
    }
    // Magento has just failed repeatedly: the badge's failed state at once, not after a timeout.
    if (circuitOpen()) return { ...EMPTY_CART_SUMMARY, failed: true };
    try {
      const cart = await fetchCart(
        { store, ...(cookie.owner === "customer" && session && { token: session.token }) },
        cookie.cartId,
      );
      return cart === null
        ? STALE
        : {
            itemCount: cart.quantity,
            lineCount: cart.lines.length,
            cart: true,
            contents: cart,
            cartKey: cartKey(cookie.cartId),
          };
    } catch (error) {
      unstable_rethrow(error);
      if (isCartGone(error) || error instanceof MagentoUnauthenticated) return STALE;
      throw error;
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error("Cart summary unavailable; showing an empty cart", { error });
    return { ...EMPTY_CART_SUMMARY, failed: true };
  }
});
