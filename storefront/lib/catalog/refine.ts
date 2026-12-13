import "server-only";

import { cache } from "react";

import { CATEGORY_DEFAULT_SORT, panelFacets, readFacetCounts } from "@/lib/catalog/listing";
import {
  buildListingUrl,
  hasActiveListingParams,
  parseListingParams,
} from "@/lib/catalog/listing-url";
import type { SearchInput } from "@/lib/catalog/listing-url";
import { fetchCategoryProducts } from "@/lib/catalog/operations";
import { getCategoryFacets, getCategoryListing } from "@/lib/catalog/server";
import type { CategoryListing, Facet, ListingParams, ProductListing } from "@/lib/catalog/types";
import { storeFromCode } from "@/lib/store/request";
import type { StoreContext } from "@/lib/store/request";

/** A category's subcategory facet (with `includeDirectChildrenOnly`, its direct children). */
const CATEGORY_FACET = "category_uid";

/** What the refine view renders: the category, the parameters that apply, and their listing. */
export type CategoryRefinement = {
  readonly store: StoreContext;
  readonly category: CategoryListing;
  readonly params: ListingParams;
  /** The category's default listing when no parameter applies (`?foo=1`). */
  readonly listing: ProductListing;
};

/**
 * The refine view of a category (spec 03, sections 3.1 and 3.2): its parameters are parsed
 * against the facets and sorts of its cached default listing, then one uncached GET asks Magento
 * for that page. Once per request, so the page and its metadata share the Magento call.
 */
export async function categoryRefinement(
  store: StoreContext,
  uid: string,
  search: SearchInput,
): Promise<CategoryRefinement> {
  const category = await getCategoryListing(store, uid);
  const params = categoryParams(category, search);
  // The parsed state as its canonical query string: equivalent URLs share one Magento call.
  const listing = await refinedListing(store.code, uid, buildListingUrl("", params));
  return { store, category, params, listing: listing ?? category.listing };
}

/**
 * What the refine view's filter panel lists (`panelFacets`, D-183): each facet with an active filter
 * from the cached read without its own filter (none when it is the only one), in parallel.
 */
export async function categoryPanelFacets({
  store,
  category,
  params,
  listing,
}: CategoryRefinement): Promise<readonly Facet[]> {
  const counts = await readFacetCounts(params, (others) =>
    getCategoryFacets(store, category.uid, others),
  );
  return panelFacets(category.listing.facets, listing.facets, params, counts, listing.totalCount);
}

/**
 * Parses against the default listing: its facets are the filters, its sorts the sorts, and a
 * subcategory filter may only name the subcategories it lists (that filter replaces the category in
 * Magento's query, so any other uid would show another category's products under this URL).
 */
function categoryParams(category: CategoryListing, search: SearchInput): ListingParams {
  const { facets, sorts } = category.listing;
  const subcategories = facets.find((facet) => facet.code === CATEGORY_FACET);
  return parseListingParams(
    search,
    facets.map((facet) => facet.code),
    {
      sorts: sorts.map((sort) => sort.value),
      defaultSort: CATEGORY_DEFAULT_SORT,
      allowedValues: {
        [CATEGORY_FACET]: subcategories?.options.map((option) => option.value) ?? [],
      },
    },
  );
}

const refinedListing = cache(
  async (code: string, uid: string, query: string): Promise<ProductListing | null> => {
    const store = storeFromCode(code);
    const category = await getCategoryListing(store, uid);
    const params = categoryParams(category, new URLSearchParams(query.slice(1)));
    return hasActiveListingParams(params) ? fetchCategoryProducts(store, uid, params) : null;
  },
);
