import { LISTING_FIRST_ROW } from "@/lib/catalog/listing";
import {
  getCategoryListing,
  getNavigation,
  getProduct,
  getProductPrices,
  getProductRails,
} from "@/lib/catalog/server";
import type { CategoryListing } from "@/lib/catalog/types";
import { getCmsPage } from "@/lib/cms/server";
import { getCmsSitemap } from "@/lib/sitemap/server";
import type { StoreContext } from "@/lib/store/request";
import {
  cmsIdentifierSegments,
  firstRowUrlKeys,
  firstThenRest,
  menuCategoryUids,
  productUrlKey,
  WARM_UP_LIMITS,
} from "@/lib/warm-up/select";
import { getWarmUpCategoryUrls, getWarmUpProductUrls } from "@/lib/warm-up/server";
import type { WarmUpUrls } from "@/lib/warm-up/types";

// The warm-up lists for generateStaticParams (spec 01, section 6; D-080), read through the cached
// functions the pages read. A page whose own reads fail during the build fails `next build`, so each
// candidate is listed only once the reads its static shell needs have answered; one that fails is
// left out and rendered on its first visit. The reads the whole store shares (store config,
// navigation, attribute metadata) are the home page's too, and a build needs them anyway.

/**
 * How many entries are read at once. The magento client's timeout includes the wait for one of its
 * GET slots, so reading a whole list at once against a cold Varnish times out reads that would have
 * answered (measured: all 73 products left out once against local Magento).
 */
const READ_BATCH = 4;

/** `read` for each value, `READ_BATCH` at a time, settled in order. */
async function settleInBatches<T, R>(
  values: readonly T[],
  read: (value: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let start = 0; start < values.length; start += READ_BATCH) {
    results.push(...(await Promise.allSettled(values.slice(start, start + READ_BATCH).map(read))));
  }
  return results;
}

/** The values whose `read` answered, in order; the others are logged as left out. */
async function readable<T>(
  route: string,
  store: StoreContext,
  values: readonly T[],
  read: (value: T) => Promise<unknown>,
): Promise<T[]> {
  const results = await settleInBatches(values, read);
  const kept = values.filter((_, index) => results[index]?.status === "fulfilled");
  const failed = results.find((result) => result.status === "rejected");
  if (failed) {
    console.warn("Warm-up: left out entries whose pages could not be read", {
      route,
      store: store.code,
      left: values.length - kept.length,
      first: failed.reason,
    });
  }
  return kept;
}

/** The menu's categories, top level first, with their default listings. */
async function menuListings(store: StoreContext): Promise<CategoryListing[]> {
  const uids = menuCategoryUids(await getNavigation(store), WARM_UP_LIMITS.categories);
  const results = await settleInBatches(uids, (uid) => getCategoryListing(store, uid));
  const listings = results.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : [],
  );
  if (listings.length < uids.length) {
    console.warn("Warm-up: left out categories whose listing could not be read", {
      store: store.code,
      left: uids.length - listings.length,
    });
  }
  return listings;
}

/**
 * Every category whose listing can be read: the menu's first, top level first, then every other
 * category of the store (`storefrontUrls`, #553), at most `WARM_UP_LIMITS.categories`. If the store's
 * list cannot be read, the menu's alone.
 */
export async function warmUpCategoryUids(store: StoreContext): Promise<string[]> {
  const menu = (await menuListings(store)).map((category) => category.uid);
  const all = await storeUrls(store, "category", () =>
    getWarmUpCategoryUrls(store, WARM_UP_LIMITS.categories),
  );
  const listed = firstThenRest(
    menu,
    all?.urls.map((url) => url.uid) ?? [],
    WARM_UP_LIMITS.categories,
  );
  const inMenu = new Set(menu);
  const rest = await readable(
    "category",
    store,
    listed.filter((uid) => !inMenu.has(uid)),
    (uid) => getCategoryListing(store, uid),
  );
  return [...listed.filter((uid) => inMenu.has(uid)), ...rest];
}

/**
 * Every product whose page can be read: the first row of each menu category first (the cards a
 * category page prefetches fully, #153), then every other product of the store (`storefrontUrls`,
 * #553), at most `WARM_UP_LIMITS.products`. If the store's list cannot be read, the first rows alone.
 */
export async function warmUpProductUrlKeys(store: StoreContext): Promise<string[]> {
  const listings = await menuListings(store);
  const firstRows = firstRowUrlKeys(
    listings.map((category) => category.listing.products),
    LISTING_FIRST_ROW,
    WARM_UP_LIMITS.products,
  );
  const all = await storeUrls(store, "product", () =>
    getWarmUpProductUrls(store, WARM_UP_LIMITS.products),
  );
  const keys = firstThenRest(
    firstRows,
    all?.urls.flatMap((url) => productUrlKey(url.path, all.productUrlSuffix) ?? []) ?? [],
    WARM_UP_LIMITS.products,
  );
  return readable("product", store, keys, async (urlKey) => {
    const product = await getProduct(store, urlKey);
    await Promise.all([getProductPrices(store, product.sku), getProductRails(store, product.sku)]);
  });
}

/** The store's list of URLs of a kind, or null (logged) when it cannot be read. */
async function storeUrls(
  store: StoreContext,
  kind: string,
  read: () => Promise<WarmUpUrls>,
): Promise<WarmUpUrls | null> {
  try {
    return await read();
  } catch (error) {
    console.warn(
      "Warm-up: the store's URL list could not be read; only the menu and its first rows",
      {
        store: store.code,
        kind,
        error,
      },
    );
    return null;
  }
}

/** Every CMS page but the home page whose path is its identifier, as catch-all segments. */
export async function warmUpCmsIdentifiers(store: StoreContext): Promise<string[][]> {
  const pages = cmsIdentifierSegments(await getCmsSitemap(store), WARM_UP_LIMITS.cmsPages);
  return readable("cms", store, pages, (segments) => getCmsPage(store, segments.join("/")));
}
