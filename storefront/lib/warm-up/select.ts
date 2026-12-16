// What the warm-up lists (spec 01, section 6; D-080). Pure, so it is unit-tested.

import type { NavCategory, ProductTile } from "@/lib/catalog/types";
import type { SitemapEntry } from "@/lib/sitemap/types";

/**
 * Upper bounds per store, so a large catalogue keeps the build short and its output small on
 * Vercel Hobby. Each listed page costs a few cached reads at build time (through Varnish) and one
 * prerendered page in the deployment.
 */
export const WARM_UP_LIMITS = {
  /**
   * Categories: the menu's first, top level first, in menu order, then every other one in Magento's
   * order (#553: the category route is blocking, so a category not built waits on its first visit).
   */
  categories: 500,
  /**
   * Products: the first rows of the listed categories first, in that order, then every other one in
   * Magento's order (#553, as categories). A store with more builds the rest on their first visits.
   */
  products: 2000,
  /** CMS pages, in Magento's ID order. */
  cmsPages: 50,
} as const;

/**
 * Whether a param value names its prerendered page as a request's path does: only when it needs no
 * escaping (D-080). A value that does would never be served from the prerender, so it is not listed.
 */
export function isPathSafe(value: string): boolean {
  return value !== "" && encodeURIComponent(value) === value;
}

/** The menu's categories breadth-first (top level first, each level in menu order), at most `limit`. */
export function menuCategoryUids(menu: readonly NavCategory[], limit: number): string[] {
  const uids: string[] = [];
  const seen = new Set<string>();
  let level: readonly NavCategory[] = menu;
  while (level.length > 0 && uids.length < limit) {
    const next: NavCategory[] = [];
    for (const category of level) {
      if (uids.length >= limit) break;
      if (seen.has(category.uid)) continue;
      seen.add(category.uid);
      uids.push(category.uid);
      next.push(...category.children);
    }
    level = next;
  }
  return uids;
}

/**
 * The URL keys of the first `perCategory` products of each listing, in listing order, each once, at
 * most `limit`: the cards a category page prefetches fully (#153).
 */
export function firstRowUrlKeys(
  listings: readonly (readonly ProductTile[])[],
  perCategory: number,
  limit: number,
): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const products of listings) {
    for (const product of products.slice(0, perCategory)) {
      if (keys.length >= limit) return keys;
      if (!isPathSafe(product.urlKey) || seen.has(product.urlKey)) continue;
      seen.add(product.urlKey);
      keys.push(product.urlKey);
    }
  }
  return keys;
}

/**
 * The CMS pages' paths as the catch-all segment's values, without the home page (the shop's own
 * route, the sitemap's empty path), at most `limit`. A path is a page's URL rewrite, which is its
 * identifier unless the shop edited it; the list checks each against Magento (`lists.ts`).
 */
export function cmsIdentifierSegments(entries: readonly SitemapEntry[], limit: number): string[][] {
  return entries
    .map((entry) => entry.path.split("/").filter((segment) => segment !== ""))
    .filter((segments) => segments.length > 0 && segments.every(isPathSafe))
    .slice(0, limit);
}

/**
 * A product's URL key from its canonical path (`storefrontUrls`, which never holds a category
 * path): the path without the store's product URL suffix; null when it is not a plain key or needs
 * escaping in a path (D-080).
 */
export function productUrlKey(path: string, suffix: string): string | null {
  const key = suffix !== "" && path.endsWith(suffix) ? path.slice(0, -suffix.length) : path;
  if (key.includes("/") || !isPathSafe(key)) return null;
  return key;
}

/** `first`, then every value of `rest` not already in it, each once, at most `limit`. */
export function firstThenRest(
  first: readonly string[],
  rest: readonly string[],
  limit: number,
): string[] {
  const values: string[] = [];
  const seen = new Set<string>();
  for (const value of [...first, ...rest]) {
    if (values.length >= limit) break;
    if (seen.has(value)) continue;
    seen.add(value);
    values.push(value);
  }
  return values;
}
