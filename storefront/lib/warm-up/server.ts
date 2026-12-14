import { cacheLife } from "next/cache";

import { orThrow, settle } from "@/lib/cache/failure";
import type { Settled } from "@/lib/cache/failure";
import { tagAllCategories, tagAllProducts } from "@/lib/cache/tags";
import type { StorefrontUrlType } from "@/lib/sitemap/types";
import type { StoreContext } from "@/lib/store/request";
import { fetchWarmUpUrls } from "@/lib/warm-up/operations";
import type { WarmUpUrls } from "@/lib/warm-up/types";

/** Every category URL of the store, with its UID, at most `limit` (#553). */
export async function getWarmUpCategoryUrls(
  store: StoreContext,
  limit: number,
): Promise<WarmUpUrls> {
  return orThrow(await cachedCategoryUrls(store, limit));
}

/** Every product URL of the store, with the store's product URL suffix, at most `limit` (#553). */
export async function getWarmUpProductUrls(
  store: StoreContext,
  limit: number,
): Promise<WarmUpUrls> {
  return orThrow(await cachedProductUrls(store, limit));
}

async function cachedCategoryUrls(
  store: StoreContext,
  limit: number,
): Promise<Settled<WarmUpUrls>> {
  "use cache: remote";
  cacheLife("catalog");
  tagAllCategories();
  return settle(walk(store, "CATEGORY", limit));
}

async function cachedProductUrls(store: StoreContext, limit: number): Promise<Settled<WarmUpUrls>> {
  "use cache: remote";
  cacheLife("catalog");
  tagAllProducts();
  return settle(walk(store, "PRODUCT", limit));
}

/** The URLs of a type in rewrite-ID order, page by page, until `limit` or the last page. */
async function walk(
  store: StoreContext,
  type: StorefrontUrlType,
  limit: number,
): Promise<WarmUpUrls> {
  const urls: WarmUpUrls["urls"][number][] = [];
  let productUrlSuffix = "";
  let after = 0;
  for (;;) {
    const page = await fetchWarmUpUrls(store, type, after);
    productUrlSuffix = page.productUrlSuffix;
    for (const url of page.urls) {
      if (urls.length >= limit) return { urls, productUrlSuffix };
      urls.push(url);
    }
    if (!page.hasMore || page.lastId === null) return { urls, productUrlSuffix };
    after = page.lastId;
  }
}
