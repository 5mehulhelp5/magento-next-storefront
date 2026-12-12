import "server-only";

import { MagentoUnauthenticated } from "@/lib/magento/magento";
import { readSession } from "@/lib/session/cookies";
import type { StoreContext } from "@/lib/store/request";

import { fetchAccountCustomer, fetchCustomerProfile, fetchOrder, fetchOrders } from "./operations";
import type { AccountCustomer, CustomerProfile, OrderDetail, OrderPage } from "./types";

// The account pages' reads (spec 05, section 5), at request time inside a page's hole and never
// cached (spec 00 rule 1). Each answers `signedOut` when there is no session, or when Magento
// refuses its token: the page then shows the signed-out state and triggers `repairSession`, since a
// Server Component cannot clear a cookie. A failure to reach Magento throws, so the hole shows its
// error and retry.

export type AccountRead<T> =
  | { readonly signedOut: true }
  | { readonly signedOut: false; readonly value: T };

const SIGNED_OUT = { signedOut: true } as const;

/** A read with the session's token, for the account pages of other domains (the wishlist). */
export async function readAccountSession<T>(
  read: (token: string) => Promise<T>,
): Promise<AccountRead<T>> {
  return withSession(read);
}

async function withSession<T>(read: (token: string) => Promise<T>): Promise<AccountRead<T>> {
  const session = await readSession();
  if (!session) return SIGNED_OUT;
  try {
    return { signedOut: false, value: await read(session.token) };
  } catch (error) {
    if (error instanceof MagentoUnauthenticated) return SIGNED_OUT;
    throw error;
  }
}

/** The signed-in customer's name and address, or null when signed out. */
export async function readCustomer(store: StoreContext): Promise<CustomerProfile | null> {
  const read = await withSession((token) => fetchCustomerProfile({ store }, token));
  return read.signedOut ? null : read.value;
}

/** The customer with the address book and the newsletter subscription. */
export function readAccountCustomer(store: StoreContext): Promise<AccountRead<AccountCustomer>> {
  return withSession((token) => fetchAccountCustomer({ store }, token));
}

/** A page of the customer's orders, newest first. */
export function readOrders(
  store: StoreContext,
  page: number,
  pageSize: number,
): Promise<AccountRead<OrderPage>> {
  return withSession((token) => fetchOrders({ store }, token, page, pageSize));
}

/** The dashboard: the customer and the newest orders, read together. */
export function readDashboard(
  store: StoreContext,
  orders: number,
): Promise<AccountRead<{ customer: AccountCustomer; orders: OrderPage }>> {
  return withSession(async (token) => {
    const [customer, page] = await Promise.all([
      fetchAccountCustomer({ store }, token),
      fetchOrders({ store }, token, 1, orders),
    ]);
    return { customer, orders: page };
  });
}

/** One of the customer's orders; `value` null when the customer has no order with that number. */
export function readOrder(
  store: StoreContext,
  number: string,
): Promise<AccountRead<OrderDetail | null>> {
  return withSession((token) => fetchOrder({ store }, token, number));
}
