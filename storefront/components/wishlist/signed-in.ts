import { leave } from "@/components/forms/server-form";
import { mergeGuestWishlistNow } from "@/lib/wishlist/browser";

/**
 * The hard navigation after a sign-in, a registration or the new password's sign-in (spec 00 rule
 * 18), once a guest's wishlist kept in this browser has gone into the account's (spec 05 section 5,
 * D-165): at most a few seconds' wait, and a list it could not send stays for the next try.
 */
export async function signedIn(next: string): Promise<void> {
  await mergeGuestWishlistNow();
  return leave(next);
}
