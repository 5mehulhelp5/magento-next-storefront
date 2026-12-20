import { builtinShippingAdapter } from "./builtin/adapter";
import type { ShippingAdapter } from "./types";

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

/** The route allows 60 s (spec 09, section 6): a rate call never waits longer than this. */
const RATE_TIMEOUT_CAP_MS = 55_000;

/**
 * The timeout for a Magento call that runs the carriers (the shipping address, the billing address
 * that can replace it, the quote's methods, a chosen method): the longest an adapter asks for
 * (`rateTimeoutMs`), within the route's limit; none of its own when no adapter asks.
 */
export function rateTimeoutMs(
  adapters: readonly ShippingAdapter[] = SHIPPING_ADAPTERS,
): number | undefined {
  const asked = adapters.flatMap((adapter) =>
    adapter.rateTimeoutMs === undefined ? [] : [adapter.rateTimeoutMs],
  );
  return asked.length === 0 ? undefined : Math.min(Math.max(...asked), RATE_TIMEOUT_CAP_MS);
}
