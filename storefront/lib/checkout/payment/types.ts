// The payment adapter interface (spec 06, section 5.1). An adapter renders the Magento payment
// methods whose codes its manifest names; the checkout's placement action (section 5.2) is the one
// caller of `placeOrder`, for every adapter.

import type { ComponentType } from "react";
import type { z } from "zod";

import type { StoreContext } from "@/lib/store/request";

/** When money moves (spec 06, section 5). */
export type PaymentKind = "none" | "pay-first" | "order-first";

/** The Content Security Policy directives an adapter may add hosts to on `/checkout`. */
export type CheckoutCspDirective = "script-src" | "frame-src" | "connect-src" | "img-src";

export type CheckoutCspHosts = { readonly [D in CheckoutCspDirective]?: readonly string[] };

/**
 * `manifest.ts`: plain data with no imports, read at build time by the Content Security Policy and
 * by `check:rules` (rule 28), which compares `callbackPrefixes` with the proxy matcher, the platform
 * rewrites and the firewall bypass list (spec 06, section 6).
 */
export type PaymentAdapterManifest = {
  readonly id: string;
  /** The Magento payment method codes the adapter renders. */
  readonly methodCodes: readonly string[];
  readonly kind: PaymentKind;
  readonly cspHosts: CheckoutCspHosts;
  /** Path prefixes of the provider's callbacks, each `/segment/…/`, forwarded to Magento. */
  readonly callbackPrefixes: readonly string[];
};

/** The cart a checkout call acts on: a guest cart by its masked ID, a customer's with the token. */
export type CheckoutCart = {
  readonly store: StoreContext;
  readonly cartId: string;
  readonly token?: string;
};

/** The provider's state of the cart's payment, as Magento reports it (spec 06, section 5.1). */
export type PaymentState = "none" | "unpaid" | "paid" | "blocked" | "unknown";

/** An amount in the cart's currency, as Magento states it; the storefront computes none. */
export type PaymentAmount = { readonly value: number; readonly currency: string };

export type PaymentSessionData = Readonly<Record<string, string | number | boolean | null>>;

/**
 * What the session step returns: the data the client form needs (never a secret) with the amount
 * it was made for, or the payment state when a session of this cart is already paid (session rule
 * 1: no new session while `paid`).
 */
export type PaymentSessionResult =
  | {
      readonly status: "session";
      readonly data: PaymentSessionData;
      readonly amount: PaymentAmount;
    }
  | { readonly status: "paid" };

/**
 * The fields of Magento's `PaymentMethodInput` an adapter fills for `setPaymentMethodOnCart`. A
 * provider's adapter adds its own module's input field here when it is built (P6-7).
 */
export type PaymentMethodInput = {
  readonly code: string;
  readonly purchase_order_number?: string;
};

/** Props of an adapter's client form (`'use client'`; it never imports Magento code, rule 12). */
export type PaymentFormProps = {
  readonly methodCode: string;
  readonly session: PaymentSessionData | null;
  readonly disabled: boolean;
  readonly onResult: (result: unknown) => void;
  readonly onError: (message: string) => void;
};

/** What the client must still do after `placeOrder`, for an order-first adapter. */
export type AfterPlacement = {
  readonly next: (cart: CheckoutCart, orderNumber: string) => Promise<"done" | "challenge">;
};

/** The test-mode credentials' variable names and the test cards the browser tests use. */
export type PaymentTestData = {
  readonly credentialNames: readonly string[];
  readonly cards: {
    readonly success?: string;
    readonly challenge?: string;
    readonly decline?: string;
  };
};

/**
 * A registered payment adapter. The server parts live in its folder's server modules (the session
 * step and payment state in an `operations.ts`); the result schema is strict (rule 13) and is parsed
 * by the checkout's own action before `toPaymentInput` maps it.
 */
export type PaymentAdapter<Result = unknown> = {
  readonly manifest: PaymentAdapterManifest;
  readonly session?: (cart: CheckoutCart) => Promise<PaymentSessionResult>;
  readonly paymentState?: (cart: CheckoutCart) => Promise<PaymentState>;
  readonly result: z.ZodType<Result>;
  readonly toPaymentInput: (result: Result) => PaymentMethodInput;
  readonly afterPlacement?: AfterPlacement;
  readonly form?: ComponentType<PaymentFormProps>;
  readonly testData: PaymentTestData;
};
