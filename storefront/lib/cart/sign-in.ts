import "server-only";

import { unstable_rethrow } from "next/navigation";

import { readPlacement } from "@/lib/checkout/placement";
import { redisPlacementStore } from "@/lib/checkout/placement-store";
import { MagentoUnauthenticated } from "@/lib/magento/magento";
import type { BrowserContext } from "@/lib/magento/magento";
import { withLock } from "@/lib/platform/redis";
import { clearCartCookie, readCartCookie, writeCartCookie } from "@/lib/session/cookies";
import type { CustomerSession } from "@/lib/session/cookies";
import type { StoreContext } from "@/lib/store/request";

import { isCartGone } from "./errors";
import { fetchCustomerCartId, fetchMergeCarts } from "./operations";

/** How long the merge lock holds at most (spec 05 section 4.3). */
export const MERGE_LOCK_MS = 30_000;

/**
 * How a sign-in that finds the merge lock held waits for it: another sign-in of the same customer is
 * merging (a second tab, or a second device with a guest cart of its own), which takes well under a
 * second. Past these tries it gives up and the guest cart is left unmerged (logged).
 */
const MERGE_TRIES = 5;
const MERGE_WAIT_MS = 400;

/** The merge lock's key: one per customer, so two sign-ins of one customer never both merge. */
export function mergeLockKey(customerId: number): string {
  return `cart-merge:${customerId}`;
}

/**
 * The cart at sign-in (spec 05 section 4.3, D-128), called by the customer's Server Actions before
 * they write the session: its `customerCart` read also checks the new token. A guest cart the cookie
 * names, in this store view, is merged into the customer's Magento cart once, under a Redis lock
 * keyed by the customer; a caller that finds the lock held waits for it, then merges its own guest
 * cart (the same cart, merged by the holder, is then refused as gone and skipped); a guest cart whose
 * order is being placed, or may have been, is not merged (D-205). Then `sf_cart`
 * names the customer's cart, so the badge and the cart page show it from the first page after
 * sign-in. Sign-in never fails because of the cart: when Redis cannot be reached or the merge fails,
 * it is logged and the customer's cart is used. When the customer's cart cannot be read, a guest
 * cookie is kept (with a session it names no cart) and the merge is tried again by `repairCart`, which
 * the next page's badge read starts, or by the next cart action; any other cart cookie is cleared.
 *
 * Answers false, writing nothing, when Magento refuses the token itself: the caller then signs in
 * with another (a token issued in the second of a revocation, `signInWith` in `lib/customer/`), or
 * ends the session.
 */
export async function takeCartAtSignIn(
  session: CustomerSession,
  store: StoreContext,
  browser?: BrowserContext,
): Promise<boolean> {
  const access = { store, browser, token: session.token };
  const cookie = await readCartCookie();
  let cartId: string;
  try {
    cartId = await fetchCustomerCartId(access);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MagentoUnauthenticated) return false;
    console.error("cart: the customer's cart could not be read at sign-in", {
      error: String(error),
    });
    const guestCart = cookie?.owner === "guest" && cookie.store === store.code;
    if (cookie && !guestCart) await clearCartCookie();
    return true;
  }
  if (cookie?.owner === "guest" && cookie.store === store.code && cookie.cartId !== cartId) {
    try {
      await mergeUnderLock(session.customerId, async () => {
        // A guest cart whose order is being placed, or was placed or may have been (spec 06 section
        // 5.2), is not merged: its lines would go into the customer's cart while that order stands.
        const placement = await readPlacement({
          store: redisPlacementStore,
          cart: `${store.code}:${cookie.cartId}`,
          now: Date.now,
        });
        if (placement.kind !== "none") {
          console.error("cart: the guest cart was not merged: its order is being placed", {
            placement: placement.kind,
          });
          return;
        }
        await fetchMergeCarts(access, cookie.cartId, cartId);
      });
    } catch (error) {
      unstable_rethrow(error);
      // Gone: merged already by another tab's sign-in, or cleaned up by Magento. Nothing to log.
      if (!isCartGone(error)) {
        console.error("cart: the guest cart could not be merged at sign-in", {
          error: String(error),
        });
      }
    }
  }
  await writeCartCookie({ cartId, owner: "customer", store: store.code });
  return true;
}

/** Runs the merge under the customer's lock, waiting while another sign-in holds it. */
async function mergeUnderLock(customerId: number, merge: () => Promise<void>): Promise<void> {
  for (let attempt = 1; attempt <= MERGE_TRIES; attempt += 1) {
    const outcome = await withLock(mergeLockKey(customerId), MERGE_LOCK_MS, merge);
    if (outcome.acquired) return;
    if (attempt < MERGE_TRIES) await new Promise((resolve) => setTimeout(resolve, MERGE_WAIT_MS));
  }
  console.error("cart: the guest cart was not merged: another sign-in held the lock throughout");
}
