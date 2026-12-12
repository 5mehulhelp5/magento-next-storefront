"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { signInAgain } from "@/components/account/account-actions";
import { useOptionalCart, useOptionalCartSnapshot } from "@/components/cart/cart-provider";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import type { ProductTile } from "@/lib/catalog/types";
import { removeFromWishlist } from "@/lib/wishlist/action";
import { mergeGuestWishlistNow, readGuestWishlist } from "@/lib/wishlist/browser";

// The wishlist page's controls (spec 05 section 5, D-165): a card's Add to cart, which adds one of
// the product through the cart (`addToCart`, as the buy box does), its Remove, and the merge of a
// guest's wishlist kept in this browser that sign-in could not send.

/** One of a simple or virtual product into the cart; the cart drawer opens with it (D-087). */
export function WishlistAddToCart({
  product,
  customOptions,
}: {
  product: ProductTile;
  /** The product has optional custom options: its lines are not told apart by SKU alone. */
  customOptions: boolean;
}) {
  const t = useTranslator();
  const cart = useOptionalCart();
  const adding = useOptionalCartSnapshot().adding !== null;
  return (
    <button
      type="button"
      data-slot="wishlist-add-to-cart"
      disabled={!cart || adding}
      onClick={() => {
        if (!cart) return;
        void cart.store.add(
          { kind: "simple", sku: product.sku, quantity: 1 },
          {
            sku: product.sku,
            variantSku: null,
            name: product.name,
            urlKey: product.urlKey,
            image: product.image,
            options: [],
            ...(customOptions && { customOptions: true as const }),
          },
        );
      }}
      className={buttonVariants({ variant: "secondary", size: "sm", className: "flex-1" })}
    >
      {t("product.addToCart")}
    </button>
  );
}

/** Takes the item out of the wishlist, then reads the page again. */
export function WishlistRemove({ id, name }: { id: string; name: string }) {
  const t = useTranslator();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const press = () =>
    startTransition(async () => {
      setProblem(null);
      try {
        const result = await removeFromWishlist({ id });
        if (result.ok) return router.refresh();
        // The session ended, here or in another tab: only signing in again helps.
        if (result.reason === "expired" || result.reason === "signed-out") return signInAgain();
        const text =
          result.reason === "refused" && result.message
            ? result.message
            : t("product.wishlistUnavailable");
        startTransition(() => setProblem(text));
      } catch {
        startTransition(() => setProblem(t("product.wishlistUnavailable")));
      }
    });
  return (
    <>
      <button
        type="button"
        data-slot="wishlist-remove"
        aria-label={t("account.wishlistRemoveLabel", { name })}
        disabled={pending}
        onClick={press}
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        {t("account.wishlistRemove")}
      </button>
      {problem && (
        <span role="alert" className="basis-full text-[13px] leading-[18px] text-destructive">
          {problem}
        </span>
      )}
    </>
  );
}

/**
 * A guest's wishlist still in this browser (sign-in could not send it): merged once the page shows,
 * then the page is read again. Renders nothing.
 */
export function MergeGuestWishlist() {
  const router = useRouter();
  useEffect(() => {
    if (readGuestWishlist().length === 0) return;
    let current = true;
    void mergeGuestWishlistNow().then((merged) => {
      if (merged && current) router.refresh();
    });
    return () => {
      current = false;
    };
  }, [router]);
  return null;
}
