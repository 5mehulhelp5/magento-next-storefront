/** One canonical URL of the store, as the warm-up lists it (Shubo_HeadlessGraphQl `storefrontUrls`). */
export type WarmUpUrl = {
  /** The entity's UID, as `route()` and `products()` return it. */
  readonly uid: string;
  /** The path without a leading slash, as `route()` takes it. */
  readonly path: string;
};

/** Every canonical URL of a type, with the suffix the store adds to a product's URL key. */
export type WarmUpUrls = {
  readonly urls: readonly WarmUpUrl[];
  /** `catalog/seo/product_url_suffix`, "" when the store adds none. */
  readonly productUrlSuffix: string;
};

export type WarmUpUrlPage = WarmUpUrls & {
  /** Pass as `afterId` for the next page; null when the page is empty. */
  readonly lastId: number | null;
  readonly hasMore: boolean;
};
