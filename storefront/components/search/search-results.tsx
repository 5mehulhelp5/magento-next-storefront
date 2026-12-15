import type { ReactNode } from "react";

import { FilterDrawer } from "@/components/listing/filter-drawer";
import { FilterPanel, FilterPanelPlaceholder } from "@/components/listing/filter-panel";
import { ListingToolbarPlaceholder } from "@/components/listing/listing-toolbar-placeholder";
import { ListingEmpty } from "@/components/listing/listing-empty";
import { ListingResults } from "@/components/listing/listing-results";
import {
  ListingCount,
  ListingCountAnnouncer,
  ListingStoreProvider,
} from "@/components/listing/listing-store";
import { ListingGridPlaceholder } from "@/components/listing/product-grid";
import { SortControl } from "@/components/listing/sort-control";
import { Hole } from "@/components/shell/hole";
import { readInlineNavigation } from "@/components/shell/inline-navigation";
import { TopCategoryLinks } from "@/components/shell/not-found-view";
import { Placeholder } from "@/components/ui/placeholder";
import { defaultListingState, LISTING_PAGE_SIZE } from "@/lib/catalog/listing";
import type { SearchInput } from "@/lib/catalog/listing-url";
import { getNavigation } from "@/lib/catalog/server";
import type { NavCategory } from "@/lib/catalog/types";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import { searchRefinement, searchSorts, unrefinedSearch } from "@/lib/search/refine";
import { MIN_QUERY_LENGTH, QUERY_PARAM, SEARCH_PATH } from "@/lib/search/request";
import type { StoreContext } from "@/lib/store/request";
import { storeLocale } from "@/lib/store/root";
import { getStoreConfig } from "@/lib/store/server";

// The search page's results (spec 03, section 5; #187, D-078), split like a category (D-068): the
// query's layout renders the frame (heading, filter panel, drawer, sort, count) from the unrefined
// search and keeps it, with the listing store, across the query's filter, sort and page links; the
// page renders what its URL selects (chips, grid, pagination) and publishes its state to the store.
// Every link keeps `q`. A query under the minimum length is not sent; it and a search without
// results suggest the menu's top categories instead.

type KeptQuery = Readonly<Record<string, string>>;

const kept = (query: string): KeptQuery => ({ [QUERY_PARAM]: query });

/** The visible words that name the category links' landmark (one empty state per page). */
const BROWSE_LABEL = "search-browse";

async function CategorySuggestions({ store, t }: { store: StoreContext; t: Translate }) {
  return <BrowseCategories categories={await getNavigation(store)} t={t} />;
}

/**
 * The menu's top categories under "Or browse a category", as the no-results board draws them;
 * `categories` null while the menu is read (placeholder chips). The footer waits for them too
 * (`data-footer-waits`, D-189): the names wrap to another row on a phone, which would move it.
 */
export function BrowseCategories({
  categories,
  t,
}: {
  categories: readonly NavCategory[] | null;
  t: Translate;
}) {
  if (categories?.length === 0) return null;
  return (
    <>
      <p id={BROWSE_LABEL} className="font-medium" data-footer-waits={categories ? undefined : ""}>
        {t("search.browse")}
      </p>
      <TopCategoryLinks categories={categories} label={{ labelledBy: BROWSE_LABEL }} />
    </>
  );
}

async function EmptyState({
  store,
  t,
  message,
  body,
}: {
  store: StoreContext;
  t: Translate;
  message: string;
  body?: string;
}) {
  const known = await readInlineNavigation(store);
  return (
    <section data-slot="search-empty">
      <ListingEmpty title={message} body={body} slot="search-empty-title">
        {/* In place, so the shell paints the chips the page settles on: names that wrap to a second
            row on a phone move nothing (#585). After a failed read, the hole, as before. */}
        {known ? (
          <BrowseCategories categories={known} t={t} />
        ) : (
          <Hole fallback={<BrowseCategories categories={null} t={t} />}>
            <CategorySuggestions store={store} t={t} />
          </Hole>
        )}
      </ListingEmpty>
    </section>
  );
}

/** The search page without a searchable query: the prompt and the menu's top categories. */
export function SearchPrompt({ store, t }: { store: StoreContext; t: Translate }) {
  return <EmptyState store={store} t={t} message={t("search.prompt", { min: MIN_QUERY_LENGTH })} />;
}

/** Price ranges are formatted with the store config: its failure degrades the panel alone. */
async function SearchFilters({ store, query }: { store: StoreContext; query: string }) {
  return (
    <FilterPanel
      money={await getStoreConfig(store)}
      path={SEARCH_PATH}
      query={kept(query)}
      headingLevel={3}
    />
  );
}

async function SearchDrawerPanel({ store, query }: { store: StoreContext; query: string }) {
  return (
    <FilterPanel
      money={await getStoreConfig(store)}
      path={SEARCH_PATH}
      query={kept(query)}
      variant="drawer"
      className="border-t-0"
    />
  );
}

/**
 * The frame of a normalised, searchable query, rendered by the query's layout from its unrefined
 * search: the listing store, the heading, the filter panel and the toolbar, around `children`, the
 * page. Like a category's layout, the server HTML shows the unrefined state, and the page publishes
 * its own after hydration. A query without results is the empty state, without `children`.
 */
export async function SearchFrame({
  store,
  query,
  children,
}: {
  store: StoreContext;
  query: string;
  children: ReactNode;
}) {
  const [unrefined, locale] = await Promise.all([
    unrefinedSearch(store, query),
    storeLocale(store),
  ]);
  const t = translator(locale);
  if (unrefined.products.length === 0) {
    return (
      <EmptyState
        store={store}
        t={t}
        message={t("search.noResults", { query })}
        body={t("search.noResultsHelp")}
      />
    );
  }
  return (
    <ListingStoreProvider initial={defaultListingState(unrefined)}>
      <section data-slot="search-results" className="flex flex-col gap-5">
        <h2 className="text-lg font-medium wrap-label">{t("search.resultsFor", { query })}</h2>
        <div
          data-slot="listing-toolbar"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 border-y py-2"
        >
          <FilterDrawer path={SEARCH_PATH} query={kept(query)} className="lg:hidden">
            <Hole
              fallback={
                <FilterPanel
                  money={null}
                  path={SEARCH_PATH}
                  query={kept(query)}
                  variant="drawer"
                  className="border-t-0"
                />
              }
            >
              <SearchDrawerPanel store={store} query={query} />
            </Hole>
          </FilterDrawer>
          <ListingCount />
          <ListingCountAnnouncer />
          <SortControl
            sorts={searchSorts(unrefined)}
            defaultSort={null}
            relevance
            path={SEARCH_PATH}
            query={kept(query)}
            className="ml-auto"
          />
        </div>
        <div className="grid gap-8 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
          <aside aria-labelledby="listing-filters" className="hidden lg:block">
            <h2 id="listing-filters" className="sr-only">
              {t("listing.filters")}
            </h2>
            <Hole
              fallback={
                <FilterPanel money={null} path={SEARCH_PATH} query={kept(query)} headingLevel={3} />
              }
            >
              <SearchFilters store={store} query={query} />
            </Hole>
          </aside>
          <div className="flex min-w-0 flex-col gap-6">{children}</div>
        </div>
      </section>
    </ListingStoreProvider>
  );
}

/**
 * What the URL selects for a searchable query, inside its `SearchFrame`: the chips of the active
 * filters, the grid and the page links, rendered from the URL so they are right in the server HTML,
 * and the state the frame's panel, sort and count follow.
 */
export async function SearchListing({
  store,
  query,
  search,
}: {
  store: StoreContext;
  query: string;
  search: SearchInput;
}) {
  const [{ params, listing, unrefined, facets }, locale] = await Promise.all([
    searchRefinement(store, query, search),
    storeLocale(store),
  ]);
  if (unrefined.products.length === 0) return null;
  return (
    <ListingResults
      store={store}
      locale={locale}
      view="search"
      className="flex flex-col gap-8"
      path={SEARCH_PATH}
      query={kept(query)}
      params={params}
      listing={listing}
      facets={facets}
      unrefinedFacets={unrefined.facets}
      noMatchHelp={{ key: "listing.noResultsHelpSearch" }}
      preload
    />
  );
}

/**
 * A search's frame while the search runs (D-123): the results heading, the toolbar, a filter panel
 * of unknown facets and a page of cards, each in its own place. The footer waits for the results
 * (`data-footer-waits`, #570): a page of placeholder cards is taller than most answers.
 */
export function SearchFramePlaceholder({ t }: { t: Translate }) {
  return (
    <section aria-busy="true" data-footer-waits="" className="flex flex-col gap-5">
      <div className="text-lg font-medium">
        <Placeholder chars={22} />
      </div>
      <ListingToolbarPlaceholder t={t} sortClassName="ml-auto" />
      <div className="grid gap-8 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <div className="hidden lg:block">
          <FilterPanelPlaceholder />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <ListingGridPlaceholder count={LISTING_PAGE_SIZE} />
        </div>
      </div>
    </section>
  );
}
