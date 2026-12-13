// Magento's answers for the customer's wishlist (P5-7, D-165), which the fixture origin gives from an
// injection: Magento's answers to a customer token are never recorded (D-057). The fields are the
// `WishlistItemsFields` fragment's (`lib/wishlist/operations.ts`).

import { expect } from "@playwright/test";
import type { Locator } from "@playwright/test";

export type WishlistProduct = {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly urlKey: string;
  readonly type?: "SimpleProduct" | "VirtualProduct" | "ConfigurableProduct";
  /** The final price; a range when `maximum` is above it. */
  readonly price: number;
  readonly maximum?: number;
  readonly regular?: number;
  readonly attributes?: readonly (readonly [code: string, label: string, value: string])[];
  readonly soldOut?: boolean;
  readonly onlyLeft?: number;
};

/** The variables every wishlist document is sent with (`WISHLIST_PAGE_SIZE`). */
export const WISHLIST_PAGE = { pageSize: 100 } as const;

function item(product: WishlistProduct) {
  const type = product.type ?? "SimpleProduct";
  return {
    id: product.id,
    product: {
      __typename: type,
      uid: Buffer.from(product.id).toString("base64"),
      sku: product.sku,
      name: product.name,
      url_key: product.urlKey,
      listing_attributes: (product.attributes ?? []).map(([code, label, value]) => ({
        code,
        label,
        value,
      })),
      small_image: null,
      price_range: {
        minimum_price: {
          regular_price: { value: product.regular ?? product.price },
          final_price: { value: product.price },
        },
        maximum_price: { final_price: { value: product.maximum ?? product.price } },
      },
      stock_status: product.soldOut ? "OUT_OF_STOCK" : "IN_STOCK",
      only_x_left_in_stock: product.onlyLeft ?? null,
      options: [],
      ...(type === "ConfigurableProduct" && { configurable_options: [] }),
    },
  };
}

/** The wishlist fragment's data: the items, in the order given. */
export function wishlistData(products: readonly WishlistProduct[]) {
  return { items_v2: { items: products.map(item) } };
}

/** `CustomerWishlist`'s answer; with no products, the customer has no wishlist yet. */
export function customerWishlist(products: readonly WishlistProduct[] | null) {
  return { customer: { wishlists: products ? [wishlistData(products)] : [] } };
}

/**
 * The buy box's heart is pressed or not, and draws it (#513): pressed, its path is filled with the
 * button's text colour; not pressed, it is not filled. No board draws the kept product's heart.
 */
export async function expectHeart(button: Locator, pressed: boolean) {
  await expect(button).toHaveAttribute("aria-pressed", String(pressed));
  await expect
    .poll(() =>
      button.locator("svg path").evaluate((path) => {
        const fill = getComputedStyle(path).fill;
        const color = getComputedStyle(path.closest("button")!).color;
        if (fill === "none") return "none";
        return fill === color ? "text colour" : `${fill}, the text being ${color}`;
      }),
    )
    .toBe(pressed ? "text colour" : "none");
}
