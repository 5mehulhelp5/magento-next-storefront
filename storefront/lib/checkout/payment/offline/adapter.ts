import { z } from "zod";

import type { PaymentAdapter, PaymentMethodInput } from "../types";
import { manifest } from "./manifest";

// The offline methods (spec 06, section 5.1): `setPaymentMethodOnCart` with the code, then
// `placeOrder`. Only `purchaseorder` carries a field, its PO number.

/** The storefront's own limit on a PO number; Magento's column width is checked in P6-7. */
export const MAX_PURCHASE_ORDER_NUMBER_LENGTH = 32;

export const OFFLINE_RESULT = z.discriminatedUnion("code", [
  z.strictObject({
    code: z.literal("purchaseorder"),
    purchaseOrderNumber: z.string().trim().min(1).max(MAX_PURCHASE_ORDER_NUMBER_LENGTH),
  }),
  z.strictObject({
    code: z.enum(["checkmo", "banktransfer", "cashondelivery", "free"]),
  }),
]);

export type OfflineResult = z.infer<typeof OFFLINE_RESULT>;

function toPaymentInput(result: OfflineResult): PaymentMethodInput {
  return result.code === "purchaseorder"
    ? { code: result.code, purchase_order_number: result.purchaseOrderNumber }
    : { code: result.code };
}

export const offlineAdapter: PaymentAdapter<OfflineResult> = {
  manifest,
  result: OFFLINE_RESULT,
  toPaymentInput,
  testData: { credentialNames: [], cards: {} },
};
