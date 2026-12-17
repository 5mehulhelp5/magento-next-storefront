// Checkout domain types (spec 06, section 2). Pages and components use these, never GraphQL result
// types. Every figure is Magento's (spec 00 rule 5).

import type { Cart } from "@/lib/cart/types";

/** The quote as the checkout reads it: the cart's lines and totals, and what the steps have set. */
export type CheckoutCart = {
  readonly cart: Cart;
  /** The quote's e-mail address: a guest's once the contact step set it, a customer's own. */
  readonly email: string | null;
  /** Only virtual or downloadable lines: no shipping address and no delivery step. */
  readonly virtual: boolean;
  /** The chosen delivery method's price; null until one is chosen. */
  readonly shipping: number | null;
};

/**
 * What the checkout page shows: the steps on the visitor's quote, or the empty-cart state when the
 * cookie names no usable cart, or one with no lines (spec 06 section 2).
 */
export type CheckoutState =
  | { readonly kind: "empty" }
  | { readonly kind: "open"; readonly quote: CheckoutCart; readonly signedIn: boolean };

/** The one step of P6-13: the contact step's answer (`setCheckoutEmail`). */
export type ContactResult =
  | { readonly ok: true; readonly email: string }
  | {
      readonly ok: false;
      /**
       * `invalid`: the address failed the schema; `refused`: Magento refused it (its message in
       * `message`); `customer`: a signed-in visitor's quote carries the account's address, which
       * the step does not change; `gone`: the cookie names no usable cart; `unavailable`: Magento
       * could not be reached.
       */
      readonly reason: "invalid" | "refused" | "customer" | "gone" | "unavailable";
      readonly message?: string;
    };
