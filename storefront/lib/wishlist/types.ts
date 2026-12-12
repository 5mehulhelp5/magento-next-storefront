import type { ProductTile, StockState } from "@/lib/catalog/types";

// The wishlist (spec 05 section 5, P5-7, D-165): Magento's one wishlist per customer (Open Source),
// holding products, not choices: the product page's heart keeps the product as it is, and its
// options are chosen when it is bought. A guest's wishlist is the SKUs in the browser's local
// storage, merged into the customer's at sign-in.

/** What the wishlist page's card offers for an item. */
export type WishlistItemAction =
  /** A simple or virtual product in stock with no required option of its own: one press adds one. */
  | "add"
  /** Options to choose first (another type, or a required custom option): the product page. */
  | "options"
  /** Sold out: the product page. */
  | "view";

export type WishlistItem = {
  /** Magento's wishlist item ID, which the removal takes. */
  readonly id: string;
  readonly product: ProductTile;
  readonly stock: StockState;
  readonly action: WishlistItemAction;
  /** The product has custom options of its own (all optional where the action is `add`). */
  readonly customOptions: boolean;
};

export type Wishlist = {
  readonly items: readonly WishlistItem[];
};

/** An item as the product page's heart knows it: which product, and its ID for the removal. */
export type WishlistEntry = { readonly id: string; readonly sku: string };

/**
 * What the product page's heart needs: signed out (the browser's list counts), or the customer's
 * wishlist's entries; `null` when Magento could not be read.
 */
export type WishlistState =
  | { readonly signedIn: false }
  | { readonly signedIn: true; readonly items: readonly WishlistEntry[] | null };

export type WishlistFailure = {
  readonly ok: false;
  /**
   * `signed-out`: no session (the browser keeps the product); `expired`: Magento refused the
   * session's token (both cookies are cleared); `refused`: Magento's own message.
   */
  readonly reason: "invalid" | "signed-out" | "expired" | "refused" | "unavailable";
  readonly message?: string;
};

/** An add or a removal: the customer's wishlist as Magento answers it afterwards. */
export type WishlistChange =
  | {
      readonly ok: true;
      readonly items: readonly WishlistEntry[];
    }
  | WishlistFailure;

/** The most items the wishlist page shows (Magento's one page of them). */
export const WISHLIST_PAGE_SIZE = 100;

/** The most SKUs a guest's wishlist keeps, and so the most one merge sends. */
export const MAX_GUEST_WISHLIST = 50;
