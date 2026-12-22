import "server-only";

import { MagentoUnauthenticated } from "@/lib/magento/magento";
import { readGuestOrder, readSession } from "@/lib/session/cookies";
import type { StoreContext } from "@/lib/store/request";

import { cancellationLinkSchema } from "./input";
import {
  fetchCancellationOrder,
  fetchCustomerOrderConfirmation,
  fetchGuestOrderByToken,
} from "./operations";
import type { CancellationRead, ConfirmationRead, OrderConfirmation } from "./types";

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
 * What Magento's cancellation link opens (D-208): a read, so a mail scanner's visit changes nothing.
 * The link is parsed with a strict schema, and the order read with the token it carries. Whether
 * its key still holds only Magento's mutation says, once the button is pressed.
 */
export async function readGuestCancellation(
  store: StoreContext,
  query: Readonly<Record<string, string | string[] | undefined>>,
): Promise<CancellationRead> {
  const parsed = cancellationLinkSchema.safeParse({
    order_id: query.order_id,
    confirmation_key: query.confirmation_key,
    orderRef: query.orderRef,
  });
  if (!parsed.success) return { kind: "invalid" };
  const link = parsed.data;
  const order = await fetchCancellationOrder({ store }, link);
  if (order?.open) return { kind: "open", number: order.number, link };
  return order?.canceled ? { kind: "canceled", number: order.number } : { kind: "invalid" };
}
