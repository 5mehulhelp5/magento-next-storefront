// Query parameters that only track a visit (campaign tags, click IDs). They select nothing: the
// proxy serves a category's static view when a URL holds nothing else, and they are never filters.
// Imports nothing, so the proxy's request module and the browser's listing code can both use it.

const TRACKING_PARAMS = new Set([
  "gclid",
  "fbclid",
  "msclkid",
  "gad_source",
  "ref",
  "_ga",
  "mc_cid",
  "mc_eid",
]);

/** Whether a query parameter only tracks the visit. */
export function isTrackingParam(name: string): boolean {
  return name.startsWith("utm_") || TRACKING_PARAMS.has(name);
}
