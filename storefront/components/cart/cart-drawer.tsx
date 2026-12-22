"use client";

import { CircleAlertIcon, ShoppingBagIcon } from "lucide-react";
import { use, useState } from "react";

import { CartLineItem } from "@/components/cart/cart-line";
import { useCart, useCartSnapshot, useCartSummary } from "@/components/cart/cart-provider";
import { CartTotals } from "@/components/cart/cart-totals";
import { CouponChips, CouponForm } from "@/components/cart/coupon";
import { useTranslator } from "@/components/shell/locale-provider";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { buttonVariants } from "@/components/ui/button-variants";
import { Disclosure, DisclosureTrigger } from "@/components/ui/disclosure";
import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { Sheet, SheetCloseButton, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { isUpdating, viewCount, viewLines } from "@/lib/cart/browser";
import type { CartSnapshot } from "@/lib/cart/browser";
import type { AddedProduct } from "@/lib/cart/types";
import type { ClientTranslate } from "@/lib/i18n/translate";

/**
 * The cart drawer as the Cart boards draw it (D-087; version A, #546): it opens on Add to cart with
 * the line already in it and Magento's answer replacing it. No notice is drawn: the added line is
 * tinted for a moment and the count updates, and a screen reader hears "Added to cart: …". A refused
 * add keeps the place its line had, as that line with Magento's message and Dismiss, so nothing
 * moves (the CartDrawer-refused boards). Its code is its own chunk, loaded on first use
 * (`cart-provider.tsx`).
 */
export default function CartDrawer() {
  const t = useTranslator();
  const { store, money, categories } = useCart();
  const snapshot = useCartSnapshot();
  const lines = viewLines(snapshot);
  const updating = isUpdating(snapshot);
  const [couponOpen, setCouponOpen] = useState(false);
  // Before the page knows the cart, the count the browser read stands in for Magento's.
  const count = viewCount(snapshot, useCartSummary()?.itemCount ?? null) ?? 0;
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
                tabIndex={-1}
                className="m-0 outline-none list-none px-4 py-0"
              >
                <RefusedLine snapshot={snapshot} t={t} onDismiss={() => store.dismissAdded()} />
                {lines.map((line) => (
                  <CartLineItem key={line.uid || "adding"} line={line} compact />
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
            <div className="flex flex-col gap-3 border-t bg-popover p-4">
              {snapshot.cart && (
                <CartTotals cart={snapshot.cart} updating={updating} money={money} page={false} />
              )}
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
              <Link
                href="/cart"
                prefetch="hover"
                onClick={() => store.setOpen(false)}
                className={textLinkVariants({ className: "text-center" })}
              >
                {t("cart.viewCart")}
              </Link>
            </div>
          </>
        ) : snapshot.cart === null ? (
          // The page has not read the cart and the add failed: not "empty", which it may not be.
          <>
            <div
              data-slot="cart-drawer-unknown"
              className="flex min-h-0 flex-1 flex-col overflow-y-auto"
            >
              <ul
                data-slot="cart-lines"
                tabIndex={-1}
                className="m-0 outline-none list-none px-4 py-0"
              >
                <RefusedLine snapshot={snapshot} t={t} onDismiss={() => store.dismissAdded()} />
              </ul>
            </div>
            <div className="flex flex-col gap-3 border-t bg-popover p-4">
              <Link
                href="/cart"
                prefetch="hover"
                onClick={() => store.setOpen(false)}
                className={textLinkVariants({ className: "text-center" })}
              >
                {t("cart.viewCart")}
              </Link>
            </div>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <Announcement snapshot={snapshot} t={t} />
            {snapshot.added?.ok === false && (
              <ul
                data-slot="cart-lines"
                tabIndex={-1}
                className="m-0 outline-none list-none px-4 py-0"
              >
                <RefusedLine snapshot={snapshot} t={t} onDismiss={() => store.dismissAdded()} />
              </ul>
            )}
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

/**
 * "Added to cart: …" for a screen reader only (#546, version A: nothing is drawn; the line's tint
 * and the count say it to the eye).
 */
function Announcement({ snapshot, t }: { snapshot: CartSnapshot; t: ClientTranslate }) {
  const { added } = snapshot;
  if (!added?.ok) return null;
  return (
    <p role="status" data-slot="cart-announcement" className="sr-only">
      {t("cart.added", { product: productText(added.product) })}
    </p>
  );
}

function productText(product: AddedProduct): string {
  return [product.name, ...product.options.map((option) => option.value)].join(", ");
}

/**
 * A refused add (the CartDrawer-refused boards): the line it was being added as, dimmed, with
 * Magento's message word for word and Dismiss, at the top of the lines where the pending line was.
 */
function RefusedLine({
  snapshot,
  t,
  onDismiss,
}: {
  snapshot: CartSnapshot;
  t: ClientTranslate;
  onDismiss: () => void;
}) {
  const { added } = snapshot;
  if (!added || added.ok) return null;
  const { product } = added;
  return (
    <li
      data-slot="cart-line-refused"
      className="grid grid-cols-[72px_minmax(0,1fr)] gap-3 border-b py-4"
    >
      <div
        aria-hidden="true"
        data-slot="cart-line-image"
        className="aspect-[4/5] w-full bg-muted opacity-50"
      >
        {product.image && (
          <Image
            src={product.image.url}
            alt=""
            width={72}
            height={90}
            sizes="72px"
            className="size-full object-cover"
          />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="font-medium wrap-anywhere text-muted-foreground">{product.name}</span>
        {product.options.length > 0 && (
          <p data-slot="cart-line-options" className="m-0 text-xs text-muted-foreground">
            {product.options.map((option) => `${option.label}: ${option.value}`).join(" · ")}
          </p>
        )}
        {/* Magento's message and Dismiss on one row, so the line is as tall as the one it
            replaces (#546, the owner's redraw of 2026-12-19). */}
        <div className="flex items-center gap-2">
          <p
            role="alert"
            className="m-0 flex min-w-0 flex-1 items-start gap-1.5 text-xs font-medium text-destructive"
          >
            <CircleAlertIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            <span>{t("cart.notAdded", { message: added.message })}</span>
          </p>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("cart.dismissLine", { name: product.name })}
            onClick={(event) => {
              // The button goes with its line: focus moves to the drawer, not to the page behind.
              const drawer = event.currentTarget.closest<HTMLElement>('[data-slot="cart-drawer"]');
              onDismiss();
              drawer?.focus();
            }}
          >
            {t("cart.dismiss")}
          </Button>
        </div>
      </div>
    </li>
  );
}
