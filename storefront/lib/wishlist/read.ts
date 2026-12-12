import "server-only";

import { readAccountSession } from "@/lib/customer/read";
import type { AccountRead } from "@/lib/customer/read";
import type { StoreContext } from "@/lib/store/request";

import { fetchWishlist } from "./operations";
import type { Wishlist } from "./types";

/**
 * The wishlist page's read, at request time inside its hole and never cached (spec 00 rule 1):
 * `signedOut` without a session or when Magento refuses its token, as the account pages' reads.
 */
export function readWishlist(store: StoreContext): Promise<AccountRead<Wishlist>> {
  return readAccountSession((token) => fetchWishlist({ store }, token));
}
