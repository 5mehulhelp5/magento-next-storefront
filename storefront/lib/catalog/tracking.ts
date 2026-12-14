// Query parameters that only track a visit (campaign tags, click IDs). They select nothing: the
// proxy serves a category's static view when a URL holds nothing else, and they are never filters.
// Imports nothing, so the proxy's request module and the browser's listing code can both use it.

const TRACKING_PARAMS = new Set([
  // Google: Ads, Analytics and the organic and Merchant Center result links (`srsltid`).
  "gclid",
  "gad_source",
  "gbraid",
  "wbraid",
  "dclid",
  "srsltid",
  "_ga",
  "_gl",
  // Other ad networks and social sites.
  "fbclid",
  "msclkid",
  "ttclid",
  "twclid",
  "yclid",
  "igshid",
  // Mailchimp, and a referrer tag.
  "mc_cid",
  "mc_eid",
  "ref",
]);

/** Whether a query parameter only tracks the visit. */
export function isTrackingParam(name: string): boolean {
  return name.startsWith("utm_") || TRACKING_PARAMS.has(name);
}
