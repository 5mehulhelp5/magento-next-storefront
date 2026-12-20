import "server-only";

import { graphql } from "@/lib/graphql/gql";
import type {
  OrderConfirmationFieldsFragment,
  OrderDetailFieldsFragment,
} from "@/lib/graphql/graphql";

import { toOrderDetail } from "@/lib/customer/account";
import { fetchCancellationReasons } from "@/lib/customer/operations";
import type { CustomerAccess } from "@/lib/customer/operations";
import type { OrderAddress } from "@/lib/customer/types";
import { magento, MagentoGraphQLError, MagentoUnauthenticated } from "@/lib/magento/magento";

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
 * `graphql-authorization` ("Please login to view the order"). Both read as not found, so the
 * lookup never tells which detail was wrong or whether the number exists.
 */
function isNotFound(error: unknown): boolean {
  return (
    error instanceof MagentoUnauthenticated ||
    (error instanceof MagentoGraphQLError &&
      error.categories.length > 0 &&
      error.categories.every(
        (category) => category === "graphql-no-such-entity" || category === "graphql-authorization",
      ))
  );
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
 * A guest's order by its token, with the store's cancellation reasons when Magento offers its
 * cancellation; null when Magento does not find it (a token it no longer decrypts, a customer's
 * order). Throws when Magento cannot be asked.
 */
export async function fetchGuestOrderByToken(
  access: CustomerAccess,
  token: string,
  options: { reasons: boolean } = { reasons: false },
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

/**
 * The token of a guest's order found by its number, e-mail and billing last name, as Magento
 * compares them; null when Magento finds none, whichever detail was wrong. Throws when Magento
 * cannot be asked.
 */
export async function fetchGuestOrderToken(
  access: CustomerAccess,
  details: { number: string; email: string; lastName: string },
): Promise<{ number: string; token: string } | null> {
  try {
    const { data } = await magento(
      GUEST_ORDER_LOOKUP_DOCUMENT,
      { number: details.number, email: details.email, lastname: details.lastName },
      { store: access.store, method: "POST", browser: access.browser },
    );
    const order = data.guestOrder;
    return order?.token ? { number: order.number, token: order.token } : null;
  } catch (error) {
    if (isNotFound(error)) return null;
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

/**
 * Asks Magento to cancel a guest's order (`requestGuestOrderCancel`): Magento e-mails the guest a
 * link that confirms it and changes nothing else. `sent` when it did; `refused` with Magento's own
 * message (cancellation off in the store, the order shipped or no longer open); `notFound` when
 * Magento no longer finds the order for that token.
 */
export async function fetchRequestGuestCancellation(
  access: CustomerAccess,
  token: string,
  reason: string,
): Promise<{ kind: "sent" } | { kind: "refused"; message: string } | { kind: "notFound" }> {
  try {
    const { data } = await magento(
      REQUEST_GUEST_CANCEL_DOCUMENT,
      { input: { token, reason } },
      { store: access.store, method: "POST", browser: access.browser },
    );
    const output = data.requestGuestOrderCancel;
    if (!output) throw new Error("requestGuestOrderCancel answered nothing");
    const refused = output.errorV2?.message || output.error || null;
    if (refused) return { kind: "refused", message: refused };
    if (!output.order) throw new Error("requestGuestOrderCancel answered no order and no error");
    return { kind: "sent" };
  } catch (error) {
    if (isNotFound(error)) return { kind: "notFound" };
    const refused = inputRefusal(error);
    if (refused) return { kind: "refused", message: refused };
    throw error;
  }
}

/**
 * The e-mail's cancellation link (`confirmCancelOrder` with the link's order ID and key): the
 * canceled order's number, or `refused` when Magento did not cancel it (a key it does not know or
 * already used, the order shipped or no longer open, cancellation off). Throws when Magento
 * cannot be asked, or its answer did not arrive.
 */
export async function fetchConfirmGuestCancellation(
  access: CustomerAccess,
  link: { orderId: string; key: string },
): Promise<{ canceled: string } | { refused: true }> {
  try {
    const { data } = await magento(
      CONFIRM_GUEST_CANCEL_DOCUMENT,
      { input: { order_id: link.orderId, confirmation_key: link.key } },
      {
        store: access.store,
        method: "POST",
        browser: access.browser,
        // A paid order is refunded through the payment provider within this request, as the
        // account's `cancelOrder` (D-182). Never retried: a POST is sent once.
        timeoutMs: 30_000,
      },
    );
    const output = data.confirmCancelOrder;
    if (!output) throw new Error("confirmCancelOrder answered nothing");
    if (output.errorV2?.message || output.error || !output.order) return { refused: true };
    return { canceled: output.order.number };
  } catch (error) {
    if (inputRefusal(error) !== null || isNotFound(error)) return { refused: true };
    throw error;
  }
}
