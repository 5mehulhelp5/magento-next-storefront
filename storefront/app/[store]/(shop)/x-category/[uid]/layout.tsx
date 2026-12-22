import type { Metadata } from "next";
import type { ReactNode } from "react";

import { CategoryBlock } from "@/components/category/category-block";
import { CategoryHeader } from "@/components/category/category-header";
import { FilterDrawer } from "@/components/listing/filter-drawer";
import { FilterPanel } from "@/components/listing/filter-panel";
// Not rendered here: imported so that this layout's browser modules are the same set as the views'
// (the grid's placeholder holds it), and Turbopack builds the listing's controls into one chunk.
// Without it the category routes got their own copy of them, apart from search's: measured, a cold
// load of a category page, or of a page that fully prefetches one, downloaded about 6.3 KB more
// script (#553, D-193). `check:bundles` names the split; the pages' byte budgets catch its cost.
import "@/components/listing/filters-space";
import { ListingCountAnnouncer, ListingStoreProvider } from "@/components/listing/listing-store";
import { SortControl } from "@/components/listing/sort-control";
import { JsonLd } from "@/components/seo/json-ld";
import { Hole } from "@/components/shell/hole";
import { orNotFound } from "@/components/shell/static-params";
import { CATEGORY_DEFAULT_SORT, defaultListingState } from "@/lib/catalog/listing";
import { categoryUid } from "@/lib/catalog/request";
import { getCategoryListing } from "@/lib/catalog/server";
import { getCategoryBlock } from "@/lib/cms/server";
import { env } from "@/lib/config/env";
import { translator } from "@/lib/i18n/messages";
import { pageMetadata } from "@/lib/seo/metadata";
import { metadataOrNone, siteSeo } from "@/lib/seo/site";
import { breadcrumbJsonLd } from "@/lib/seo/structured-data";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";
import { getStoreConfig } from "@/lib/store/server";

// The frame (trail, header, CMS block, toolbar) is written in place in the static shell, with no
// Suspense boundary around it: React writes a completed boundary over 500 bytes out of place, and
// shows it only after its batched reveal, never without JavaScript (#553, D-193). Reading `params`
// outside a boundary makes this a blocking route: a category not built in advance waits for its
// render on its first request instead of showing a fallback; the warm-up lists the menu's categories
// (every one after #553's follow-up). The refine view's HTML renders per request, and the segments its
// links prefetch per category: `params` awaited here must never be unknown in a prefetched segment
// (#660, D-219).
export const instant = false;

// The layout the default and refine views share (spec 02, section 4): the category header, the
// filter panel and the toolbar, from the cached default listing, so a filter change never remounts
// them. What the page rendered reaches them through the listing store.

/**
 * The title, description and social tags both views share (spec 03, section 6). The canonical URL
 * and `noindex` are each view's own: the default view is canonical to the category's path, and the
 * refine view decides from its parameters (spec 03, section 3.3).
 */
export async function generateMetadata({
  params,
}: LayoutProps<"/[store]/x-category/[uid]">): Promise<Metadata> {
  const uid = categoryUid((await params).uid);
  const store = await storeFromRootParams();
  return metadataOrNone(async () => {
    const [category, site] = await Promise.all([
      orNotFound(uid, () => getCategoryListing(store, uid)),
      siteSeo(store),
    ]);
    const { alternates: _canonical, ...shared } = pageMetadata(site, {
      title: category.metaTitle ?? category.name,
      description: category.summary,
      path: category.path,
    });
    return shared;
  });
}

async function CategoryFilters({ store, path }: { store: StoreContext; path: string }) {
  return <FilterPanel money={await getStoreConfig(store)} path={path} />;
}

async function CategoryDrawerPanel({ store, path }: { store: StoreContext; path: string }) {
  return (
    <FilterPanel
      money={await getStoreConfig(store)}
      path={path}
      variant="drawer"
      className="border-t-0"
    />
  );
}

async function CategoryFrame({
  params,
  count,
  children,
}: {
  params: LayoutProps<"/[store]/x-category/[uid]">["params"];
  count: ReactNode;
  children: ReactNode;
}) {
  const uid = categoryUid((await params).uid);
  const store = await storeFromRootParams();
  const [category, locale] = await Promise.all([
    orNotFound(uid, () => getCategoryListing(store, uid)),
    storeLocale(store),
  ]);
  const t = translator(locale);
  // With the category, so it arrives with the header; a failed read is no block (D-123).
  const block = category.cmsBlock ? await getCategoryBlock(store, category.cmsBlock) : null;
  return (
    <ListingStoreProvider initial={defaultListingState(category.listing)}>
      <JsonLd
        data={[
          breadcrumbJsonLd(env.storefrontOrigin, category.breadcrumbs, {
            name: category.name,
            path: category.path,
          }),
        ]}
      />
      <CategoryHeader category={category} t={t} />
      <CategoryBlock store={store} block={block} />
      {/* The toolbar (the boards' one row between hairlines): the drawer's button below lg, the
          count each view renders into the layout's `count` slot (#241), the sort control. */}
      <div
        data-slot="listing-toolbar"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 border-y py-2"
      >
        <FilterDrawer path={category.path} className="lg:hidden">
          <Hole
            fallback={
              <FilterPanel
                money={null}
                path={category.path}
                variant="drawer"
                className="border-t-0"
              />
            }
          >
            <CategoryDrawerPanel store={store} path={category.path} />
          </Hole>
        </FilterDrawer>
        {count}
        <ListingCountAnnouncer />
        {/* Below md the sort control is a line of its own, as the phone boards draw it: a line
            that depends on the words' widths would wrap differently once the web font replaces
            its fallback, and move the grid after first paint (#267). */}
        <SortControl
          sorts={category.listing.sorts}
          defaultSort={CATEGORY_DEFAULT_SORT}
          path={category.path}
          className="flex basis-full justify-end md:ml-auto md:basis-auto"
        />
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <aside aria-label={t("listing.filters")} className="hidden lg:block">
          {/* Price ranges are formatted with the store config: its failure degrades the panel. */}
          <Hole fallback={<FilterPanel money={null} path={category.path} />}>
            <CategoryFilters store={store} path={category.path} />
          </Hole>
        </aside>
        <div className="flex min-w-0 flex-col">
          {/* The cards' names are h3: without it they skip a level, or fall under the last facet. */}
          <h2 className="sr-only">{t("listing.products")}</h2>
          {children}
        </div>
      </div>
    </ListingStoreProvider>
  );
}

/**
 * The page's column as the Category boards draw it: 1440 px at most, a 32 px gutter (16 px on
 * phones), 20 px above and 64 px below, its parts 20 px apart.
 */
export default function CategoryLayout({
  params,
  count,
  children,
}: LayoutProps<"/[store]/x-category/[uid]">) {
  return (
    <main
      data-template="category"
      className="mx-auto flex w-full max-w-360 flex-col gap-5 px-4 pt-5 pb-16 md:px-8"
    >
      <CategoryFrame params={params} count={count}>
        {children}
      </CategoryFrame>
    </main>
  );
}
