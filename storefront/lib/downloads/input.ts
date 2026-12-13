import { z } from "zod";

import { PURCHASED_FILE_PREFIX, PURCHASED_KEY } from "./request";

// What the purchased-download route's URL carries (D-177): the link's key (`PURCHASED_KEY`).
// Strict: nothing else in the path is taken.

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
  "elsewhere",
]);

/** The storefront path that downloads a purchased link. */
export function purchasedFilePath(key: string): string {
  return `${PURCHASED_FILE_PREFIX}${key}`;
}
