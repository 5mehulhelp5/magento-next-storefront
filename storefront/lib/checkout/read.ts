import "server-only";

import { isCartGone } from "@/lib/cart/errors";
import { fetchAccountCustomer } from "@/lib/customer/operations";
import { MagentoUnauthenticated, MagentoUnavailable } from "@/lib/magento/magento";
import { salesPaused } from "@/lib/platform/maintenance";
import { readCartCookie, readSession } from "@/lib/session/cookies";
import type { StoreContext } from "@/lib/store/request";

import { fetchCheckoutCart } from "./operations";
import { readPlacement } from "./placement";
import { redisPlacementStore } from "./placement-store";
import { sealCheckoutTab } from "./tab";
import type { CheckoutState } from "./types";

/**
 * The visitor's quote for the checkout's hole (spec 06, section 2), read at request time and never
 * cached. The cookie's cart is used as the cart page uses it (spec 05, section 4.3): a customer's
 * only with a session, only the store's own. A cart that is gone, refused or has no lines is the
 * empty state, which the page sends to the cart; a failure to reach Magento throws, so the hole
 * shows its error and retry (spec 00 rule 21). A cart whose order is being placed, or was placed
 * without the page hearing of it (a reload during placement, a lost answer), is that placement:
 * the page waits on it and never shows the steps again (spec 06 section 5.2). While sales are paused
 * (maintenance, or an open circuit) the steps throw as an unreachable Magento does.
 */
export async function readCheckout(store: StoreContext): Promise<CheckoutState> {
  const [cookie, session] = await Promise.all([readCartCookie(), readSession()]);
  if (!cookie) return { kind: "empty" };
  if (cookie.store !== store.code) return { kind: "empty" };
  if ((cookie.owner === "customer") !== (session !== null)) return { kind: "empty" };
  const placement = await readPlacement({
    store: redisPlacementStore,
    cart: `${store.code}:${cookie.cartId}`,
    now: Date.now,
  });
  const tab = await sealCheckoutTab({
    cartId: cookie.cartId,
    store: store.code,
    customerId: session?.customerId ?? null,
  });
  if (placement.kind === "placed") return { kind: "placement", state: "placed", tab };
  if (placement.kind === "pending") return { kind: "placement", state: placement.state, tab };
  // After the placement, which a pause never hides: the hole shows that it is unavailable.
  if (await salesPaused()) {
    throw new MagentoUnavailable("The checkout is paused", { operation: "CheckoutCart" });
  }
  try {
    const [quote, customer] = await Promise.all([
      fetchCheckoutCart(
        { store, ...(cookie.owner === "customer" && session && { token: session.token }) },
        cookie.cartId,
      ),
      session ? fetchAccountCustomer({ store }, session.token) : null,
    ]);
    if (!quote) return { kind: "empty" };
    if (quote.cart.lines.length === 0) return { kind: "empty" };
    return {
      kind: "open",
      quote,
      tab,
      signedIn: session !== null,
      addresses: customer?.addresses ?? [],
    };
  } catch (error) {
    if (isCartGone(error) || error instanceof MagentoUnauthenticated) {
      return { kind: "empty" };
    }
    throw error;
  }
}
