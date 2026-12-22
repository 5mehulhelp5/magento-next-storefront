// Checkout domain types (spec 06, section 2). Pages and components use these, never GraphQL result
// types. Every figure is Magento's (spec 00 rule 5).

import type { Cart } from "@/lib/cart/types";
import type { AccountAddress } from "@/lib/customer/types";

import type { ShippingMethod } from "./shipping/types";

/** An address on the quote. */
export type CheckoutAddress = {
  readonly firstName: string;
  readonly lastName: string;
  readonly company: string | null;
  readonly street: readonly string[];
  readonly city: string;
  /** Magento's region: its ID where Magento lists the country's regions. */
  readonly region: {
    readonly id: number | null;
    readonly name: string | null;
    readonly code: string | null;
  } | null;
  readonly postcode: string | null;
  readonly countryCode: string;
  /** The country's name, as Magento answers it. */
  readonly countryName: string;
  readonly telephone: string | null;
  readonly vatId: string | null;
  /** The signed-in customer's saved address the quote's address came from, if any. */
  readonly customerAddressUid: string | null;
};

/** The quote as the checkout reads it: the cart's lines and totals, and what the steps have set. */
export type CheckoutCart = {
  readonly cart: Cart;
  /** The quote's e-mail address: a guest's once the contact step set it, a customer's own. */
  readonly email: string | null;
  /** Only virtual or downloadable items: no shipping address and no delivery step. */
  readonly isVirtual: boolean;
  readonly shippingAddress: CheckoutAddress | null;
  readonly billingAddress: CheckoutAddress | null;
  /** The chosen delivery method's price; null until one is chosen. */
  readonly shipping: number | null;
  /** The methods Magento offers for the quote's shipping address (none before one is set). */
  readonly shippingMethods: readonly ShippingMethod[];
  /** The chosen delivery method; null until one is chosen. */
  readonly shippingMethod: ShippingMethod | null;
  /** The payment methods Magento offers for the quote, in its order (spec 06 section 5). */
  readonly paymentMethods: readonly PaymentMethod[];
  /** The quote's payment method's code; null until one is set. */
  readonly paymentMethod: string | null;
};

/** One of Magento's payment methods for the quote: its code and its title in the store. */
export type PaymentMethod = { readonly code: string; readonly title: string };

/**
 * What the checkout page shows: the steps on the visitor's quote, or the empty-cart state when the
 * cookie names no usable cart, or one with no lines (spec 06 section 2).
 */
export type CheckoutState =
  | { readonly kind: "empty" }
  /** The cart's order is being placed, or its outcome is not known to the page yet. */
  | {
      readonly kind: "placement";
      readonly state: "placing" | "unknown" | "placed";
      readonly tab: string;
    }
  | {
      readonly kind: "open";
      readonly quote: CheckoutCart;
      /** The cart the page is drawn from, sealed (`lib/checkout/tab.ts`), for its placement. */
      readonly tab: string;
      readonly signedIn: boolean;
      /** The signed-in customer's address book; empty for a guest. */
      readonly addresses: readonly AccountAddress[];
    };

/**
 * Step 1's answer (`setCheckoutAddress`): the e-mail and addresses are on the quote, or a refusal.
 * `invalid` names the refused fields: `email`, or an address's field as `shipping.<field>` or
 * `billing.<field>`.
 */
export type AddressResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "invalid"; readonly fields: readonly string[] }
  | {
      readonly ok: false;
      /** Magento refused a call: its message, and `email` when it refused the e-mail address. */
      readonly reason: "refused";
      readonly message: string;
      readonly field?: "email";
    }
  | { readonly ok: false; readonly reason: "customer" | "gone" | "unavailable" };

/**
 * Step 2's answer (`setCheckoutShippingMethod`): the method is on the quote, or a refusal.
 * `invalid` is a method Magento does not offer for this quote (or a quote with no delivery step).
 */
export type ShippingMethodResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "refused"; readonly message: string }
  | { readonly ok: false; readonly reason: "invalid" | "gone" | "unavailable" };

/**
 * The placement's answer (`placeCheckoutOrder`, `checkoutPlacementStatus`; spec 06 section 5.2).
 * `placed` leaves for the confirmation page (`next`); `pending` waits on another attempt or an
 * outcome not known yet, and the page asks again; `failed` is Magento's refusal, with its words when
 * it gave any; `busy` is no lock (Redis down): nothing was sent. The other refusals come before
 * anything is sent: `invalid` names what is missing (`payment`, `agreements`, `steps`).
 */
export type PlacementResult =
  | { readonly ok: true; readonly next: string }
  | { readonly ok: false; readonly reason: "pending"; readonly state: "placing" | "unknown" }
  | { readonly ok: false; readonly reason: "failed"; readonly message: string | null }
  | {
      readonly ok: false;
      readonly reason: "invalid";
      readonly field: "payment" | "agreements" | "steps";
    }
  | { readonly ok: false; readonly reason: "refused"; readonly message: string }
  | { readonly ok: false; readonly reason: "none" | "busy" | "bot" | "gone" | "unavailable" };
