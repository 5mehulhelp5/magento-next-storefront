import "server-only";

import type { CartAccess } from "@/lib/cart/operations";
import { toCart } from "@/lib/cart/to-cart";
import type { AddressFields } from "@/lib/address/types";
import { graphql } from "@/lib/graphql/gql";
import type { CartAddressInput } from "@/lib/graphql/graphql";
import {
  MagentoBadRequest,
  MagentoForbidden,
  MagentoGraphQLError,
  MagentoUnauthenticated,
  magento,
} from "@/lib/magento/magento";
import type { MagentoErrorEntry } from "@/lib/magento/magento";

import { toCheckoutAddress } from "./address";
import { rateTimeoutMs } from "./shipping/registry";
import { toShippingMethods } from "./shipping-methods";
import type { QuoteShippingMethods } from "./shipping-methods";
import type { PlaceAnswer, OrderLookup } from "./placement";
import type { PaymentMethodInput } from "./payment/types";
import type { CheckoutCart } from "./types";

// The checkout's Magento calls (spec 06, section 2). Every one is a POST outside any cache (spec 00
// rule 3), with the customer token when the quote is a customer's and, on mutations, the visitor's
// browser context (spec 01, section 1.3). All state lives on the quote, so a reload reads it back.

export const CHECKOUT_ADDRESS_FRAGMENT = graphql(`
  fragment CheckoutAddressFields on CartAddressInterface {
    firstname
    lastname
    company
    street
    city
    region {
      code
      label
      region_id
    }
    postcode
    country {
      code
      label
    }
    telephone
    vat_id
    customer_address_uid
  }
`);

export const CHECKOUT_SHIPPING_METHODS_FRAGMENT = graphql(`
  fragment CheckoutShippingMethods on ShippingCartAddress {
    available_shipping_methods {
      carrier_code
      method_code
      carrier_title
      method_title
      available
      amount {
        value
        currency
      }
    }
    selected_shipping_method {
      carrier_code
      method_code
      carrier_title
      method_title
      amount {
        value
        currency
      }
    }
  }
`);

const CHECKOUT_DOCUMENT = graphql(`
  query CheckoutCart($cartId: String!) {
    cart(cart_id: $cartId) {
      ...CartFields
      email
      is_virtual
      shipping_addresses {
        ...CheckoutAddressFields
        ...CheckoutShippingMethods
      }
      billing_address {
        ...CheckoutAddressFields
      }
      available_payment_methods {
        code
        title
      }
      selected_payment_method {
        code
      }
    }
  }
`);

const SET_GUEST_EMAIL_DOCUMENT = graphql(`
  mutation SetGuestEmail($cartId: String!, $email: String!) {
    setGuestEmailOnCart(input: { cart_id: $cartId, email: $email }) {
      cart {
        email
      }
    }
  }
`);

/** The quote with that masked ID; null when Magento no longer has it, or it is not this visitor's. */
export async function fetchCheckoutCart(
  access: CartAccess,
  cartId: string,
): Promise<CheckoutCart | null> {
  const { data } = await magento(
    CHECKOUT_DOCUMENT,
    { cartId },
    {
      store: access.store,
      method: "POST",
      token: access.token,
      acceptPartial: true,
      timeoutMs: rateTimeoutMs(),
    },
  );
  const cart = data.cart;
  if (!cart) return null;
  const shipping = cart.shipping_addresses[0] ?? null;
  const methods = shipping ? toShippingMethods(shipping) : null;
  return {
    cart: toCart(cart),
    email: cart.email || null,
    isVirtual: cart.is_virtual === true,
    shippingAddress: shipping && toCheckoutAddress(shipping),
    billingAddress: cart.billing_address ? toCheckoutAddress(cart.billing_address) : null,
    shipping: methods?.selected?.amount.value ?? null,
    shippingMethods: methods?.available ?? [],
    shippingMethod: methods?.selected ?? null,
    paymentMethods: (cart.available_payment_methods ?? []).flatMap((method) =>
      method?.code ? [{ code: method.code, title: method.title || method.code }] : [],
    ),
    paymentMethod: cart.selected_payment_method?.code || null,
  };
}

/** Sets a guest quote's e-mail address (`setGuestEmailOnCart`); answers the address Magento keeps. */
export async function fetchSetGuestEmail(
  access: CartAccess,
  cartId: string,
  email: string,
): Promise<string | null> {
  const { data } = await magento(
    SET_GUEST_EMAIL_DOCUMENT,
    { cartId, email },
    { store: access.store, method: "POST", browser: access.browser },
  );
  return data.setGuestEmailOnCart?.cart.email ?? null;
}

const SET_SHIPPING_ADDRESS_DOCUMENT = graphql(`
  mutation SetCheckoutShippingAddress($cartId: String!, $address: ShippingAddressInput!) {
    setShippingAddressesOnCart(input: { cart_id: $cartId, shipping_addresses: [$address] }) {
      cart {
        is_virtual
        shipping_addresses {
          ...CheckoutShippingMethods
        }
      }
    }
  }
`);

const SET_BILLING_ADDRESS_DOCUMENT = graphql(`
  mutation SetCheckoutBillingAddress($cartId: String!, $address: BillingAddressInput!) {
    setBillingAddressOnCart(input: { cart_id: $cartId, billing_address: $address }) {
      cart {
        is_virtual
        shipping_addresses {
          ...CheckoutShippingMethods
        }
      }
    }
  }
`);

/** An address for the quote: a new one, or one of the signed-in customer's address book. */
export type QuoteAddress =
  | { readonly kind: "new"; readonly address: AddressFields; readonly save: boolean }
  | { readonly kind: "saved"; readonly uid: string };

function cartAddressInput(address: AddressFields, save: boolean): CartAddressInput {
  return {
    firstname: address.firstName,
    lastname: address.lastName,
    company: address.company,
    street: [address.street, ...address.streetMore.filter((line) => line.length > 0)],
    city: address.city,
    postcode: address.postcode,
    country_code: address.countryCode,
    ...(address.regionId === null ? { region: address.region } : { region_id: address.regionId }),
    telephone: address.telephone,
    vat_id: address.vatId,
    save_in_address_book: save,
  };
}

/**
 * Sets the quote's shipping address (`setShippingAddressesOnCart`), which runs the carriers; answers
 * the methods Magento found for it and the one still chosen, if any.
 */
export async function fetchSetShippingAddress(
  access: CartAccess,
  cartId: string,
  address: QuoteAddress,
): Promise<QuoteShippingMethods> {
  const { data } = await magento(
    SET_SHIPPING_ADDRESS_DOCUMENT,
    {
      cartId,
      address:
        address.kind === "saved"
          ? { customer_address_uid: address.uid }
          : { address: cartAddressInput(address.address, address.save) },
    },
    {
      store: access.store,
      method: "POST",
      token: access.token,
      browser: access.browser,
      timeoutMs: rateTimeoutMs(),
    },
  );
  const shipping = data.setShippingAddressesOnCart?.cart.shipping_addresses[0];
  return shipping ? toShippingMethods(shipping) : { available: [], selected: null };
}

/**
 * Sets the quote's billing address (`setBillingAddressOnCart`): the shipping address
 * (`same_as_shipping`), a new address or a saved one. Answers the methods Magento offers for the
 * quote's shipping address afterwards, and the one chosen: `same_as_shipping` puts a copy of the
 * address in the shipping address's place, which holds no method.
 */
export async function fetchSetBillingAddress(
  access: CartAccess,
  cartId: string,
  address: QuoteAddress | "shipping",
): Promise<QuoteShippingMethods> {
  const { data } = await magento(
    SET_BILLING_ADDRESS_DOCUMENT,
    {
      cartId,
      address:
        address === "shipping"
          ? { same_as_shipping: true }
          : address.kind === "saved"
            ? { customer_address_uid: address.uid }
            : { address: cartAddressInput(address.address, address.save) },
    },
    {
      store: access.store,
      method: "POST",
      token: access.token,
      browser: access.browser,
      timeoutMs: rateTimeoutMs(),
    },
  );
  const shipping = data.setBillingAddressOnCart?.cart.shipping_addresses[0];
  return shipping ? toShippingMethods(shipping) : { available: [], selected: null };
}

const SET_SHIPPING_METHOD_DOCUMENT = graphql(`
  mutation SetCheckoutShippingMethod(
    $cartId: String!
    $carrierCode: String!
    $methodCode: String!
  ) {
    setShippingMethodsOnCart(
      input: {
        cart_id: $cartId
        shipping_methods: [{ carrier_code: $carrierCode, method_code: $methodCode }]
      }
    ) {
      cart {
        is_virtual
      }
    }
  }
`);

/** Chooses the quote's delivery method (`setShippingMethodsOnCart`), one Magento offered for it. */
export async function fetchSetShippingMethod(
  access: CartAccess,
  cartId: string,
  method: { readonly carrierCode: string; readonly methodCode: string },
): Promise<void> {
  await magento(
    SET_SHIPPING_METHOD_DOCUMENT,
    { cartId, carrierCode: method.carrierCode, methodCode: method.methodCode },
    {
      store: access.store,
      method: "POST",
      token: access.token,
      browser: access.browser,
      timeoutMs: rateTimeoutMs(),
    },
  );
}

const SET_PAYMENT_METHOD_DOCUMENT = graphql(`
  mutation SetCheckoutPaymentMethod($cartId: String!, $method: PaymentMethodInput!) {
    setPaymentMethodOnCart(input: { cart_id: $cartId, payment_method: $method }) {
      cart {
        selected_payment_method {
          code
        }
      }
    }
  }
`);

/** Sets the quote's payment method (`setPaymentMethodOnCart`), as the method's adapter mapped it. */
export async function fetchSetPaymentMethod(
  access: CartAccess,
  cartId: string,
  method: PaymentMethodInput,
): Promise<void> {
  await magento(
    SET_PAYMENT_METHOD_DOCUMENT,
    { cartId, method: { ...method } },
    { store: access.store, method: "POST", token: access.token, browser: access.browser },
  );
}

const PLACE_ORDER_DOCUMENT = graphql(`
  mutation PlaceCheckoutOrder($cartId: String!) {
    placeOrder(input: { cart_id: $cartId }) {
      errors {
        code
        message
      }
      orderV2 {
        number
        token
      }
    }
  }
`);

/**
 * Places the order (`placeOrder`), once: the Magento client sends a mutation once and never again
 * (spec 01 section 1.2), and only the placement action calls this, under the cart's lock (rule 16
 * of spec 00). An order is `placed`; Magento's own refusal (its `errors`, or a GraphQL error
 * answered by Magento) is `refused`; anything that leaves it open whether Magento placed it (a
 * timeout, a broken connection, a fault inside Magento) is `unknown`.
 */
export async function fetchPlaceOrder(
  access: CartAccess,
  cartId: string,
  timeoutMs: number,
): Promise<PlaceAnswer> {
  let data;
  let errors;
  try {
    ({ data, errors } = await magento(
      PLACE_ORDER_DOCUMENT,
      { cartId },
      {
        store: access.store,
        method: "POST",
        token: access.token,
        browser: access.browser,
        timeoutMs,
      },
    ));
  } catch (error) {
    if (error instanceof MagentoGraphQLError) {
      return refusedOnly(error.errors) ? refusal(error.errors) : { kind: "unknown" };
    }
    // Refused before Magento's resolver ran: our request (400), the token (401), the origin
    // secret (403). Any other answer, a 500 or another 4xx from a proxy among them, is unknown.
    if (
      (error instanceof MagentoBadRequest && error.status === 400) ||
      error instanceof MagentoUnauthenticated ||
      error instanceof MagentoForbidden
    ) {
      return { kind: "refused", message: null };
    }
    return { kind: "unknown" };
  }
  const placed = data.placeOrder;
  const number = placed?.orderV2?.number;
  if (number) return { kind: "placed", order: { number, token: placed.orderV2?.token || null } };
  // Magento's own refusal: the output's `errors`, each with one of its codes.
  const own = (placed?.errors ?? []).flatMap((entry) => (entry ? [entry] : []));
  if (own.length > 0) return { kind: "refused", message: own[0]?.message || null };
  // Errors beside a null order: a refusal only when each is about the request.
  return errors.length > 0 && refusedOnly(errors) ? refusal(errors) : { kind: "unknown" };
}

/**
 * Categories with which Magento refuses a request as asked, before it places anything (the cart,
 * the input, the customer). Anything else, an `internal` error or one with no category among them,
 * may come after the order was committed (an observer that throws), so its outcome is unknown.
 */
const REFUSAL_CATEGORIES = new Set([
  "graphql-input",
  "graphql-no-such-entity",
  "graphql-authorization",
  "graphql-authentication",
]);

function refusedOnly(errors: readonly MagentoErrorEntry[]): boolean {
  return errors.every((entry) => entry.category && REFUSAL_CATEGORIES.has(entry.category));
}

function refusal(errors: readonly MagentoErrorEntry[]): PlaceAnswer {
  return { kind: "refused", message: errors[0]?.message || null };
}

const ORDER_BY_CART_DOCUMENT = graphql(`
  query OrderByCartId($cartId: String!) {
    orderByCartId(cart_id: $cartId) {
      status
      order {
        number
        token
      }
    }
  }
`);

/** The order placed from the cart, if any (`orderByCartId`, `Shubo_HeadlessGraphQl`). */
export async function fetchOrderByCartId(access: CartAccess, cartId: string): Promise<OrderLookup> {
  const { data } = await magento(
    ORDER_BY_CART_DOCUMENT,
    { cartId },
    { store: access.store, method: "POST", token: access.token },
  );
  const found = data.orderByCartId;
  return found.status === "PLACED" && found.order?.number
    ? { kind: "placed", order: { number: found.order.number, token: found.order.token || null } }
    : { kind: "none" };
}
