import "server-only";

import { toProductTile } from "@/lib/catalog/listing";
import { graphql } from "@/lib/graphql/gql";
import type { WishlistItemsFieldsFragment } from "@/lib/graphql/graphql";
import { magento } from "@/lib/magento/magento";
import type { BrowserContext } from "@/lib/magento/magento";
import type { StoreContext } from "@/lib/store/request";

import { WISHLIST_PAGE_SIZE } from "./types";
import type { Wishlist, WishlistItem, WishlistItemAction } from "./types";

// The customer's wishlist in Magento (spec 05 section 5, D-165): every call a POST with the
// customer's token, outside any cache (spec 00 rule 1). Magento Open Source keeps one wishlist per
// customer; the mutations name it as "0", which Magento's resolvers (2.4.9's WishlistGraphQl
// `AddProductsToWishlist`, `RemoveProductsFromWishlist`) read as the token's customer's own wishlist,
// creating it when there is none. So no wishlist ID is ever read from, or sent by, the browser.

export type WishlistAccess = {
  readonly store: StoreContext;
  readonly browser?: BrowserContext;
};

/** The customer's own wishlist, as the mutations name it. */
const OWN_WISHLIST = "0";

graphql(`
  fragment WishlistItemsFields on Wishlist {
    items_v2(currentPage: 1, pageSize: $pageSize) {
      items {
        id
        product {
          ...ProductTile
          __typename
          stock_status
          only_x_left_in_stock
          ... on CustomizableProductInterface {
            options {
              required
            }
          }
        }
      }
    }
  }
`);

const WISHLIST_DOCUMENT = graphql(`
  query CustomerWishlist($pageSize: Int!) {
    customer {
      wishlists(currentPage: 1, pageSize: 1) {
        ...WishlistItemsFields
      }
    }
  }
`);

const ADD_DOCUMENT = graphql(`
  mutation AddProductsToWishlist($wishlistId: ID!, $items: [WishlistItemInput!]!, $pageSize: Int!) {
    addProductsToWishlist(wishlistId: $wishlistId, wishlistItems: $items) {
      wishlist {
        ...WishlistItemsFields
      }
      user_errors {
        code
        message
      }
    }
  }
`);

const REMOVE_DOCUMENT = graphql(`
  mutation RemoveProductsFromWishlist($wishlistId: ID!, $ids: [ID!]!, $pageSize: Int!) {
    removeProductsFromWishlist(wishlistId: $wishlistId, wishlistItemsIds: $ids) {
      wishlist {
        ...WishlistItemsFields
      }
      user_errors {
        code
        message
      }
    }
  }
`);

type ItemsFragment = WishlistItemsFieldsFragment;

/** The products Magento can sell one of with no choice to make: the card's "Add to cart". */
const ONE_PRESS_TYPES = new Set(["SimpleProduct", "VirtualProduct"]);

function toWishlist(fragment: ItemsFragment | null | undefined): Wishlist {
  const items = (fragment?.items_v2?.items ?? []).flatMap((item): WishlistItem[] => {
    const product = item?.product;
    if (!item?.id || !product) return [];
    const tile = toProductTile(product);
    if (!tile) return [];
    const inStock = product.stock_status === "IN_STOCK";
    const required = "options" in product && (product.options ?? []).some((o) => o?.required);
    const action: WishlistItemAction = !inStock
      ? "view"
      : ONE_PRESS_TYPES.has(product.__typename) && !required
        ? "add"
        : "options";
    return [
      {
        id: item.id,
        product: tile,
        stock: {
          inStock,
          onlyLeft: inStock ? (product.only_x_left_in_stock ?? null) : null,
        },
        action,
      },
    ];
  });
  return { items };
}

/** A mutation's answer: the wishlist afterwards, and Magento's messages for what it refused. */
export type WishlistAnswer = {
  readonly wishlist: Wishlist;
  readonly refused: readonly string[];
};

function answered(
  answer: {
    readonly wishlist: ItemsFragment;
    readonly user_errors: readonly ({ readonly message: string } | null)[];
  } | null,
): WishlistAnswer {
  if (!answer) throw new Error("the wishlist mutation answered nothing");
  return {
    wishlist: toWishlist(answer.wishlist),
    refused: answer.user_errors.flatMap((error) => (error?.message ? [error.message] : [])),
  };
}

/** The customer's wishlist; empty when Magento has none for them yet. */
export async function fetchWishlist(access: WishlistAccess, token: string): Promise<Wishlist> {
  const { data } = await magento(
    WISHLIST_DOCUMENT,
    { pageSize: WISHLIST_PAGE_SIZE },
    { store: access.store, method: "POST", token, browser: access.browser },
  );
  return toWishlist(data.customer?.wishlists[0]);
}

/**
 * Adds products as they are (one of each, no options) to the customer's wishlist. Magento adds the
 * ones it can and names the others in `refused` (a SKU it does not sell); a product already there
 * gets its quantity raised, which the wishlist does not show.
 */
export async function fetchAddToWishlist(
  access: WishlistAccess,
  token: string,
  skus: readonly string[],
): Promise<WishlistAnswer> {
  const { data } = await magento(
    ADD_DOCUMENT,
    {
      wishlistId: OWN_WISHLIST,
      items: skus.map((sku) => ({ sku, quantity: 1 })),
      pageSize: WISHLIST_PAGE_SIZE,
    },
    { store: access.store, method: "POST", token, browser: access.browser },
  );
  return answered(data.addProductsToWishlist ?? null);
}

/** Removes an item; Magento refuses an ID that is not in the customer's own wishlist. */
export async function fetchRemoveFromWishlist(
  access: WishlistAccess,
  token: string,
  id: string,
): Promise<WishlistAnswer> {
  const { data } = await magento(
    REMOVE_DOCUMENT,
    { wishlistId: OWN_WISHLIST, ids: [id], pageSize: WISHLIST_PAGE_SIZE },
    { store: access.store, method: "POST", token, browser: access.browser },
  );
  return answered(data.removeProductsFromWishlist ?? null);
}
