import "server-only";
import { z } from "zod";

import { emailSchema } from "@/lib/customer/input";
import { CANCELLATION_REASON_LENGTH, ORDER_NUMBER } from "@/lib/customer/limits";

import { LAST_NAME_LENGTH, ORDER_TOKEN_LENGTH } from "./limits";

// The guest order actions' and the cancellation link's input (spec 05 section 3, P6-9). Every
// schema is strict; none names an order ID: the cookie holds the order's token.

const ORDER = z.string().trim().regex(ORDER_NUMBER);

/** "Find a guest order": the number, the e-mail and the billing last name, as Magento compares them. */
export const findGuestOrderSchema = z.strictObject({
  number: ORDER,
  email: z.string().trim().pipe(emailSchema),
  lastName: z.string().trim().min(LAST_NAME_LENGTH.min).max(LAST_NAME_LENGTH.max),
});

/** A guest's cancellation request: the order's number on the page, and one of the store's reasons. */
export const guestCancellationSchema = z.strictObject({
  number: z.string().regex(ORDER_NUMBER),
  reason: z.string().min(CANCELLATION_REASON_LENGTH.min).max(CANCELLATION_REASON_LENGTH.max),
});

/**
 * The e-mail's cancellation link (`Magento\OrderCancellation\Model\Email\ConfirmationKeySender`):
 * `order_id`, the order's uid (base64 of its ID); `confirmation_key`, Magento's 32-character key;
 * `orderRef`, the order's token; and `action=cancel`, which the proxy routes on.
 */
export const cancellationLinkSchema = z.strictObject({
  order_id: z
    .string()
    .min(1)
    .max(24)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  confirmation_key: z
    .string()
    .length(32)
    .regex(/^[A-Za-z0-9]+$/),
  orderRef: z
    .string()
    .min(1)
    .max(ORDER_TOKEN_LENGTH.max)
    .regex(/^[A-Za-z0-9+/=:_-]+$/),
  action: z.literal("cancel"),
});
