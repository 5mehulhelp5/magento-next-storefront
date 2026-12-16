import "server-only";

import { graphql } from "@/lib/graphql/gql";
import { magento } from "@/lib/magento/magento";
import { STOREFRONT_URL_PAGE_SIZE } from "@/lib/sitemap/operations";
import type { StorefrontUrlType } from "@/lib/sitemap/types";
import type { StoreContext } from "@/lib/store/request";
import type { WarmUpUrlPage } from "@/lib/warm-up/types";

// The warm-up's own document (#553): the entity's UID, which a category page's URL holds, and the
// store's product URL suffix, which a product's path carries after its URL key. The sitemap's
// document does not ask for either. storefrontUrls is uncacheable in Magento, so this goes by POST;
// the warm-up's get* function caches the result.
const WARM_UP_URLS_DOCUMENT = graphql(`
  query WarmUpUrls($type: StorefrontUrlTypeEnum!, $after: Int!, $size: Int!) {
    storeConfig {
      product_url_suffix
    }
    storefrontUrls(type: $type, after_id: $after, page_size: $size) {
      last_id
      has_more
      items {
        entity_uid
        relative_url
      }
    }
  }
`);

/** One keyset page of the store's canonical URLs of a type, ordered by rewrite ID. */
export async function fetchWarmUpUrls(
  store: StoreContext,
  type: StorefrontUrlType,
  afterId: number,
): Promise<WarmUpUrlPage> {
  const { data } = await magento(
    WARM_UP_URLS_DOCUMENT,
    { type, after: afterId, size: STOREFRONT_URL_PAGE_SIZE },
    { store, method: "POST" },
  );
  const page = data.storefrontUrls;
  return {
    urls: page.items.flatMap((item) =>
      item ? [{ uid: item.entity_uid, path: item.relative_url }] : [],
    ),
    productUrlSuffix: data.storeConfig?.product_url_suffix ?? "",
    lastId: page.last_id ?? null,
    hasMore: page.has_more,
  };
}
