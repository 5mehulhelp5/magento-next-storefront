import "server-only";

import { graphql } from "@/lib/graphql/gql";
import type {
  OrderConfirmationFieldsFragment,
  OrderDetailFieldsFragment,
} from "@/lib/graphql/graphql";

import { toOrderDetail } from "@/lib/customer/account";
import { cancellationOutcome } from "@/lib/customer/cancellation";
import { fetchCancellationReasons } from "@/lib/customer/operations";
import type { CustomerAccess } from "@/lib/customer/operations";
import type { OrderAddress } from "@/lib/customer/types";
import {
  magento,
  MagentoForbidden,
  MagentoGraphQLError,
  MagentoUnauthenticated,
} from "@/lib/magento/magento";

import type { CancellationLink, OrderConfirmation } from "./types";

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

const REQUEST_GUEST_CANCEL_DOCUMENT = graphql(`
  mutation RequestGuestOrderCancel($input: GuestOrderCancelInput!) {
    requestGuestOrderCancel(input: $input) {
      error
      errorV2 {
        code
        message
      }
      order {
        number
      }
    }
  }
`);

const GUEST_CANCELLATION_ORDER_DOCUMENT = graphql(`
  query GuestCancellationOrder($token: String!) {
    guestOrderByToken(input: { token: $token }) {
      id
      ...OrderDetailFields
    }
  }
`);

const CONFIRM_GUEST_CANCEL_DOCUMENT = graphql(`
  mutation ConfirmGuestOrderCancel($input: ConfirmCancelOrderInput!) {
    confirmCancelOrder(input: $input) {
      error
      errorV2 {
        code
        message
      }
      order {
        number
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
 * a customer's order). Throws when Magento cannot be asked. With `reasons`, an order Magento offers
 * to cancel comes with the store's reasons, so its page offers the request.
 */
export async function fetchGuestOrderByToken(
  access: CustomerAccess,
  token: string,
  options: { readonly reasons?: boolean } = {},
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
  if (!order) return null;
  const cancellable = options.reasons && order.available_actions.includes("CANCEL");
  return toOrderConfirmation(
    order,
    cancellable ? await fetchCancellationReasons(access, undefined) : [],
  );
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

/** A refused `graphql-input` answer: the request reached Magento, which said no. */
function inputRefusal(error: unknown): string | null {
  if (
    !(error instanceof MagentoGraphQLError) ||
    error.categories.length === 0 ||
    !error.categories.every((category) => category === "graphql-input")
  ) {
    return null;
  }
  return error.errors.flatMap((entry) => (entry.message ? [entry.message] : [])).join(" ") || null;
}

/**
 * Asks Magento to cancel a guest's order (`requestGuestOrderCancel`): Magento e-mails the guest a
 * link that confirms it and changes nothing else. `refused` is null when it did, else its message
 * (cancellation off in the store, the order shipped or no longer open).
 */
export async function fetchRequestGuestCancellation(
  access: CustomerAccess,
  token: string,
  reason: string,
): Promise<{ refused: string | null }> {
  try {
    const { data } = await magento(
      REQUEST_GUEST_CANCEL_DOCUMENT,
      { input: { token, reason } },
      { store: access.store, method: "POST", browser: access.browser },
    );
    const output = data.requestGuestOrderCancel;
    if (!output) throw new Error("requestGuestOrderCancel answered nothing");
    const refused = output.errorV2?.message || output.error || null;
    if (!refused && !output.order) {
      throw new Error("requestGuestOrderCancel answered no order and no error");
    }
    return { refused };
  } catch (error) {
    const refused = inputRefusal(error);
    if (refused) return { refused };
    throw error;
  }
}

/**
 * The order a cancellation link names, as Magento has it now: its number, whether Magento still
 * lets it be canceled (`open`), and whether it is `canceled`, which for a paid order is refunded and
 * closed without a shipment, as Magento leaves one it cancels. Null when Magento does not find it, or the link's token and order
 * ID name two orders, so the number the page shows is always the order its button cancels.
 */
export async function fetchCancellationOrder(
  access: CustomerAccess,
  link: CancellationLink,
): Promise<{ number: string; open: boolean; canceled: boolean } | null> {
  let order;
  try {
    const { data } = await magento(
      GUEST_CANCELLATION_ORDER_DOCUMENT,
      { token: link.orderRef },
      { store: access.store, method: "POST" },
    );
    order = data.guestOrderByToken;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
  if (!order || order.id !== link.order_id) return null;
  const detail = toOrderDetail(order, []);
  const open = order.available_actions.includes("CANCEL");
  return {
    number: order.number,
    open,
    canceled: !open && detail.shipments.length === 0 && cancellationOutcome(detail) === "done",
  };
}

/** How long `confirmCancelOrder` may take: a paid order's refund runs within it (D-182). */
const CONFIRM_CANCEL_TIMEOUT_MS = 30_000;

/**
 * Cancels a guest's order with its link's ID and key (`confirmCancelOrder`): the canceled order's
 * number, or `refused` when Magento did not cancel it (a key it does not know, the order shipped or
 * no longer open, cancellation off). Sent once; throws when Magento cannot be asked, or its answer
 * did not arrive, when it may have canceled it.
 */
export async function fetchConfirmGuestCancellation(
  access: CustomerAccess,
  link: CancellationLink,
): Promise<{ canceled: string } | { refused: true }> {
  try {
    const { data } = await magento(
      CONFIRM_GUEST_CANCEL_DOCUMENT,
      { input: { order_id: link.order_id, confirmation_key: link.confirmation_key } },
      {
        store: access.store,
        method: "POST",
        browser: access.browser,
        timeoutMs: CONFIRM_CANCEL_TIMEOUT_MS,
      },
    );
    const output = data.confirmCancelOrder;
    if (!output) throw new Error("confirmCancelOrder answered nothing");
    if (output.errorV2?.message || output.error || !output.order) return { refused: true };
    return { canceled: output.order.number };
  } catch (error) {
    if (inputRefusal(error) !== null) return { refused: true };
    throw error;
  }
}
