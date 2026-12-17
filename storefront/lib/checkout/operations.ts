import "server-only";

import type { CartAccess } from "@/lib/cart/operations";
import { toCart } from "@/lib/cart/to-cart";
import { graphql } from "@/lib/graphql/gql";
import { magento } from "@/lib/magento/magento";

import type { CheckoutCart } from "./types";

// The checkout's Magento calls (spec 06, section 2). Every one is a POST outside any cache (spec 00
// rule 3), with the customer token when the quote is a customer's and, on mutations, the visitor's
// browser context (spec 01, section 1.3). All state lives on the quote, so a reload reads it back.

const CHECKOUT_DOCUMENT = graphql(`
  query CheckoutCart($cartId: String!) {
    cart(cart_id: $cartId) {
      ...CartFields
      email
      is_virtual
      shipping_addresses {
        selected_shipping_method {
          amount {
            value
          }
        }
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
  const method = cart.shipping_addresses[0]?.selected_shipping_method;
  return {
    cart: toCart(cart),
    email: cart.email || null,
    virtual: cart.is_virtual,
    shipping: method?.amount.value ?? null,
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
