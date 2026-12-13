import "server-only";

import { readAccountSession } from "@/lib/customer/read";
import type { AccountRead } from "@/lib/customer/read";
import type { StoreContext } from "@/lib/store/request";

import { fetchPurchasedDownloads } from "./operations";
import type { PurchasedDownload } from "./types";

/**
 * The downloads page's read, at request time inside its hole and never cached (spec 00 rule 1):
 * `signedOut` without a session or when Magento refuses its token, as the account pages' reads.
 */
export function readPurchasedDownloads(
  store: StoreContext,
): Promise<AccountRead<PurchasedDownload[]>> {
  return readAccountSession((token) => fetchPurchasedDownloads(store, token));
}
