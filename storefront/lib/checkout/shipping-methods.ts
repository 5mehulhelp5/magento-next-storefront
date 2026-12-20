import type { ShippingMethod } from "./shipping/types";

// Magento's shipping methods for a quote's address, as the delivery step reads them (spec 06
// section 4): plain mapping, shared by the cart read and the address mutation's answer.

export type ShippingMethodsResult = {
  readonly available_shipping_methods?: ReadonlyArray<{
    readonly carrier_code: string;
    readonly method_code: string | null;
    readonly carrier_title: string;
    readonly method_title: string | null;
    readonly available: boolean;
    readonly amount: { readonly value: number | null; readonly currency: string | null };
  } | null> | null;
  readonly selected_shipping_method?: {
    readonly carrier_code: string;
    readonly method_code: string;
    readonly carrier_title: string;
    readonly method_title: string;
    readonly amount: { readonly value: number | null; readonly currency: string | null };
  } | null;
};

/** The methods Magento found for a quote's shipping address, and the one chosen. */
export type QuoteShippingMethods = {
  readonly available: readonly ShippingMethod[];
  readonly selected: ShippingMethod | null;
};

/**
 * Magento's methods as the delivery step shows them: only those Magento says are available (one it
 * lists with an error, "show method if not applicable", is not offered), with Magento's amount.
 */
export function toShippingMethods(address: ShippingMethodsResult): QuoteShippingMethods {
  const available: ShippingMethod[] = [];
  for (const method of address.available_shipping_methods ?? []) {
    if (!method?.available || !method.method_code) continue;
    if (method.amount.value === null || !method.amount.currency) continue;
    available.push({
      carrierCode: method.carrier_code,
      methodCode: method.method_code,
      carrierTitle: method.carrier_title,
      methodTitle: method.method_title ?? "",
      amount: { value: method.amount.value, currency: method.amount.currency },
    });
  }
  const chosen = address.selected_shipping_method;
  const selected =
    chosen && chosen.amount.value !== null
      ? {
          carrierCode: chosen.carrier_code,
          methodCode: chosen.method_code,
          carrierTitle: chosen.carrier_title,
          methodTitle: chosen.method_title,
          amount: { value: chosen.amount.value, currency: chosen.amount.currency ?? "" },
        }
      : null;
  return { available, selected };
}
