"use client";

import { HeartIcon } from "lucide-react";
import { cn } from "cn";

import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { useWishlistProduct } from "@/components/wishlist/wishlist-product";

/**
 * The buy box's wishlist button (the Product boards' outline heart; spec 05 section 5, D-165): a
 * toggle that keeps the page's product, as it is, in the wishlist, through the page's
 * `WishlistProduct` state. Pressed, the heart is filled. Outside a product page (a placeholder) it
 * is disabled, and until the state is known it waits (`aria-disabled`). A refusal is announced:
 * the board has no place to show it.
 */
export function WishlistButton() {
  const t = useTranslator();
  const wishlist = useWishlistProduct();
  const pressed = wishlist?.pressed ?? false;
  return (
    <>
      <button
        type="button"
        data-slot="wishlist-button"
        aria-label={t("product.addToWishlist")}
        aria-pressed={pressed}
        disabled={!wishlist}
        aria-disabled={wishlist?.pending || wishlist?.waiting || undefined}
        onClick={wishlist?.press}
        // The large button squared, as the Product boards draw it: 44 px, no padding, its 22 px line.
        className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-11 px-0 py-0")}
      >
        <HeartIcon aria-hidden="true" fill={pressed ? "currentColor" : "none"} />
      </button>
      {wishlist?.problem && (
        <span role="alert" className="sr-only">
          {wishlist.problem}
        </span>
      )}
    </>
  );
}
