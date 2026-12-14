import "server-only";

import { cache } from "react";

import { panelFacets, readFacetCounts } from "@/lib/catalog/listing";
import { hasActiveListingParams, parseListingParams } from "@/lib/catalog/listing-url";
import type { SearchInput } from "@/lib/catalog/listing-url";
import type { Facet, ListingParams, ProductListing, SortOption } from "@/lib/catalog/types";
import { fetchSearchResults } from "@/lib/search/operations";
import { QUERY_PARAM } from "@/lib/search/request";
import { storeFromCode } from "@/lib/store/request";
import type { StoreContext } from "@/lib/store/request";

// A search's refine view (spec 03, sections 3.2 and 5; #187): the listing parameters of a category's
// refine view, parsed against the search itself.

/**
 * Sorts a search does not offer. Magento lists `position` among a search's `sort_fields` (it names
 * it the default), but a search without a sort is ordered by relevance, and a category position
 * means nothing across a search's categories.
 */
const SEARCH_EXCLUDED_SORTS: ReadonlySet<string> = new Set(["position"]);

/**
 * Parameter names the listing URL itself uses: an attribute with one of these codes is not offered
 * as a filter, or `?q=` would be read as one.
 */
const RESERVED_PARAMS: ReadonlySet<string> = new Set([QUERY_PARAM, "p", "sort", "dir"]);

/** What the search page renders for one query and its parameters. */
export type SearchRefinement = {
  readonly query: string;
  /** The parameters that apply to this search. */
  readonly params: ListingParams;
  /** The page they select: the unrefined search when none applies. */
  readonly listing: ProductListing;
  /** The unrefined search's page 1: a query without results has no refine view. */
  readonly unrefined: ProductListing;
  /** What the filter panel lists (`panelFacets`). */
  readonly facets: readonly Facet[];
  /** What the sort control offers; the default (no sort) is relevance. */
  readonly sorts: readonly SortOption[];
};

/** The sorts a search offers: Magento's, without `position`. */
export function searchSorts(listing: ProductListing): SortOption[] {
  return listing.sorts.filter((sort) => !SEARCH_EXCLUDED_SORTS.has(sort.value));
}

const unrefined = cache(
  async (code: string, query: string): Promise<ProductListing> =>
    (await fetchSearchResults(storeFromCode(code), query)).listing,
);

/**
 * Page 1 of a search without parameters (one GET, which Varnish caches): once per request, so the
 * query's layout and its page share it.
 */
export function unrefinedSearch(store: StoreContext, query: string): Promise<ProductListing> {
  return unrefined(store.code, query);
}

/**
 * A search with the URL's filters, sort and page. The valid filter codes are the aggregations of the
 * unrefined search (its page 1, the same GET as the plain search page, which Varnish caches), and its
 * sorts are the sorts; then, only when a parameter applies, one more GET asks for the refined page.
 * The query itself (`q`) is the caller's, already normalised and searchable.
 */
export async function searchRefinement(
  store: StoreContext,
  query: string,
  search: SearchInput,
): Promise<SearchRefinement> {
  const base = await unrefinedSearch(store, query);
  const sorts = searchSorts(base);
  const params = parseListingParams(
    search,
    base.facets.map((facet) => facet.code).filter((code) => !RESERVED_PARAMS.has(code)),
    { sorts: sorts.map((sort) => sort.value), defaultSort: null },
  );
  // The page and, for each facet with an active filter beside another, the read without its own
  // filter (D-183), at once. Not cached, as no search read is (D-018).
  const refined = base.products.length > 0 && hasActiveListingParams(params);
  const [listing, counts] = refined
    ? await Promise.all([
        fetchSearchResults(store, query, params).then((results) => results.listing),
        readFacetCounts(
          params,
          async (others) => (await fetchSearchResults(store, query, others)).listing.facets,
        ),
      ])
    : [base, {}];
  return {
    query,
    params,
    listing,
    unrefined: base,
    facets: panelFacets(base.facets, listing.facets, params, counts, listing.totalCount),
    sorts,
  };
}
