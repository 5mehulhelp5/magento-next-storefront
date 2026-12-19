"use client";

import { cn } from "cn";
import { useEffect } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { useNotify } from "@/components/ui/toaster";
import { HeartIcon } from "@/components/wishlist/heart-icon";
import { useWishlistProduct } from "@/components/wishlist/wishlist-product";

/**
 * The buy box's wishlist button (the Product boards' outline heart; spec 05 section 5, D-165): a
 * toggle that keeps the page's product, as it is, in the wishlist, through the page's
 * `WishlistProduct` state. Pressed, the heart is filled. Outside a product page (a placeholder) it
 * is disabled, and until the state is known it waits (`aria-disabled`). A refusal is an error
 * toast (the "Product · mobile · wishlist refused" board, #583, #546); the heart keeps its state.
 */
export function WishlistButton() {
  const t = useTranslator();
  const wishlist = useWishlistProduct();
  const pressed = wishlist?.pressed ?? false;
  const problem = wishlist?.problem ?? null;
  const notify = useNotify();
  // A press clears the problem first, so each refusal raises its toast, replacing the last one.
  useEffect(() => {
    if (problem) notify({ tone: "error", title: problem, id: "wishlist-refused" });
  }, [problem, notify]);
  return (
    <button
      type="button"
      data-slot="wishlist-button"
      aria-label={t("product.addToWishlist")}
      aria-pressed={pressed}
      disabled={!wishlist}
      aria-disabled={wishlist?.pending || wishlist?.waiting || undefined}
      onClick={wishlist?.press}
      // The large button at the Product boards' 44 px width, its padding and line kept.
      className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-11")}
    >
      <HeartIcon filled={pressed} />
    </button>
  );
}
