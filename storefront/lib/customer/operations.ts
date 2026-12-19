import "server-only";

import { graphql } from "@/lib/graphql/gql";
import { unstable_rethrow } from "next/navigation";

import { magento, MagentoUnauthenticated } from "@/lib/magento/magento";
import type { BrowserContext } from "@/lib/magento/magento";
import type { StoreContext } from "@/lib/store/request";

import type { CountryCodeEnum } from "@/lib/graphql/graphql";

import { toAccountCustomer, toOrderDetail, toOrderSummary } from "./account";
import { CANCELLATION_REASON_LENGTH } from "./limits";
import type { AccountCustomer, CustomerProfile, OrderDetail, OrderPage } from "./types";

// The customer's Magento calls (spec 05, section 3). Every one is a POST outside any cache (spec 00
// rule 1), with the visitor's browser context. Magento answers a wrong e-mail or password with HTTP
// 401 (`MagentoUnauthenticated`), and a reset link, a confirmation key or an address it will not
// take with `graphql-input` (`MagentoGraphQLError`); checked against local Magento 2.4.9.

export type CustomerAccess = {
  readonly store: StoreContext;
  readonly browser?: BrowserContext;
};

const GENERATE_TOKEN_DOCUMENT = graphql(`
  mutation GenerateCustomerToken($email: String!, $password: String!) {
    generateCustomerToken(email: $email, password: $password) {
      token
    }
  }
`);

const REVOKE_TOKEN_DOCUMENT = graphql(`
  mutation RevokeCustomerToken {
    revokeCustomerToken {
      result
    }
  }
`);

const CREATE_CUSTOMER_DOCUMENT = graphql(`
  mutation CreateCustomer($input: CustomerCreateInput!) {
    createCustomerV2(input: $input) {
      customer {
        email
      }
    }
  }
`);

const REQUEST_RESET_DOCUMENT = graphql(`
  mutation RequestPasswordReset($email: String!) {
    requestPasswordResetEmail(email: $email)
  }
`);

const RESET_PASSWORD_DOCUMENT = graphql(`
  mutation ResetPassword($email: String!, $token: String!, $password: String!) {
    resetPassword(email: $email, resetPasswordToken: $token, newPassword: $password)
  }
`);

const CONFIRM_EMAIL_DOCUMENT = graphql(`
  mutation ConfirmEmail($email: String!, $key: String!) {
    confirmEmail(input: { email: $email, confirmation_key: $key }) {
      customer {
        email
      }
    }
  }
`);

const CONFIRM_NEWSLETTER_DOCUMENT = graphql(`
  mutation ConfirmNewsletterSubscription($id: Int!, $code: String!) {
    confirmNewsletterSubscription(input: { id: $id, code: $code }) {
      status
    }
  }
`);

const UNSUBSCRIBE_NEWSLETTER_DOCUMENT = graphql(`
  mutation UnsubscribeNewsletterByCode($id: Int!, $code: String!) {
    unsubscribeNewsletterByCode(input: { id: $id, code: $code }) {
      status
    }
  }
`);

const RESEND_CONFIRMATION_DOCUMENT = graphql(`
  mutation ResendConfirmationEmail($email: String!) {
    resendConfirmationEmail(email: $email)
  }
`);

const CUSTOMER_PROFILE_DOCUMENT = graphql(`
  query CustomerProfile {
    customer {
      firstname
      lastname
      email
    }
  }
`);

/** A customer token for the address and password; Magento answers 401 when they do not match. */
export async function fetchCustomerToken(
  access: CustomerAccess,
  email: string,
  password: string,
): Promise<string> {
  const { data } = await magento(
    GENERATE_TOKEN_DOCUMENT,
    { email, password },
    { store: access.store, method: "POST", browser: access.browser },
  );
  const token = data.generateCustomerToken?.token;
  if (!token) throw new Error("generateCustomerToken answered no token");
  return token;
}

/** Ends the token on every device (spec 05, section 3). */
export async function fetchRevokeCustomerToken(
  access: CustomerAccess,
  token: string,
): Promise<void> {
  await magento(
    REVOKE_TOKEN_DOCUMENT,
    {},
    { store: access.store, method: "POST", token, browser: access.browser },
  );
}

export type NewCustomer = {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly password: string;
  readonly newsletter: boolean;
};

/**
 * Creates the account. Whether Magento wants the address confirmed first shows when signing in:
 * `confirmation_status` reads the signed-in customer, not the one just created.
 */
export async function fetchCreateCustomer(
  access: CustomerAccess,
  customer: NewCustomer,
): Promise<void> {
  const { data } = await magento(
    CREATE_CUSTOMER_DOCUMENT,
    {
      input: {
        firstname: customer.firstName,
        lastname: customer.lastName,
        email: customer.email,
        password: customer.password,
        is_subscribed: customer.newsletter,
      },
    },
    { store: access.store, method: "POST", browser: access.browser },
  );
  if (!data.createCustomerV2?.customer) throw new Error("createCustomerV2 answered no customer");
}

export async function fetchRequestPasswordReset(
  access: CustomerAccess,
  email: string,
): Promise<void> {
  await magento(
    REQUEST_RESET_DOCUMENT,
    { email },
    { store: access.store, method: "POST", browser: access.browser },
  );
}

export async function fetchResetPassword(
  access: CustomerAccess,
  email: string,
  token: string,
  password: string,
): Promise<void> {
  const { data } = await magento(
    RESET_PASSWORD_DOCUMENT,
    { email, token, password },
    { store: access.store, method: "POST", browser: access.browser },
  );
  if (data.resetPassword !== true) throw new Error("resetPassword did not answer true");
}

export async function fetchConfirmEmail(
  access: CustomerAccess,
  email: string,
  key: string,
): Promise<void> {
  const { data } = await magento(
    CONFIRM_EMAIL_DOCUMENT,
    { email, key },
    { store: access.store, method: "POST", browser: access.browser },
  );
  if (!data.confirmEmail?.customer) throw new Error("confirmEmail answered no customer");
}

/** A newsletter e-mail's link (D-136): Magento answers a wrong or outdated one with `graphql-input`. */
export type NewsletterLink = { readonly id: number; readonly code: string };

export async function fetchConfirmNewsletter(
  access: CustomerAccess,
  link: NewsletterLink,
): Promise<void> {
  const { id, code } = link;
  const { data } = await magento(
    CONFIRM_NEWSLETTER_DOCUMENT,
    { id, code },
    {
      store: access.store,
      method: "POST",
      browser: access.browser,
    },
  );
  if (data.confirmNewsletterSubscription.status !== "SUBSCRIBED") {
    throw new Error("confirmNewsletterSubscription did not answer SUBSCRIBED");
  }
}

export async function fetchUnsubscribeNewsletter(
  access: CustomerAccess,
  link: NewsletterLink,
): Promise<void> {
  const { id, code } = link;
  const { data } = await magento(
    UNSUBSCRIBE_NEWSLETTER_DOCUMENT,
    { id, code },
    {
      store: access.store,
      method: "POST",
      browser: access.browser,
    },
  );
  if (data.unsubscribeNewsletterByCode.status !== "UNSUBSCRIBED") {
    throw new Error("unsubscribeNewsletterByCode did not answer UNSUBSCRIBED");
  }
}

export async function fetchResendConfirmation(
  access: CustomerAccess,
  email: string,
): Promise<void> {
  await magento(
    RESEND_CONFIRMATION_DOCUMENT,
    { email },
    { store: access.store, method: "POST", browser: access.browser },
  );
}

export async function fetchCustomerProfile(
  access: CustomerAccess,
  token: string,
): Promise<CustomerProfile> {
  const { data } = await magento(
    CUSTOMER_PROFILE_DOCUMENT,
    {},
    { store: access.store, method: "POST", token },
  );
  const customer = data.customer;
  if (!customer) throw new Error("customer answered nothing");
  return {
    firstName: customer.firstname ?? "",
    lastName: customer.lastname ?? "",
    email: customer.email ?? "",
  };
}

// ---- The account pages (spec 05 section 5, P5-4) ------------------------------------------------

export const ACCOUNT_ADDRESS_FRAGMENT = graphql(`
  fragment AccountAddressFields on CustomerAddress {
    id
    uid
    firstname
    lastname
    company
    street
    city
    region {
      region_code
      region
      region_id
    }
    postcode
    country_code
    telephone
    vat_id
    default_shipping
    default_billing
  }
`);

const ACCOUNT_CUSTOMER_DOCUMENT = graphql(`
  query AccountCustomer {
    customer {
      firstname
      lastname
      email
      is_subscribed
      addresses {
        ...AccountAddressFields
      }
    }
  }
`);

export const ORDER_SUMMARY_FRAGMENT = graphql(`
  fragment OrderSummaryFields on CustomerOrder {
    number
    order_date
    status
    available_actions
    total {
      grand_total {
        value
        currency
      }
    }
    shipping_address {
      firstname
      lastname
    }
    shipments {
      number
      tracking {
        title
        number
      }
    }
    credit_memos {
      number
    }
    items {
      id
      product_name
      quantity_ordered
      quantity_canceled
      product {
        sku
        thumbnail {
          url
          label
        }
      }
    }
  }
`);

const ORDERS_DOCUMENT = graphql(`
  query AccountOrders($pageSize: Int!, $currentPage: Int!) {
    customer {
      orders(
        pageSize: $pageSize
        currentPage: $currentPage
        sort: { sort_field: CREATED_AT, sort_direction: DESC }
      ) {
        items {
          ...OrderSummaryFields
        }
        page_info {
          current_page
          total_pages
        }
      }
    }
  }
`);

const ORDER_DOCUMENT = graphql(`
  query AccountOrder($number: String!) {
    customer {
      orders(filter: { number: { eq: $number } }, pageSize: 1) {
        items {
          ...OrderSummaryFields
          shipping_method
          payment_methods {
            name
          }
          shipping_address {
            firstname
            lastname
            company
            street
            city
            region
            postcode
            country_code
          }
          items {
            id
            product_name
            product_sku
            product_url_key
            quantity_ordered
            selected_options {
              label
              value
            }
            prices {
              price {
                value
                currency
              }
              row_total {
                value
                currency
              }
            }
          }
          total {
            subtotal_excl_tax {
              value
              currency
            }
            total_shipping {
              value
              currency
            }
            total_tax {
              value
              currency
            }
            discounts {
              label
              amount {
                value
                currency
              }
            }
          }
        }
      }
    }
  }
`);

const CANCELLATION_REASONS_DOCUMENT = graphql(`
  query OrderCancellationReasons {
    storeConfig {
      order_cancellation_reasons {
        description
      }
    }
  }
`);

const ORDER_CANCELLATION_DOCUMENT = graphql(`
  query AccountOrderCancellation($number: String!) {
    storeConfig {
      order_cancellation_reasons {
        description
      }
    }
    customer {
      orders(filter: { number: { eq: $number } }, pageSize: 1) {
        items {
          id
          number
        }
      }
    }
  }
`);

const CANCEL_ORDER_DOCUMENT = graphql(`
  mutation CancelAccountOrder($input: CancelOrderInput!) {
    cancelOrder(input: $input) {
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

const CREATE_ADDRESS_DOCUMENT = graphql(`
  mutation CreateAccountAddress($input: CustomerAddressInput!) {
    createCustomerAddress(input: $input) {
      uid
    }
  }
`);

const UPDATE_ADDRESS_DOCUMENT = graphql(`
  mutation UpdateAccountAddress($uid: ID!, $input: CustomerAddressInput!) {
    updateCustomerAddressV2(uid: $uid, input: $input) {
      uid
    }
  }
`);

const DELETE_ADDRESS_DOCUMENT = graphql(`
  mutation DeleteAccountAddress($uid: ID!) {
    deleteCustomerAddressV2(uid: $uid)
  }
`);

const UPDATE_CUSTOMER_DOCUMENT = graphql(`
  mutation UpdateAccountCustomer($input: CustomerUpdateInput!) {
    updateCustomerV2(input: $input) {
      customer {
        email
      }
    }
  }
`);

const UPDATE_EMAIL_DOCUMENT = graphql(`
  mutation UpdateAccountEmail($email: String!, $password: String!) {
    updateCustomerEmail(email: $email, password: $password) {
      customer {
        email
      }
    }
  }
`);

const CHANGE_PASSWORD_DOCUMENT = graphql(`
  mutation ChangeAccountPassword($currentPassword: String!, $newPassword: String!) {
    changeCustomerPassword(currentPassword: $currentPassword, newPassword: $newPassword) {
      email
    }
  }
`);

const REORDER_DOCUMENT = graphql(`
  mutation ReorderAccountOrder($number: String!) {
    reorderItems(orderNumber: $number) {
      cart {
        id
      }
      userInputErrors {
        message
      }
    }
  }
`);

export async function fetchAccountCustomer(
  access: CustomerAccess,
  token: string,
): Promise<AccountCustomer> {
  const { data } = await magento(
    ACCOUNT_CUSTOMER_DOCUMENT,
    {},
    { store: access.store, method: "POST", token },
  );
  if (!data.customer) throw new Error("customer answered nothing");
  return toAccountCustomer(data.customer);
}

export async function fetchOrders(
  access: CustomerAccess,
  token: string,
  page: number,
  pageSize: number,
): Promise<OrderPage> {
  const { data } = await magento(
    ORDERS_DOCUMENT,
    { pageSize, currentPage: page },
    { store: access.store, method: "POST", token },
  );
  const orders = data.customer?.orders;
  return {
    orders: (orders?.items ?? []).flatMap((order) => (order ? [toOrderSummary(order)] : [])),
    currentPage: orders?.page_info?.current_page ?? page,
    totalPages: orders?.page_info?.total_pages ?? 0,
  };
}

/** The customer's order with that number; null when the customer has none. */
export async function fetchOrder(
  access: CustomerAccess,
  token: string,
  number: string,
): Promise<OrderDetail | null> {
  const { data } = await magento(
    ORDER_DOCUMENT,
    { number },
    { store: access.store, method: "POST", token },
  );
  const order = data.customer?.orders?.items?.[0];
  if (!order || order.number !== number) return null;
  const cancellable = order.available_actions.includes("CANCEL");
  return toOrderDetail(order, cancellable ? await fetchCancellationReasons(access, token) : []);
}

/**
 * The store's cancellation reasons, read only for an order Magento offers to cancel: its own
 * request, so a shop without Magento's order cancellation modules (whose schema then lacks the
 * field) still gets its order pages. A failure hides the button only (spec 00 rule 21).
 */
async function fetchCancellationReasons(access: CustomerAccess, token: string): Promise<string[]> {
  try {
    const { data } = await magento(
      CANCELLATION_REASONS_DOCUMENT,
      {},
      { store: access.store, method: "POST", token },
    );
    return cancellationReasons(data.storeConfig);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MagentoUnauthenticated) throw error;
    console.error("customer: the cancellation reasons could not be read", { error: String(error) });
    return [];
  }
}

/**
 * The store's cancellation reasons, in Magento's order (`sales/cancellation/reasons`), each once;
 * one longer than the action takes is left out.
 */
function cancellationReasons(
  config: { order_cancellation_reasons: ({ description: string } | null)[] } | null | undefined,
): string[] {
  const reasons = (config?.order_cancellation_reasons ?? []).flatMap((reason) =>
    reason?.description && reason.description.length <= CANCELLATION_REASON_LENGTH.max
      ? [reason.description]
      : [],
  );
  return [...new Set(reasons)];
}

/**
 * What cancelling the customer's order with that number needs: Magento's ID of the order and the
 * store's reasons; null when the customer has no order with that number.
 */
export async function fetchOrderCancellation(
  access: CustomerAccess,
  token: string,
  number: string,
): Promise<{ id: string; reasons: string[] } | null> {
  const { data } = await magento(
    ORDER_CANCELLATION_DOCUMENT,
    { number },
    { store: access.store, method: "POST", token },
  );
  const order = data.customer?.orders?.items?.[0];
  return order && order.number === number
    ? { id: order.id, reasons: cancellationReasons(data.storeConfig) }
    : null;
}

/** How long `cancelOrder` may take: a refund through the payment provider (above). */
const CANCEL_ORDER_TIMEOUT_MS = 30_000;

/**
 * Asks Magento to cancel the order (`cancelOrder`): null when it did, else its refusal's message
 * (the order shipped, already canceled, cancellation off in the store). Magento decides.
 */
export async function fetchCancelOrder(
  access: CustomerAccess,
  token: string,
  orderId: string,
  reason: string,
): Promise<{ refused: string | null }> {
  const { data } = await magento(
    CANCEL_ORDER_DOCUMENT,
    { input: { order_id: orderId, reason } },
    {
      store: access.store,
      method: "POST",
      token,
      browser: access.browser,
      // A paid order is refunded, not just canceled: Magento refunds through the payment provider
      // and sends its e-mail within this request, which can take longer than a read's 8 s. Never
      // retried (a POST is sent once); an answer that does not come is an unknown outcome.
      timeoutMs: CANCEL_ORDER_TIMEOUT_MS,
    },
  );
  const output = data.cancelOrder;
  if (!output) throw new Error("cancelOrder answered nothing");
  const refused = output.errorV2?.message || output.error || null;
  if (!refused && !output.order) throw new Error("cancelOrder answered no order and no error");
  return { refused };
}

export type AddressInput = {
  readonly firstName: string;
  readonly lastName: string;
  readonly company: string;
  readonly street: readonly string[];
  readonly city: string;
  readonly postcode: string;
  readonly countryCode: string;
  readonly regionId: number | null;
  readonly region: string;
  readonly telephone: string;
  readonly vatId: string;
  readonly defaultShipping: boolean;
  readonly defaultBilling: boolean;
};

function addressInput(address: AddressInput) {
  return {
    firstname: address.firstName,
    lastname: address.lastName,
    company: address.company,
    street: [...address.street],
    city: address.city,
    postcode: address.postcode,
    country_code: address.countryCode as CountryCodeEnum,
    region:
      address.regionId === null ? { region: address.region } : { region_id: address.regionId },
    telephone: address.telephone,
    vat_id: address.vatId,
    default_shipping: address.defaultShipping,
    default_billing: address.defaultBilling,
  };
}

export async function fetchCreateAddress(
  access: CustomerAccess,
  token: string,
  address: AddressInput,
): Promise<void> {
  const { data } = await magento(
    CREATE_ADDRESS_DOCUMENT,
    { input: addressInput(address) },
    { store: access.store, method: "POST", token, browser: access.browser },
  );
  if (!data.createCustomerAddress?.uid) throw new Error("createCustomerAddress answered nothing");
}

export async function fetchUpdateAddress(
  access: CustomerAccess,
  token: string,
  uid: string,
  address: AddressInput,
): Promise<void> {
  const { data } = await magento(
    UPDATE_ADDRESS_DOCUMENT,
    { uid, input: addressInput(address) },
    { store: access.store, method: "POST", token, browser: access.browser },
  );
  if (!data.updateCustomerAddressV2?.uid)
    throw new Error("updateCustomerAddressV2 answered nothing");
}

export async function fetchDeleteAddress(
  access: CustomerAccess,
  token: string,
  uid: string,
): Promise<void> {
  const { data } = await magento(
    DELETE_ADDRESS_DOCUMENT,
    { uid },
    { store: access.store, method: "POST", token, browser: access.browser },
  );
  if (data.deleteCustomerAddressV2 !== true) throw new Error("deleteCustomerAddressV2 refused");
}

/** Changes the names or the newsletter subscription (`updateCustomerV2`). */
export async function fetchUpdateCustomer(
  access: CustomerAccess,
  token: string,
  input: { firstname?: string; lastname?: string; is_subscribed?: boolean },
): Promise<void> {
  const { data } = await magento(
    UPDATE_CUSTOMER_DOCUMENT,
    { input },
    { store: access.store, method: "POST", token, browser: access.browser },
  );
  if (!data.updateCustomerV2?.customer) throw new Error("updateCustomerV2 answered nothing");
}

/** Changes the e-mail address; Magento checks the password. */
export async function fetchUpdateEmail(
  access: CustomerAccess,
  token: string,
  email: string,
  password: string,
): Promise<void> {
  const { data } = await magento(
    UPDATE_EMAIL_DOCUMENT,
    { email, password },
    { store: access.store, method: "POST", token, browser: access.browser },
  );
  if (!data.updateCustomerEmail?.customer) throw new Error("updateCustomerEmail answered nothing");
}

/** Changes the password; Magento checks the current one and revokes the customer's other tokens. */
export async function fetchChangePassword(
  access: CustomerAccess,
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const { data } = await magento(
    CHANGE_PASSWORD_DOCUMENT,
    { currentPassword, newPassword },
    { store: access.store, method: "POST", token, browser: access.browser },
  );
  if (!data.changeCustomerPassword) throw new Error("changeCustomerPassword answered nothing");
}

/**
 * Adds an order's items to the customer's cart; answers the cart's masked ID and Magento's messages
 * for the items it could not add (out of stock, disabled, removed).
 */
export async function fetchReorder(
  access: CustomerAccess,
  token: string,
  number: string,
): Promise<{ cartId: string; refused: string[] }> {
  const { data } = await magento(
    REORDER_DOCUMENT,
    { number },
    { store: access.store, method: "POST", token, browser: access.browser },
  );
  const output = data.reorderItems;
  if (!output?.cart.id) throw new Error("reorderItems answered no cart");
  return {
    cartId: output.cart.id,
    refused: output.userInputErrors.flatMap((error) => (error?.message ? [error.message] : [])),
  };
}
