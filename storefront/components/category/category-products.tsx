import { categoryBlockLeads } from "@/components/category/category-block";
import { ListingResults } from "@/components/listing/listing-results";
import { DEFAULT_LISTING_PARAMS } from "@/lib/catalog/listing";
import type { CategoryListing, Facet, ListingParams, ProductListing } from "@/lib/catalog/types";
import { getInlineCmsBlock } from "@/lib/cms/server";
import type { StoreContext } from "@/lib/store/request";
import { storeLocale } from "@/lib/store/root";

/**
 * A category's product grid for one view of the shared category layout, with the chips of its
 * active filters and its page links, and the state it publishes to the layout's listing store.
 * The default view renders page 1 of the default listing; the refine view passes the listing its
 * parameters selected, with the panel's facets (`categoryPanelFacets`). The first card's image is the page's preloaded image unless the category's
 * block leads with one (`categoryBlockLeads`); the block is the layout's read, from the same cache.
 */
export async function CategoryProducts({
  store,
  category,
  view,
  listing = category.listing,
  params = DEFAULT_LISTING_PARAMS,
  facets = category.listing.facets,
}: {
  store: StoreContext;
  category: CategoryListing;
  view: "default" | "refine";
  listing?: ProductListing;
  params?: ListingParams;
  facets?: readonly Facet[];
}) {
  const [locale, block] = await Promise.all([
    storeLocale(store),
    category.cmsBlock ? getInlineCmsBlock(store, category.cmsBlock) : null,
  ]);
  return (
    <ListingResults
      store={store}
      locale={locale}
      view={view}
      className="flex flex-col"
      path={category.path}
      params={params}
      listing={listing}
      facets={facets}
      unrefinedFacets={category.listing.facets}
      noMatchHelp={{ key: "listing.noResultsHelp", values: { category: category.name } }}
      preload={!categoryBlockLeads(block)}
    />
  );
}
