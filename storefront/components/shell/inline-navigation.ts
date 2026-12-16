import { unstable_rethrow } from "next/navigation";

import { getInlineNavigation } from "@/lib/catalog/server";
import type { NavCategory } from "@/lib/catalog/types";
import type { StoreContext } from "@/lib/store/request";

/**
 * The menu read in place, for a region drawn with no boundary of its own so the shell paints it as
 * it settles: the footer's category column (#571), the 404 page's and search's category chips
 * (#585). Never rejects: any failure, a transient one (`getInlineNavigation`'s null) or another
 * error, is null, and the region falls back to its hole over `getNavigation`, whose error box shows
 * the failure in that region only (rule 21).
 */
export async function readInlineNavigation(store: StoreContext): Promise<NavCategory[] | null> {
  try {
    return await getInlineNavigation(store);
  } catch (error) {
    // Next.js's own signals (a read that must leave the static shell) are not failures.
    unstable_rethrow(error);
    return null;
  }
}
