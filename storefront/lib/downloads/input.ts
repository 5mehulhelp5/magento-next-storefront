import { z } from "zod";

// What the purchased-download route's URL carries (D-177): the link's key, Magento's `link_hash`,
// `strtr(base64_encode(…), '+/=', '-_,')`, so letters, digits, `-`, `_` and `,`, at most 255 long
// (its column). Strict: nothing else in the path is taken.

export const PURCHASED_KEY = /^[A-Za-z0-9_,-]{1,255}$/;

export const PurchasedFileInput = z.strictObject({
  key: z.string().regex(PURCHASED_KEY),
});

/** The refusals the downloads page names in its notice (`?download=`). */
export const DownloadNoticeInput = z.enum([
  "missing",
  "pending",
  "expired",
  "unavailable",
  "failed",
]);

/** The storefront path that downloads a purchased link. */
export function purchasedFilePath(key: string): string {
  return `/account/downloads/file/${key}`;
}
