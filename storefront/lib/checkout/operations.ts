import "server-only";

import type { CartAccess } from "@/lib/cart/operations";
import { toCart } from "@/lib/cart/to-cart";
import type { AddressFields } from "@/lib/address/types";
import { graphql } from "@/lib/graphql/gql";
import type { CartAddressInput } from "@/lib/graphql/graphql";
import { magento } from "@/lib/magento/magento";

import { toCheckoutAddress } from "./address";
import { rateTimeoutMs } from "./shipping/registry";
import { toShippingMethods } from "./shipping-methods";
import type { QuoteShippingMethods } from "./shipping-methods";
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
