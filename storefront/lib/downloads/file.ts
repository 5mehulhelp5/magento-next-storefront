// The headers a sample file is sent with (D-145). It is served from the shop's own origin, so it is
// always an attachment, never shown in the page's origin (a sample could be HTML or SVG), and never
// sniffed; the file name is Magento's, re-encoded.

const FILENAME = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i;

/** Magento's file name from its Content-Disposition, or null. */
export function fileNameOf(disposition: string | null): string | null {
  const match = disposition ? FILENAME.exec(disposition) : null;
  if (!match?.[1]) return null;
  let name = match[1];
  try {
    name = decodeURIComponent(name);
  } catch {
    // Not percent-encoded: the name as it is.
  }
  // No path, no control characters, no quotes; at most 200 characters.
  const clean = name
    .split(/[/\\]/)
    .pop()!
    // oxlint-disable-next-line no-control-regex -- control characters are what this removes
    .replace(/[\u0000-\u001f\u007f"]/g, "")
    .trim()
    .slice(0, 200);
  return clean || null;
}

/** `attachment`, with Magento's file name in ASCII and in UTF-8 (RFC 6266). */
export function attachmentDisposition(disposition: string | null): string {
  const name = fileNameOf(disposition);
  if (!name) return "attachment";
  const ascii = name.replace(/[^\x20-\x7e]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** The response headers of a sample file. */
export function sampleHeaders(file: {
  readonly contentType: string;
  readonly contentLength: string | null;
  readonly contentDisposition: string | null;
}): Headers {
  const headers = new Headers({
    "Content-Type": file.contentType,
    "Content-Disposition": attachmentDisposition(file.contentDisposition),
    "X-Content-Type-Options": "nosniff",
    // Public files, the same for every visitor; a replaced file shows within the hour.
    "Cache-Control": "public, max-age=3600",
  });
  if (file.contentLength && /^\d+$/.test(file.contentLength)) {
    headers.set("Content-Length", file.contentLength);
  }
  return headers;
}

/**
 * The response headers of a purchased file (D-177): an attachment as a sample's, but one customer's,
 * so never kept by a browser's or a shared cache.
 */
export function purchasedHeaders(file: {
  readonly contentType: string;
  readonly contentLength: string | null;
  readonly contentDisposition: string | null;
}): Headers {
  const headers = sampleHeaders(file);
  headers.set("Cache-Control", "private, no-store");
  return headers;
}
