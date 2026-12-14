"use client";

import { CircleAlertIcon, CircleCheckIcon, ShoppingBagIcon } from "lucide-react";
import { use, useState } from "react";

import { CartLineItem, CartLinePlaceholder } from "@/components/cart/cart-line";
import { useCart, useCartSnapshot, useCartSummary } from "@/components/cart/cart-provider";
import { CartTotals } from "@/components/cart/cart-totals";
import { CouponChips, CouponForm } from "@/components/cart/coupon";
import { useTranslator } from "@/components/shell/locale-provider";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Disclosure, DisclosureTrigger } from "@/components/ui/disclosure";
import { Link } from "@/components/ui/link";
import { Sheet, SheetCloseButton, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { isUpdating, viewCount, viewLines } from "@/lib/cart/browser";
import type { CartSnapshot } from "@/lib/cart/browser";
import type { ClientTranslate } from "@/lib/i18n/translate";

/**
 * The cart drawer as the Cart boards draw it (D-087): it opens on Add to cart with the line already
 * in it and Magento's answer replacing it; the added line is highlighted and announced until the next
 * change. A refused add shows Magento's message where the announcement goes. Its code is its own
 * chunk, loaded on first use (`cart-provider.tsx`).
 */
export default function CartDrawer() {
  const t = useTranslator();
  const { store, money, categories } = useCart();
  const snapshot = useCartSnapshot();
  const lines = viewLines(snapshot);
  const updating = isUpdating(snapshot);
  const [couponOpen, setCouponOpen] = useState(false);
  // Before the page knows the cart, the count the browser read stands in for Magento's.
  const summary = useCartSummary();
  const count = viewCount(snapshot, summary?.itemCount ?? null) ?? 0;
  // An add that opened the drawer before the page read the cart: Magento's answer brings the cart's
  // other lines and its totals, so their boxes are held until it comes (#584). The summary's count
  // is the lines before the add, which it is taken to add a line to.
  const held =
    snapshot.cart === null && snapshot.adding !== null && summary && !summary.failed
      ? summary.lineCount
      : 0;
  // A line Magento marks holds Checkout, as on the cart page (D-111).
  const attention = lines.some((line) => line.errors.length > 0 && line.failure === null);
  return (
    <Sheet open={snapshot.open} onOpenChange={(open) => store.setOpen(open)}>
      <SheetContent
        side="right"
        data-slot="cart-drawer"
        className="w-full max-w-110 gap-0 data-[side=right]:w-full data-[side=right]:max-w-110 data-[side=right]:border-l-0 data-[side=right]:sm:max-w-110"
      >
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <SheetTitle className="text-lg leading-7">{t("cart.title")}</SheetTitle>
          <span data-slot="cart-drawer-count" className="figure text-[13px] text-muted-foreground">
            {t(count === 1 ? "cart.countOne" : "cart.countOther", { count })}
          </span>
          <SheetCloseButton label={t("cart.close")} />
        </div>
        {lines.length > 0 ? (
          <>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <Announcement snapshot={snapshot} t={t} />
              <ul
                data-slot="cart-lines"
                aria-busy={held > 0 || undefined}
                className="m-0 list-none px-4 py-0"
              >
                {lines.map((line) => (
                  <CartLineItem key={line.uid || "adding"} line={line} compact />
                ))}
                {Array.from({ length: held }, (_, index) => (
                  <CartLinePlaceholder key={`held-${index}`} compact />
                ))}
              </ul>
              <Disclosure
                data-slot="coupon"
                className="mx-4 mt-3"
                onToggle={(event) => setCouponOpen(event.currentTarget.open)}
              >
                <DisclosureTrigger look="native" className="py-1 font-medium">
                  {t("cart.discountCode")}
                </DisclosureTrigger>
                {/* Only while open: the form starts the bot check's client half when used. */}
                {couponOpen && (
                  <div className="pt-2">
                    <CouponForm labelled={false} />
                  </div>
                )}
              </Disclosure>
              <div className="mx-4 mt-2 mb-4 flex flex-wrap items-center gap-2">
                <CouponChips />
              </div>
            </div>
            <div
              aria-busy={snapshot.cart === null || undefined}
              className="flex flex-col gap-3 border-t bg-popover p-4"
            >
              {/* Its box from the first frame: placeholders until Magento's answer brings the cart. */}
              <CartTotals cart={snapshot.cart} updating={updating} money={money} page={false} />
              <p className="m-0 text-xs text-muted-foreground">{t("cart.taxNote")}</p>
              {updating || attention ? (
                <Button disabled size="lg">
                  {t("cart.checkout")}
                </Button>
              ) : (
                <Link href="/checkout" prefetch="hover" className={buttonVariants({ size: "lg" })}>
                  {t("cart.checkout")}
                </Link>
              )}
              {/* Not `textLinkVariants()`: the boards' text link with no 2 px
                  hover line: that line is the primitive's own, and no board draws it (#537). */}
              <Link
                href="/cart"
                prefetch="hover"
                onClick={() => store.setOpen(false)}
                className="text-center underline underline-offset-3 outline-none focus-visible:focus-ring"
              >
                {t("cart.viewCart")}
              </Link>
            </div>
          </>
        ) : snapshot.cart === null ? (
          // The page has not read the cart and the add failed: not "empty", which it may not be.
          <div data-slot="cart-drawer-unknown" className="flex flex-1 flex-col gap-4 pb-8">
            <Announcement snapshot={snapshot} t={t} />
            {/* Not `textLinkVariants()`: as "View cart" above. */}
            <Link
              href="/cart"
              prefetch="hover"
              onClick={() => store.setOpen(false)}
              className="mx-4 underline underline-offset-3 outline-none focus-visible:focus-ring"
            >
              {t("cart.viewCart")}
            </Link>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <Announcement snapshot={snapshot} t={t} />
            <div data-slot="cart-drawer-empty" className="flex flex-1 flex-col gap-4 px-4 py-8">
              <ShoppingBagIcon aria-hidden="true" className="size-6" />
              <h3 className="heading m-0 text-lg leading-7">{t("cart.empty")}</h3>
              <p className="m-0 text-muted-foreground">{t("cart.emptyBody")}</p>
              <ul
                aria-label={t("cart.categories")}
                className="m-0 flex list-none flex-wrap gap-2 p-0"
              >
                {use(categories).map((category) => (
                  <li key={category.uid}>
                    <Link
                      href={category.path}
                      prefetch="hover"
                      onClick={() => store.setOpen(false)}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** "Added to cart: …" after an add, or Magento's message when it refused one. */
function Announcement({ snapshot, t }: { snapshot: CartSnapshot; t: ClientTranslate }) {
  const { added } = snapshot;
  if (!added) return null;
  const product = [added.product.name, ...added.product.options.map((option) => option.value)].join(
    ", ",
  );
  const tone = added.ok
    ? "bg-[color-mix(in_oklab,var(--success)_10%,var(--popover))] text-success"
    : "bg-[color-mix(in_oklab,var(--destructive)_10%,var(--popover))] text-destructive";
  return (
    <div
      role={added.ok ? "status" : "alert"}
      data-slot="cart-announcement"
      className={`mx-4 mt-3 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] leading-[18px] ${tone}`}
    >
      {added.ok ? (
        <CircleCheckIcon aria-hidden="true" className="size-4 shrink-0" />
      ) : (
        <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
      )}
      <span>{added.ok ? t("cart.added", { product }) : added.message}</span>
    </div>
  );
}
