import "server-only";

import { MagentoUnauthenticated } from "@/lib/magento/magento";
import { readGuestOrder, readSession } from "@/lib/session/cookies";
import type { StoreContext } from "@/lib/store/request";

import { fetchCustomerOrderConfirmation, fetchGuestOrderByToken } from "./operations";
import type { ConfirmationRead, OrderConfirmation } from "./types";

// The confirmation page's and the guest order page's reads (spec 06 section 7; spec 05 section 3),
// at request time inside a page's hole and never cached (spec 00 rule 1). The order's number comes
// from the URL, but the order is read only with what the visitor's cookies hold: the guest's order
// token (`sf_guest_order`) for that number, or the customer's session. A failure to reach Magento
// throws, so the hole shows its error and retry.

const NUMBER_ONLY: ConfirmationRead = { kind: "number" };

/**
 * The order the confirmation page shows for `number`: a guest's while `sf_guest_order` holds that
 * number, else the signed-in customer's order with that number, else only the number.
 */
export async function readConfirmation(
  store: StoreContext,
  number: string,
): Promise<ConfirmationRead> {
  const guest = await readGuestOrder();
  if (guest && guest.number === number) {
    const order = await fetchGuestOrderByToken({ store }, guest.token);
    if (order && order.number === number) return { kind: "order", order };
  }
  const session = await readSession();
  if (!session) return NUMBER_ONLY;
  try {
    const order = await fetchCustomerOrderConfirmation({ store }, session.token, number);
    return order ? { kind: "order", order } : NUMBER_ONLY;
  } catch (error) {
    // A session Magento no longer takes shows what a guest without the cookie sees.
    if (error instanceof MagentoUnauthenticated) return NUMBER_ONLY;
    throw error;
  }
}

/**
 * The guest's order with that number, as "Find a guest order" found it (or the checkout placed
 * it): only while `sf_guest_order` holds that number; null otherwise, or when Magento no longer
 * finds it.
 */
export async function readGuestOrderView(
  store: StoreContext,
  number: string,
): Promise<OrderConfirmation | null> {
  const guest = await readGuestOrder();
  if (!guest || guest.number !== number) return null;
  const order = await fetchGuestOrderByToken({ store }, guest.token, { reasons: true });
  return order && order.number === number ? order : null;
}

/**
 * The order a cancellation link's order token names, to say what the link ended in: Magento's own
 * answer, never the address's claim. Null when Magento does not find it.
 */
export function readOrderByToken(
  store: StoreContext,
  token: string,
): Promise<OrderConfirmation | null> {
  return fetchGuestOrderByToken({ store }, token);
}
