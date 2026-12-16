import type { Metadata } from "next";

import { ListingGridPlaceholder } from "@/components/listing/product-grid";
import { LISTING_PAGE_SIZE } from "@/lib/catalog/listing";
import { Suspense } from "react";

import { CategoryProducts } from "@/components/category/category-products";
import { SearchParamsProbe } from "@/components/shell/search-params-probe";
import {
  orNotFound,
  PLACEHOLDER_PARAM,
  type StoreStaticParams,
  warmUpParams,
} from "@/components/shell/static-params";
import { categoryParam, categoryUid } from "@/lib/catalog/request";
import { getCategoryListing } from "@/lib/catalog/server";
import { env } from "@/lib/config/env";
import { absoluteUrl } from "@/lib/seo/metadata";
import { metadataOrNone } from "@/lib/seo/site";
import { storeFromRootParams } from "@/lib/store/root";
import { warmUpCategoryUids } from "@/lib/warm-up/lists";

// The default view (spec 03, section 3.1): page 1 of the default listing, fully static. A URL
// with listing parameters is rewritten to the refine view by the proxy.

// The warm-up: the menu's categories first, then every other category of the store, within its
// bound (spec 01, section 6; #553).
export async function generateStaticParams(parent: StoreStaticParams) {
  const uids = await warmUpParams("category", parent, warmUpCategoryUids, PLACEHOLDER_PARAM);
  return uids.map((uid) => ({ uid: categoryParam(uid) }));
}

/** The default view is page 1 without parameters: canonical to the category's path (spec 03, 3.3). */
export async function generateMetadata({
  params,
}: PageProps<"/[store]/x-category/[uid]">): Promise<Metadata> {
  const uid = categoryUid((await params).uid);
  const store = await storeFromRootParams();
  return metadataOrNone(async () => {
    const category = await orNotFound(uid, () => getCategoryListing(store, uid));
    return { alternates: { canonical: absoluteUrl(env.storefrontOrigin, category.path) } };
  });
}

async function DefaultListing({ params }: Pick<PageProps<"/[store]/x-category/[uid]">, "params">) {
  const uid = categoryUid((await params).uid);
  const store = await storeFromRootParams();
  const category = await orNotFound(uid, () => getCategoryListing(store, uid));
  return <CategoryProducts store={store} category={category} view="default" />;
}

export default function CategoryPage({
  params,
  searchParams,
}: PageProps<"/[store]/x-category/[uid]">) {
  return (
    <>
      <Suspense fallback={<ListingGridPlaceholder count={LISTING_PAGE_SIZE} />}>
        <DefaultListing params={params} />
      </Suspense>
      <SearchParamsProbe searchParams={searchParams} />
    </>
  );
}
