import { offlineAdapter } from "./offline/adapter";
import type { PaymentAdapter, PaymentAdapterManifest, PaymentMethodInput } from "./types";

// The payment adapters registered in the build (spec 06, section 5). Magento's configuration
// decides which of their methods a store offers; a method Magento returns with no adapter here is
// not shown (`paymentAdapterFor` answers null, and the caller logs it).

/** A registered adapter: its result is parsed again by its own strict schema before it is mapped. */
export type RegisteredPaymentAdapter = Omit<PaymentAdapter, "toPaymentInput"> & {
  readonly toPaymentInput: (result: unknown) => PaymentMethodInput;
};

function register<Result>(adapter: PaymentAdapter<Result>): RegisteredPaymentAdapter {
  return {
    ...adapter,
    toPaymentInput: (result) => adapter.toPaymentInput(adapter.result.parse(result)),
  };
}

export const PAYMENT_ADAPTERS: readonly RegisteredPaymentAdapter[] = [register(offlineAdapter)];

export function paymentAdapterFor(
  methodCode: string,
  adapters: readonly RegisteredPaymentAdapter[] = PAYMENT_ADAPTERS,
): RegisteredPaymentAdapter | null {
  return adapters.find((a) => a.manifest.methodCodes.includes(methodCode)) ?? null;
}

export const PAYMENT_MANIFESTS: readonly PaymentAdapterManifest[] = PAYMENT_ADAPTERS.map(
  (a) => a.manifest,
);
