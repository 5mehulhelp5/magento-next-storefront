// The same-origin check of the route handlers the browser posts to (spec 00 rule 13): the editor's
// upload (D-089) and the purchased file (D-177). Pure, so both can share it.

/**
 * Whether a non-GET request came from a page of this host: its `Origin` must be an http(s) origin
 * whose host is the request's own. Browsers send `Origin` on every cross-origin request and on
 * same-origin POSTs; a request without one is refused, so a form on another site cannot upload.
 */
export function isSameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin || !host || origin === "null") return false;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  return (
    (url.protocol === "https:" || url.protocol === "http:") &&
    url.origin === origin &&
    url.host === host.toLowerCase()
  );
}
