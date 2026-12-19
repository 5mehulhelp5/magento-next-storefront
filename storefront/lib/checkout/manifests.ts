import { manifest as offline } from "./payment/offline/manifest";
import type { PaymentAdapterManifest } from "./payment/types";
import { manifest as builtin } from "./shipping/builtin/manifest";
import type { ShippingAdapterManifest } from "./shipping/types";

// The registered adapters' manifests alone, for readers at build time (the Content Security
// Policy): importing them loads no adapter code, no Magento client and no client form. The
// registries list the same adapters; tests/unit/checkout-adapters.test.ts holds the two equal.

export const PAYMENT_MANIFESTS: readonly PaymentAdapterManifest[] = [offline];

export const SHIPPING_MANIFESTS: readonly ShippingAdapterManifest[] = [builtin];
