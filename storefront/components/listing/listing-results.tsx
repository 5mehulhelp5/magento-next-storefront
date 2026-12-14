import { ActiveFilters } from "@/components/listing/active-filters";
import { ActiveFiltersSpace } from "@/components/listing/active-filters-space";
import { emptyMessage, ListingEmpty } from "@/components/listing/listing-empty";
import { ListingLink, ListingPending } from "@/components/listing/listing-link";
import { ListingPagination } from "@/components/listing/listing-pagination";
import { ListingStatePublisher } from "@/components/listing/listing-store";
import { ProductGrid } from "@/components/listing/product-grid";
import { Hole } from "@/components/shell/hole";
import { buttonVariants } from "@/components/ui/button-variants";
import { buildListingUrl, clearFilters, lastListingPage } from "@/lib/catalog/listing-url";
import type { Facet, ListingParams, ProductListing } from "@/lib/catalog/types";
import { translator } from "@/lib/i18n/messages";
import type { MessageKey, MessageValues } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { getStoreConfig } from "@/lib/store/server";

type KeptQuery = Readonly<Record<string, string>>;

/**
 * What a listing's URL selects, for a category's view or a search inside its frame (D-068): the
 * chips of the active filters, the grid or the empty state, and the page links, with the state it
 * publishes to the frame's listing store. `facets` are the panel's (published), `unrefinedFacets`
 * the unrefined listing's, where a chip's label is also looked up. `query` is kept on every link.
 */
export function ListingResults({
  store,
  locale,
  view,
  className,
  path,
  query,
  params,
  listing,
  facets,
  unrefinedFacets,
  noMatchHelp,
  preload,
}: {
  store: StoreContext;
  locale: string;
  /** `data-view` on the section. */
  view: string;
  className: string;
  path: string;
  query?: KeptQuery;
  params: ListingParams;
  listing: ProductListing;
  facets: readonly Facet[];
  unrefinedFacets: readonly Facet[];
  /** The hint under the empty state when the filters exclude every product. */
  noMatchHelp: { readonly key: MessageKey; readonly values?: MessageValues };
  /** Whether the first card's image is the page's preloaded image. */
  preload: boolean;
}) {
  const t = translator(locale);
  const filtered = Object.keys(params.filters).length > 0;
  // Only when Magento counts no product at all do the filters exclude everything; an empty page
  // with a count is a page past the last (D-082), which the page links lead back from.
  const noMatch = filtered && listing.totalCount === 0;
  return (
    <section data-view={view} className={className}>
      <ListingStatePublisher state={{ params, facets, totalCount: listing.totalCount }} />
      <ListingPending>
        {filtered && (
          // Its row stays free while the chips are read (#577): React may reveal them after the grid.
          <Hole fallback={<ActiveFiltersSpace />}>
            <ListingChips
              store={store}
              path={path}
              query={query}
              params={params}
              facets={[...facets, ...unrefinedFacets]}
            />
          </Hole>
        )}
        {listing.products.length === 0 ? (
          <ListingEmpty
            title={t(emptyMessage(params, listing.totalCount))}
            body={noMatch ? t(noMatchHelp.key, noMatchHelp.values) : undefined}
          >
            {noMatch && (
              <ListingLink
                href={buildListingUrl(path, clearFilters(params), query)}
                data-slot="listing-empty-clear"
                className={buttonVariants({ variant: "outline" })}
              >
                {t("listing.clearAllFilters")}
              </ListingLink>
            )}
          </ListingEmpty>
        ) : (
          <ProductGrid store={store} products={listing.products} t={t} preload={preload} />
        )}
        <ListingPagination
          path={path}
          params={params}
          lastPage={lastListingPage(listing.totalCount, listing.pageSize)}
          t={t}
          query={query}
          range={{ total: listing.totalCount, pageSize: listing.pageSize, locale }}
        />
      </ListingPending>
    </section>
  );
}

/** Price chips are formatted with the store config: its failure degrades the chips alone. */
async function ListingChips({
  store,
  path,
  query,
  params,
  facets,
}: {
  store: StoreContext;
  path: string;
  query?: KeptQuery;
  params: ListingParams;
  facets: readonly Facet[];
}) {
  const config = await getStoreConfig(store);
  return (
    <ActiveFilters
      path={path}
      params={params}
      facets={facets}
      money={config}
      t={translator(config.locale)}
      query={query}
    />
  );
}
