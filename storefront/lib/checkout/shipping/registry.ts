import { builtinShippingAdapter } from "./builtin/adapter";
import type { ShippingAdapter, ShippingAdapterManifest } from "./types";

// The shipping adapters registered in the build (spec 06, section 4.1). A carrier code Magento
// returns with no adapter here falls back to the built-in adapter's plain rendering.

export const SHIPPING_ADAPTERS: readonly ShippingAdapter[] = [builtinShippingAdapter];

export function shippingAdapterFor(
  carrierCode: string,
  adapters: readonly ShippingAdapter[] = SHIPPING_ADAPTERS,
): ShippingAdapter {
  return (
    adapters.find((a) => a.manifest.carrierCodes.includes(carrierCode)) ?? builtinShippingAdapter
  );
}

export const SHIPPING_MANIFESTS: readonly ShippingAdapterManifest[] = SHIPPING_ADAPTERS.map(
  (a) => a.manifest,
);
