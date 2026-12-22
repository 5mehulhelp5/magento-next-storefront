"use client";

import { useSearchParams } from "next/navigation";

import { ActiveFiltersSpace } from "@/components/listing/active-filters-space";
import { hasFilterParams } from "@/lib/catalog/listing-url";

/**
 * The active filters' row kept free in the refine view's placeholder when the URL asks for a filter,
 * and nothing otherwise (#577, D-188). The refine view's prefetched segments are rendered once per
 * category, for every query string (D-219), so they cannot tell; this reads the URL where it is
 * rendered: in the browser on a navigation, and on the server at request time on a full load (the
 * route reads request data, so its `Suspense` is not left to the browser). `kept`: the listing's own parameters, which are no filters (the search's
 * `q`, #592).
 */
export function FiltersSpace({ kept }: { kept?: readonly string[] }) {
  return hasFilterParams(useSearchParams(), kept) ? <ActiveFiltersSpace /> : null;
}

/**
 * Renders nothing, and keeps the page's HTML out of a shell built before the URL is known: it reads
 * the URL with no `Suspense` around it, so the server renders the HTML for each request, with the
 * query string at hand. In the browser it holds nothing back. See the category's refine page (#660).
 */
export function RequestUrl() {
  useSearchParams();
  return null;
}
