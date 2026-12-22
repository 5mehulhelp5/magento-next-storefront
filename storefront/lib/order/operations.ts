import "server-only";

import { graphql } from "@/lib/graphql/gql";
import type {
  OrderConfirmationFieldsFragment,
  OrderDetailFieldsFragment,
} from "@/lib/graphql/graphql";

import { toOrderDetail } from "@/lib/customer/account";
import type { CustomerAccess } from "@/lib/customer/operations";
import type { OrderAddress } from "@/lib/customer/types";
import {
  magento,
  MagentoForbidden,
  MagentoGraphQLError,
  MagentoUnauthenticated,
} from "@/lib/magento/magento";

import type { OrderConfirmation } from "./types";

// Guest orders and the order confirmation's reads (spec 06 section 7; spec 05 section 3, P6-9).
// Every call is a POST outside any cache (spec 00 rule 1). A guest's order is read only through
// Magento's order token (`guestOrderByToken`), which the `sf_guest_order` cookie holds, or found by
// number, e-mail and billing last name (`guestOrder`); never by an ID from the browser.

export const ORDER_CONFIRMATION_FRAGMENT = graphql(`
  fragment OrderConfirmationFields on CustomerOrder {
    email
    is_virtual
    payment_instructions
    payment_methods {
      name
      type
    }
    billing_address {
      firstname
      lastname
      company
      street
      city
      region
      postcode
      country_code
    }
  }
`);

const GUEST_ORDER_BY_TOKEN_DOCUMENT = graphql(`
  query GuestOrderByToken($token: String!) {
    guestOrderByToken(input: { token: $token }) {
      ...OrderDetailFields
      ...OrderConfirmationFields
    }
  }
`);

const GUEST_ORDER_LOOKUP_DOCUMENT = graphql(`
  query GuestOrderLookup($number: String!, $email: String!, $lastname: String!) {
    guestOrder(input: { number: $number, email: $email, lastname: $lastname }) {
      number
      token
    }
  }
`);

const CUSTOMER_ORDER_CONFIRMATION_DOCUMENT = graphql(`
  query CustomerOrderConfirmation($number: String!) {
    customer {
      orders(filter: { number: { eq: $number } }, pageSize: 1) {
        items {
          ...OrderDetailFields
          ...OrderConfirmationFields
        }
      }
    }
  }
`);

/**
 * Magento's answer to a guest order it will not show: no order with those details (or a token that
 * does not decrypt), `graphql-no-such-entity`; an order placed by a signed-in customer,
 * `graphql-authorization` ("Please login to view the order"). Both read as not found where an
 * order's token is read; the lookup tells the second apart (`isAccountOrder`).
 */
function isNotFound(error: unknown): boolean {
  return (
    error instanceof MagentoUnauthenticated ||
    isAccountOrder(error) ||
    (error instanceof MagentoGraphQLError &&
      error.categories.length > 0 &&
      error.categories.every((category) => category === "graphql-no-such-entity"))
  );
}

/**
 * Magento's answer to the lookup of an order placed signed in. Core's `GuestOrder` resolver (2.4.9)
 * compares the billing last name and the e-mail first, and answers a wrong one, like a number that
 * does not exist, `graphql-no-such-entity`: so this says nothing to someone guessing (D-207;
 * `tests/e2e/magento/guest-order.spec.ts` asserts that order against Magento). Magento sends it with
 * HTTP 403; edge's own 403, a wrong origin secret, has no errors and stays a failure.
 */
function isAccountOrder(error: unknown): boolean {
  return (
    error instanceof MagentoForbidden &&
    error.errors.length > 0 &&
    error.errors.every((entry) => entry.category === "graphql-authorization")
  );
}

function toOrderAddress(
  address: OrderConfirmationFieldsFragment["billing_address"],
): OrderAddress | null {
  return address
    ? {
        firstName: address.firstname,
        lastName: address.lastname,
        company: address.company || null,
        street: (address.street ?? []).filter((line): line is string => Boolean(line)),
        city: address.city,
        region: address.region || null,
        postcode: address.postcode || null,
        countryCode: address.country_code ?? null,
      }
    : null;
}

function toOrderConfirmation(
  order: OrderDetailFieldsFragment & OrderConfirmationFieldsFragment,
  cancellationReasons: string[],
): OrderConfirmation {
  const confirmation: OrderConfirmationFieldsFragment = order;
  const billing = toOrderAddress(confirmation.billing_address);
  const payment = (confirmation.payment_methods ?? []).find(Boolean) ?? null;
  return {
    ...toOrderDetail(order, cancellationReasons),
    firstName: billing?.firstName.trim() || null,
    email: order.email || null,
    isVirtual: order.is_virtual,
    billingAddress: billing,
    paymentCode: payment?.type || null,
    paymentInstructions: order.payment_instructions || null,
  };
}

/**
 * A guest's order by its token; null when Magento does not find it (a token it no longer decrypts,
 * a customer's order). Throws when Magento cannot be asked. A guest's cancellation waits on the
 * owner (#71, point 12), so no cancellation is offered: the order's reasons are not read.
 */
export async function fetchGuestOrderByToken(
  access: CustomerAccess,
  token: string,
): Promise<OrderConfirmation | null> {
  let order;
  try {
    const { data } = await magento(
      GUEST_ORDER_BY_TOKEN_DOCUMENT,
      { token },
      { store: access.store, method: "POST" },
    );
    order = data.guestOrderByToken;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
  return order ? toOrderConfirmation(order, []) : null;
}

/** What the lookup found: a guest's order's token, an order of an account, or none. */
export type GuestOrderLookup =
  | { readonly kind: "found"; readonly number: string; readonly token: string }
  | { readonly kind: "account" }
  | { readonly kind: "notFound" };

/**
 * A guest's order found by its number, e-mail and billing last name, as Magento compares them:
 * `notFound` whichever detail was wrong, `account` when all three are right and the order was
 * placed signed in. Throws when Magento cannot be asked.
 */
export async function fetchGuestOrderToken(
  access: CustomerAccess,
  details: { number: string; email: string; lastName: string },
): Promise<GuestOrderLookup> {
  try {
    const { data } = await magento(
      GUEST_ORDER_LOOKUP_DOCUMENT,
      { number: details.number, email: details.email, lastname: details.lastName },
      { store: access.store, method: "POST", browser: access.browser },
    );
    const order = data.guestOrder;
    return order?.token
      ? { kind: "found", number: order.number, token: order.token }
      : { kind: "notFound" };
  } catch (error) {
    if (isAccountOrder(error)) return { kind: "account" };
    if (isNotFound(error)) return { kind: "notFound" };
    throw error;
  }
}

/** The signed-in customer's order with that number, for the confirmation; null when none. */
export async function fetchCustomerOrderConfirmation(
  access: CustomerAccess,
  token: string,
  number: string,
): Promise<OrderConfirmation | null> {
  const { data } = await magento(
    CUSTOMER_ORDER_CONFIRMATION_DOCUMENT,
    { number },
    { store: access.store, method: "POST", token },
  );
  const order = data.customer?.orders?.items?.[0];
  return order && order.number === number ? toOrderConfirmation(order, []) : null;
}
