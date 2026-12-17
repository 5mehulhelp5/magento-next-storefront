import { PAYMENT_MANIFESTS } from "./payment/registry";
import type { CheckoutCspDirective, PaymentAdapterManifest } from "./payment/types";
import { SHIPPING_MANIFESTS } from "./shipping/registry";
import type { ShippingAdapterManifest } from "./shipping/types";

// What the registered payment and shipping adapters declare together: the hosts `/checkout`'s
// Content Security Policy adds (spec 06, section 5.3) and the callback prefixes forwarded to
// Magento (section 6; `check:rules` rule 28 holds the proxy matcher, the platform rewrites and the
// firewall bypass list to the same set).

type Manifests = {
  readonly payment: readonly PaymentAdapterManifest[];
  readonly shipping: readonly ShippingAdapterManifest[];
};

const REGISTERED: Manifests = { payment: PAYMENT_MANIFESTS, shipping: SHIPPING_MANIFESTS };

function sortedUnion(lists: readonly (readonly string[])[]): readonly string[] {
  return [...new Set(lists.flat())].sort();
}

export function checkoutCspHosts(
  directive: CheckoutCspDirective,
  manifests: Manifests = REGISTERED,
): readonly string[] {
  return sortedUnion([
    ...manifests.payment.map((m) => m.cspHosts[directive] ?? []),
    ...(directive === "img-src" ? manifests.shipping.map((m) => m.imageHosts) : []),
  ]);
}

export function callbackPrefixes(manifests: Manifests = REGISTERED): readonly string[] {
  return sortedUnion([
    ...manifests.payment.map((m) => m.callbackPrefixes),
    ...manifests.shipping.map((m) => m.webhookPrefixes),
  ]);
}
