"use client";

import { ShoppingBagIcon } from "lucide-react";
import { Suspense } from "react";

import { cn } from "cn";

import { useCartSummary, useOptionalCartSnapshot } from "@/components/cart/cart-provider";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { viewCount } from "@/lib/cart/browser";

/**
 * The count beside the bag, as the Shell boards draw it: always shown, "0" for an empty cart.
 * `count` null is the static page's placeholder, a `muted` pill of the same size (D-192), so nothing
 * shifts when the browser has read the count.
 */
export function CartBadge({ count }: { count: number | null }) {
  const t = useTranslator();
  return (
    <>
      {count === null ? (
        // The count's placeholder (D-192): a `muted` pill in the count's own box (the same padding and
        // line, and a no-break space as wide as one figure in the mono face), so nothing shifts when
        // it resolves, and no text in it reads as a count.
        <span
          aria-hidden="true"
          data-slot="cart-count"
          className="min-w-5 animate-placeholder rounded-[9999px] bg-muted px-[5px] py-px text-center figure text-xs leading-4 motion-reduce:animate-none"
        >
          {"\u00a0"}
        </span>
      ) : (
        <span
          aria-hidden="true"
          data-slot="cart-count"
          className="min-w-5 rounded-[9999px] bg-foreground px-[5px] py-px text-center figure text-xs leading-4 text-background"
        >
          {count}
        </span>
      )}
      <span className="sr-only">
        {count === null
          ? t("header.cart")
          : t(count === 1 ? "header.cartCountOne" : "header.cartCountOther", { count })}
      </span>
    </>
  );
}

/** Magento's count as the browser read it, until a cart action answers with a newer one. */
function CartCount() {
  const summary = useCartSummary();
  const latest = viewCount(useOptionalCartSnapshot(), summary?.itemCount ?? null);
  return <CartBadge count={latest === null ? null : Math.max(0, latest)} />;
}

/**
 * The cart link: the bag and its count. The icon is in the static page; the count is read by the
 * browser, its placeholder the same size, so nothing shifts when it resolves. It
 * prefetches only on hover or focus: in view on every page, a prefetch would load the cart page's
 * client code on every route (about 6 KB compressed, D-111).
 */
export function CartLink() {
  return (
    <Link
      href="/cart"
      prefetch="hover"
      data-slot="cart-link"
      className={cn(buttonVariants({ variant: "ghost" }), "gap-1.5 px-2")}
    >
      <ShoppingBagIcon aria-hidden="true" className="size-5" />
      <Suspense fallback={<CartBadge count={null} />}>
        <CartCount />
      </Suspense>
    </Link>
  );
}
