import type { OrderAddress, OrderDetail } from "@/lib/customer/types";

// Guest orders and the order confirmation (spec 06 section 7; spec 05 section 3, P6-9).

/** What the confirmation page shows of an order, besides the order detail's parts. */
export type OrderConfirmation = OrderDetail & {
  /** The billing address's first name, for "Thank you, Anna." */
  readonly firstName: string | null;
  /** Where Magento sent its confirmation e-mail. */
  readonly email: string | null;
  /** Nothing to ship: no delivery address or method. */
  readonly isVirtual: boolean;
  readonly billingAddress: OrderAddress | null;
  /** The payment method's code (`checkmo`, `banktransfer`, …), for the step's line under it. */
  readonly paymentCode: string | null;
  /** The instructions Magento stored on the order's payment (bank transfer, cash on delivery). */
  readonly paymentInstructions: string | null;
};

/**
 * What the confirmation page can show for the URL's number: the order (a guest's through the
 * `sf_guest_order` cookie, a customer's through the session), or only the number.
 */
export type ConfirmationRead =
  | { readonly kind: "order"; readonly order: OrderConfirmation }
  | { readonly kind: "number" };

/**
 * The lookup form's answer: the browser goes to the found order (`next`), or the form says why not.
 * `account`: number, e-mail and last name are all right, and the order was placed signed in.
 */
export type FindGuestOrderResult =
  | { readonly ok: true; readonly next: string }
  | { readonly ok: false; readonly reason: "invalid"; readonly fields: readonly string[] }
  | { readonly ok: false; readonly reason: "notFound" | "account" | "bot" | "unavailable" };

/**
 * A guest's cancellation request (`requestGuestOrderCancel`): Magento e-mailed the link that
 * confirms it, and the browser loads the order again (`next`); or Magento refused it, with its own
 * message; or this browser no longer holds the order (`expired`: its cookie ran out).
 */
export type GuestCancellationResult =
  | { readonly ok: true; readonly next: string }
  | { readonly ok: false; readonly reason: "invalid"; readonly fields: readonly string[] }
  | { readonly ok: false; readonly reason: "unavailable" | "expired" }
  | { readonly ok: false; readonly reason: "refused"; readonly message: string };

/** What Magento's cancellation link carries, under its own names (`cancellationLinkSchema`). */
export type CancellationLink = {
  readonly order_id: string;
  readonly confirmation_key: string;
  readonly orderRef: string;
};

/**
 * What the cancellation page shows: the question, while Magento still lets the order be canceled;
 * an order that is canceled; or a link that no longer works.
 */
export type CancellationRead =
  | { readonly kind: "open"; readonly number: string; readonly link: CancellationLink }
  | { readonly kind: "canceled"; readonly number: string }
  | { readonly kind: "invalid" };

/** The button's answer: canceled, Magento's refusal of the link, or no answer. */
export type ConfirmCancellationResult =
  | { readonly ok: true; readonly number: string }
  | { readonly ok: false; readonly reason: "refused" | "unavailable" };
