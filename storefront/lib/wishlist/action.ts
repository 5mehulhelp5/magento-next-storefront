"use server";

import { unstable_rethrow } from "next/navigation";

import { MagentoGraphQLError, MagentoUnauthenticated } from "@/lib/magento/magento";
import { browserContext, requestStore } from "@/lib/session/context";
import { clearCartCookie, clearSession, readSession } from "@/lib/session/cookies";

import { guestWishlistSchema, wishlistItemSchema, wishlistProductSchema } from "./input";
import { fetchAddToWishlist, fetchRemoveFromWishlist, fetchWishlist } from "./operations";
import type { WishlistAccess, WishlistAnswer } from "./operations";
import type { Wishlist, WishlistChange, WishlistFailure, WishlistState } from "./types";

// The wishlist's Server Actions (spec 05 section 5, D-165). Each parses its input with a strict
// schema and reads the session itself; none takes a wishlist or customer ID, so each changes only
// the wishlist of the token's customer. Without a session they change nothing and say so: the
// browser keeps a guest's wishlist. Nothing here is cached (spec 00 rule 1).

async function access(): Promise<WishlistAccess> {
  const [store, browser] = await Promise.all([requestStore(), browserContext()]);
  return { store, browser };
}

function itemsOf(wishlist: Wishlist) {
  return wishlist.items.map((item) => ({ id: item.id, sku: item.product.sku }));
}

/** Magento's refusal of the input, as `graphql-input` (a disabled wishlist, an unknown product). */
function isInputRefusal(error: unknown): error is MagentoGraphQLError {
  return (
    error instanceof MagentoGraphQLError &&
    error.categories.length > 0 &&
    error.categories.every((category) => category === "graphql-input")
  );
}

const SIGNED_OUT: WishlistFailure = { ok: false, reason: "signed-out" };
const INVALID: WishlistFailure = { ok: false, reason: "invalid" };
const UNAVAILABLE: WishlistFailure = { ok: false, reason: "unavailable" };

/**
 * Runs a change with the session's token. Magento's refusal of the token ends the session: both
 * cookies go, as a cart action does (spec 05 section 3, Expiry).
 */
async function withToken(
  change: (magento: WishlistAccess, token: string) => Promise<WishlistAnswer>,
  label: string,
  refusalCounts: boolean,
): Promise<WishlistChange> {
  const session = await readSession();
  if (!session) return SIGNED_OUT;
  try {
    const { wishlist, refused } = await change(await access(), session.token);
    if (refusalCounts && refused.length > 0) {
      return { ok: false, reason: "refused", message: refused.join(" ") };
    }
    if (refused.length > 0) console.warn(`wishlist: ${label}: Magento refused some`, { refused });
    return { ok: true, items: itemsOf(wishlist) };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MagentoUnauthenticated) {
      await Promise.all([clearSession(), clearCartCookie()]);
      return { ok: false, reason: "expired" };
    }
    if (isInputRefusal(error)) {
      const message = error.errors.flatMap((e) => (e.message ? [e.message] : [])).join(" ");
      if (message) return { ok: false, reason: "refused", message };
    }
    console.error(`wishlist: ${label} failed`, { error: String(error) });
    return UNAVAILABLE;
  }
}

/**
 * What the product page's heart shows: the SKUs in the customer's wishlist, or signed out. A token
 * Magento refuses ends the session as an action does; a Magento that cannot answer gives `null`
 * items (the heart then shows nothing kept).
 */
export async function loadWishlistState(): Promise<WishlistState> {
  const session = await readSession();
  if (!session) return { signedIn: false };
  try {
    const wishlist = await fetchWishlist(await access(), session.token);
    return { signedIn: true, items: itemsOf(wishlist) };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MagentoUnauthenticated) {
      await Promise.all([clearSession(), clearCartCookie()]);
      return { signedIn: false };
    }
    console.error("wishlist: the state could not be read", { error: String(error) });
    return { signedIn: true, items: null };
  }
}

/** The product page's heart: keeps the product, as it is, in the customer's wishlist. */
export async function addToWishlist(input: unknown): Promise<WishlistChange> {
  const parsed = wishlistProductSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const { sku } = parsed.data;
  return withToken((magento, token) => fetchAddToWishlist(magento, token, [sku]), "add", true);
}

/** Takes an item out of the customer's wishlist (the heart pressed again, or the page's Remove). */
export async function removeFromWishlist(input: unknown): Promise<WishlistChange> {
  const parsed = wishlistItemSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const { id } = parsed.data;
  return withToken((magento, token) => fetchRemoveFromWishlist(magento, token, id), "remove", true);
}

/**
 * A guest's wishlist, kept in the browser, into the customer's at sign-in (spec 05 section 5). The
 * products already there are not added again; one Magento no longer sells is left out quietly.
 */
export async function mergeGuestWishlist(input: unknown): Promise<WishlistChange> {
  const parsed = guestWishlistSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const { skus } = parsed.data;
  return withToken(
    async (magento, token) => {
      const current = await fetchWishlist(magento, token);
      const kept = new Set(current.items.map((item) => item.product.sku));
      const missing = [...new Set(skus)].filter((sku) => !kept.has(sku));
      if (missing.length === 0) return { wishlist: current, refused: [] };
      return fetchAddToWishlist(magento, token, missing);
    },
    "merge",
    false,
  );
}
