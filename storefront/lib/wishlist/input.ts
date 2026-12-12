import "server-only";
import { z } from "zod";

import { MAX_GUEST_WISHLIST } from "./types";

// The wishlist actions' input (spec 05 section 5, D-165): a product's SKU, never a wishlist ID
// (Magento finds the customer's own from the token) or a customer ID.

const SKU = z.string().trim().min(1).max(64);

/** The product page's heart: the product itself, without options. */
export const wishlistProductSchema = z.strictObject({ sku: SKU });

/** A wishlist item's ID, as Magento numbers them. */
export const wishlistItemSchema = z.strictObject({
  id: z.string().regex(/^[1-9][0-9]{0,18}$/),
});

/** A guest's wishlist, from the browser's local storage, merged at sign-in. */
export const guestWishlistSchema = z.strictObject({
  skus: z.array(SKU).min(1).max(MAX_GUEST_WISHLIST),
});
