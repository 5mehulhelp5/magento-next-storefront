import "server-only";

import type { CartAccess } from "@/lib/cart/operations";
import { toCart } from "@/lib/cart/to-cart";
import type { AddressFields } from "@/lib/address/types";
import { graphql } from "@/lib/graphql/gql";
import type { CartAddressInput } from "@/lib/graphql/graphql";
import { magento } from "@/lib/magento/magento";

import { toCheckoutAddress } from "./address";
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

const CHECKOUT_DOCUMENT = graphql(`
  query CheckoutCart($cartId: String!) {
    cart(cart_id: $cartId) {
      ...CartFields
      email
      is_virtual
      shipping_addresses {
        ...CheckoutAddressFields
        selected_shipping_method {
          amount {
            value
          }
        }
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
    { store: access.store, method: "POST", token: access.token, acceptPartial: true },
  );
  const cart = data.cart;
  if (!cart) return null;
  const shipping = cart.shipping_addresses[0] ?? null;
  return {
    cart: toCart(cart),
    email: cart.email || null,
    isVirtual: cart.is_virtual === true,
    shippingAddress: shipping && toCheckoutAddress(shipping),
    billingAddress: cart.billing_address ? toCheckoutAddress(cart.billing_address) : null,
    shipping: shipping?.selected_shipping_method?.amount.value ?? null,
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
      }
    }
  }
`);

const SET_BILLING_ADDRESS_DOCUMENT = graphql(`
  mutation SetCheckoutBillingAddress($cartId: String!, $address: BillingAddressInput!) {
    setBillingAddressOnCart(input: { cart_id: $cartId, billing_address: $address }) {
      cart {
        is_virtual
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

/** Sets the quote's shipping address (`setShippingAddressesOnCart`), which runs the carriers. */
export async function fetchSetShippingAddress(
  access: CartAccess,
  cartId: string,
  address: QuoteAddress,
): Promise<void> {
  await magento(
    SET_SHIPPING_ADDRESS_DOCUMENT,
    {
      cartId,
      address:
        address.kind === "saved"
          ? { customer_address_uid: address.uid }
          : { address: cartAddressInput(address.address, address.save) },
    },
    { store: access.store, method: "POST", token: access.token, browser: access.browser },
  );
}

/**
 * Sets the quote's billing address (`setBillingAddressOnCart`): the shipping address
 * (`same_as_shipping`), a new address or a saved one.
 */
export async function fetchSetBillingAddress(
  access: CartAccess,
  cartId: string,
  address: QuoteAddress | "shipping",
): Promise<void> {
  await magento(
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
    { store: access.store, method: "POST", token: access.token, browser: access.browser },
  );
}
