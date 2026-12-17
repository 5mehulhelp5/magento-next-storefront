// The shipping adapter interface (spec 06, section 4.1). Rates always come from Magento; an adapter
// adds carrier-specific behaviour on top of what Magento returns for its carrier codes.

import type { ComponentType } from "react";

import type { TypedDocumentString } from "@/lib/graphql/graphql";

/**
 * `manifest.ts`: plain data with no imports, read at build time by the Content Security Policy and
 * by `check:rules` (rule 28), which compares `webhookPrefixes` with the proxy matcher, the platform
 * rewrites and the firewall bypass list (spec 06, section 6).
 */
export type ShippingAdapterManifest = {
  readonly id: string;
  /** The Magento carrier codes the adapter handles. */
  readonly carrierCodes: readonly string[];
  /** Image hosts it adds to `/checkout`'s `img-src` (carrier logos). */
  readonly imageHosts: readonly string[];
  /** Path prefixes of the carrier's webhooks, each `/segment/…/`, forwarded to Magento. */
  readonly webhookPrefixes: readonly string[];
};

/** One of Magento's available shipping methods, as the delivery step shows it. */
export type ShippingMethod = {
  readonly carrierCode: string;
  readonly methodCode: string;
  readonly carrierTitle: string;
  readonly methodTitle: string;
  /** Magento's amount in the cart's currency; the storefront computes none. */
  readonly amount: { readonly value: number; readonly currency: string };
  /** The fields an adapter's fragment adds, by field name. */
  readonly extra?: Readonly<Record<string, string | number | boolean | null>>;
};

/** One shipment track, as Magento's order and tracking queries return it. */
export type ShipmentTrack = { readonly carrierCode: string; readonly number: string };

export type TrackingLink = { readonly url: string; readonly status?: string };

export type ShippingAdapter = {
  readonly manifest: ShippingAdapterManifest;
  /** A fragment on `AvailableShippingMethod` for the fields its companion module adds. */
  readonly methodFields?: TypedDocumentString<unknown, never>;
  /** A server component for one method; without it, Magento's carrier and method titles. */
  readonly MethodLabel?: ComponentType<{ readonly method: ShippingMethod }>;
  /** A longer timeout for `setShippingAddressesOnCart`, at most the route's 60 s (spec 09). */
  readonly rateTimeoutMs?: number;
  /** A track's tracking URL and delivery status; without it the order page shows the number. */
  readonly trackingLink?: (track: ShipmentTrack) => TrackingLink | null;
};
