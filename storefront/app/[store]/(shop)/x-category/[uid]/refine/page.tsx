import type { Metadata } from "next";

import { RequestUrl } from "@/components/listing/filters-space";
import { RefineGridPlaceholder } from "@/components/listing/product-grid";
import { LISTING_PAGE_SIZE } from "@/lib/catalog/listing";
import { unstable_rethrow } from "next/navigation";
import { CategoryProducts } from "@/components/category/category-products";
import { Hole } from "@/components/shell/hole";
import {
  orNotFound,
  PLACEHOLDER_PARAM,
  type StoreStaticParams,
  warmUpParams,
} from "@/components/shell/static-params";
import { categoryParam, categoryUid } from "@/lib/catalog/request";
import { buildListingUrl, isRefined } from "@/lib/catalog/listing-url";
import { categoryPanelFacets, categoryRefinement } from "@/lib/catalog/refine";
import { env } from "@/lib/config/env";
import { storeFromRootParams } from "@/lib/store/root";
import { warmUpCategoryUids } from "@/lib/warm-up/lists";

// The refine view (spec 03, sections 3.1–3.3): the URL's filters, sort and page, read at request
// time inside the shared category layout. The proxy sends a category URL here when its query
// string holds anything besides tracking parameters.

type RefineProps = PageProps<"/[store]/x-category/[uid]/refine">;

// The default view's list and bounds (D-198). It makes `uid` a param Next.js knows, so the segments a
// filter link prefetches are rendered for each category, a listed one's in the build and any other's
// on its first prefetch. Without it one shell serves them all, with `uid` unknown and so the layout
// unfinished, and Next.js's router (16.4) takes that layout for every other category's: a hover on
// another category's link then left it out, and the click waited for the server (#660, D-219).
export async function generateStaticParams(parent: StoreStaticParams) {
  const uids = await warmUpParams("category", parent, warmUpCategoryUids, PLACEHOLDER_PARAM);
  return uids.map((uid) => ({ uid: categoryParam(uid) }));
}

async function refinement({ params, searchParams }: Pick<RefineProps, "params" | "searchParams">) {
  const uid = categoryUid((await params).uid);
  const [store, search] = await Promise.all([storeFromRootParams(), searchParams]);
  return orNotFound(uid, () => categoryRefinement(store, uid, search));
}

async function panelFacets({ params, searchParams }: Pick<RefineProps, "params" | "searchParams">) {
  const uid = categoryUid((await params).uid);
  const [store, search] = await Promise.all([storeFromRootParams(), searchParams]);
  return orNotFound(uid, () => categoryPanelFacets(store, uid, search));
}

/**
 * A filter, a sort other than the default, or an empty page is `noindex, follow`; an unfiltered
 * page is canonical to itself, without the parameters that were dropped (spec 03, section 3.3).
 */
export async function generateMetadata(props: RefineProps): Promise<Metadata> {
  let refined: Awaited<ReturnType<typeof refinement>>;
  try {
    refined = await refinement(props);
  } catch (error) {
    // Not found renders the not-found page; a Magento failure degrades the grid's hole, not the
    // page (spec 00, rule 21), and such a page is not indexed.
    unstable_rethrow(error);
    return { robots: { index: false, follow: true } };
  }
  const { category, params, listing } = refined;
  if (isRefined(params) || listing.products.length === 0) {
    return { robots: { index: false, follow: true } };
  }
  const canonical = new URL(buildListingUrl(category.path, params), env.storefrontOrigin);
  return { alternates: { canonical: canonical.href } };
}

async function RefinedListing(props: Pick<RefineProps, "params" | "searchParams">) {
  const [{ store, category, params, listing }, facets] = await Promise.all([
    refinement(props),
    panelFacets(props),
  ]);
  return (
    <CategoryProducts
      store={store}
      category={category}
      view="refine"
      listing={listing}
      params={params}
      facets={facets}
    />
  );
}

export default function CategoryRefinePage({ params, searchParams }: RefineProps) {
  return (
    <>
      {/* The HTML is still rendered for each request: a shell built without the query string cannot
          know whether to keep the chips' row free, and the grid would move (D-188, D-219). */}
      <RequestUrl />
      {/* A Hole, not a bare Suspense: the refine view's Magento call is uncached, and its failure
          degrades the grid, not the layout around it (spec 00, rule 21). Not found still propagates.
          Its placeholder keeps the chips' row free when the URL asks for a filter (#577, D-188). */}
      <Hole fallback={<RefineGridPlaceholder count={LISTING_PAGE_SIZE} />}>
        <RefinedListing params={params} searchParams={searchParams} />
      </Hole>
    </>
  );
}
