import "server-only";

import { randomUUID } from "node:crypto";

import { MagentoUnauthenticated } from "@/lib/magento/magento";
import { readCartCookie, readSession } from "@/lib/session/cookies";
import type { StoreContext } from "@/lib/store/request";

import { isCartGone } from "./errors";
import { fetchCart } from "./operations";
import { EMPTY_CART } from "./types";
import type { CartPageRead } from "./types";

/**
 * The visitor's cart for a cart view's hole (spec 05, section 4.1), read at request time and never
 * cached. Without a cookie, or with one that names no usable cart, it is empty; clearing such a
 * cookie is the provider's `repairCart` (a Server Component cannot set cookies). So is a customer's
 * cart whose token Magento refuses: the signed-out state, while `repairCart` ends the session (spec
 * 05 section 3, Expiry). A failure to reach Magento throws, so the hole shows its error and retry
 * (spec 00 rule 21). With the cart: whose it is (null without a usable cart) and a new id for this
 * read, for the browser's comparison with the lines it last knew (#562).
 */
export async function readCart(store: StoreContext): Promise<CartPageRead> {
  const read = randomUUID();
  const none: CartPageRead = { cart: EMPTY_CART, owner: null, read };
  const [cookie, session] = await Promise.all([readCartCookie(), readSession()]);
  if (!cookie || cookie.store !== store.code) return none;
  if ((cookie.owner === "customer") !== (session !== null)) return none;
  try {
    const cart = await fetchCart(
      { store, ...(cookie.owner === "customer" && session && { token: session.token }) },
      cookie.cartId,
    );
    return cart ? { cart, owner: cookie.owner, read } : none;
  } catch (error) {
    if (isCartGone(error) || error instanceof MagentoUnauthenticated) return none;
    throw error;
  }
}
