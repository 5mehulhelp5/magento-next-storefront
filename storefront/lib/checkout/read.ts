import "server-only";

import { isCartGone } from "@/lib/cart/errors";
import { MagentoUnauthenticated } from "@/lib/magento/magento";
import { readCartCookie, readSession } from "@/lib/session/cookies";
import type { StoreContext } from "@/lib/store/request";

import { fetchCheckoutCart } from "./operations";
import type { CheckoutState } from "./types";

/**
 * The visitor's quote for the checkout's hole (spec 06, section 2), read at request time and never
 * cached. The cookie's cart is used as the cart page uses it (spec 05, section 4.3): a customer's
 * only with a session, only the store's own. A cart that is gone, refused or has no lines is the
 * empty-cart state; a failure to reach Magento throws, so the hole shows its error and retry (spec
 * 00 rule 21).
 */
export async function readCheckout(store: StoreContext): Promise<CheckoutState> {
  const [cookie, session] = await Promise.all([readCartCookie(), readSession()]);
  if (!cookie) return { kind: "empty", repair: false };
  if (cookie.store !== store.code) return { kind: "empty", repair: true };
  if ((cookie.owner === "customer") !== (session !== null)) return { kind: "empty", repair: true };
  try {
    const quote = await fetchCheckoutCart(
      { store, ...(cookie.owner === "customer" && session && { token: session.token }) },
      cookie.cartId,
    );
    if (!quote) return { kind: "empty", repair: true };
    if (quote.cart.lines.length === 0) return { kind: "empty", repair: false };
    return { kind: "open", quote, signedIn: session !== null };
  } catch (error) {
    if (isCartGone(error) || error instanceof MagentoUnauthenticated) {
      return { kind: "empty", repair: true };
    }
    throw error;
  }
}
