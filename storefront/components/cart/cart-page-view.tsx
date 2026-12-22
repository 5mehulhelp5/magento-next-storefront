"use client";

import { ShoppingBagIcon, TriangleAlertIcon } from "lucide-react";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import { CartLineItem, CartLinePlaceholder } from "@/components/cart/cart-line";
import { useGoneLineToast } from "@/components/cart/cart-toasts";
import {
  useCart,
  useCartSnapshot,
  useCartSummary,
  useOptionalCartSnapshot,
} from "@/components/cart/cart-provider";
import { CartTotals } from "@/components/cart/cart-totals";
import { CouponChips, CouponForm } from "@/components/cart/coupon";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { isUpdating, viewLines } from "@/lib/cart/browser";
import { readCartLinesInBrowser } from "@/lib/session/cart-lines";
import type { Cart } from "@/lib/cart/types";
import {
  PRODUCT_CARDS,
  ProductCardPlaceholder,
} from "@/components/listing/product-card-placeholder";

/**
 * The cart page as the Cart boards draw it: the lines on the left, the summary with the discount
 * code, totals and Checkout on the right (below on phones). `cart` is the hole's read of Magento's
 * cart; the store takes it in, and every change after it is the actions' answer. When a line needs
 * attention (Magento's message on it), a notice says so and Checkout waits until it is fixed. With no
 * lines it shows `empty`, the server's empty state. `cartKey` and `read` are the read's (`readCart`):
 * a line this browser knew in that cart that the read no longer has raises the cart's toast (#562).
 */
export function CartPageView({
  cart,
  cartKey,
  read,
  empty,
}: {
  cart: Cart;
  cartKey: string | null;
  read: string;
  empty: ReactNode;
}) {
  const t = useTranslator();
  useGoneLineToast(
    cartKey,
    cart.lines.map((line) => line.uid),
    read,
  );
  const { store, money } = useCart();
  // The store's count of answers when this read was first rendered: the read is taken in only if
  // none has arrived since (Back to this page shows it again with its old read).
  const [seen] = useState(() => store.get().answers);
  // Before paint, so the first render already draws the read cart (the server rendered it too).
  useLayoutEffect(() => store.seed(cart, seen), [store, cart, seen]);
  const snapshot = useCartSnapshot();
  const current = snapshot.cart ?? cart;
  const lines = viewLines({ ...snapshot, cart: current });
  const updating = isUpdating(snapshot);
  if (lines.length === 0) return <>{empty}</>;
  // A line Magento marks (its own messages), not one whose last change it refused.
  const attention = lines.some((line) => line.errors.length > 0 && line.failure === null);
  return (
    <div data-slot="cart-page" className="flex flex-wrap items-start gap-x-12 gap-y-8">
      <div className="flex min-w-0 flex-[1_1_640px] flex-col">
        {attention && (
          <div
            role="alert"
            data-slot="cart-attention"
            className="mb-3 flex items-start gap-2 rounded-lg bg-[color-mix(in_oklab,var(--warning)_10%,var(--background))] px-3 py-2.5 text-[13px] leading-[18px] text-warning"
          >
            <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
            <span>{t("cart.attention")}</span>
          </div>
        )}
        <ul
          data-slot="cart-lines"
          tabIndex={-1}
          className="m-0 outline-none list-none border-t p-0"
        >
          {lines.map((line) => (
            <CartLineItem key={line.uid || "adding"} line={line} compact={false} />
          ))}
        </ul>
      </div>
      <aside
        aria-labelledby="cart-summary-title"
        data-slot="cart-summary"
        className="flex min-w-0 flex-[0_1_400px] flex-col gap-3.5 border bg-card p-5"
      >
        <h2 id="cart-summary-title" className="heading m-0 text-lg leading-7">
          {t("cart.summary")}
        </h2>
        <div className="flex flex-col gap-2">
          <CouponForm labelled />
          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            <CouponChips />
          </div>
        </div>
        <CartTotals cart={current} updating={updating} money={money} page />
        {attention || updating ? (
          <button type="button" disabled className={buttonVariants({ size: "lg" })}>
            {t("cart.checkout")}
          </button>
        ) : (
          <Link href="/checkout" prefetch="hover" className={buttonVariants({ size: "lg" })}>
            {t("cart.checkout")}
          </Link>
        )}
        {attention && (
          <p className="m-0 text-xs text-muted-foreground">{t("cart.checkoutBlocked")}</p>
        )}
      </aside>
    </div>
  );
}

/**
 * The cart's hole while Magento reads it (D-113, D-123): as many placeholder lines as the cart has,
 * or the empty cart's box for none. The count is the freshest the page has: the drawer's cart (a
 * cart action's answer), then the badge's summary when it did not fail, then `hint`, the count the
 * browser last wrote (`sf_cart_lines`, read by the server on a full load). Knowing none of them, the
 * page with one line. A summary that failed counts nothing, so it never makes the cart look empty.
 */
export function CartPageFallback({ hint = null }: { hint?: number | null }) {
  const summary = useCartSummary();
  const snapshot = useOptionalCartSnapshot();
  // The browser's own copy of the hint, on a client navigation (the server's is null while the
  // page hydrates, so the static shell and its first render agree).
  const written = useSyncExternalStore(noSubscription, readCartLinesInBrowser, noHint);
  // The lines as the page will draw them (an add on its way included), or Magento's count.
  const lines = snapshot.cart
    ? viewLines(snapshot).length
    : summary && !summary.failed
      ? summary.lineCount
      : (written ?? hint);
  if (lines === 0) return <EmptyCartPlaceholder />;
  return <CartPagePlaceholder lines={lines ?? 1} />;
}

const noSubscription = () => () => {};
const noHint = () => null;

/** How many category chips stand for the menu's top categories in the empty cart (D-123). */
const CHIP_PLACEHOLDERS = 4;

/**
 * The empty cart while the server's view is read: the bordered box with the bag, its words and the
 * menu's categories as placeholder chips, then the "New in" rail of placeholder cards. The footer
 * waits for the cart (`data-footer-waits`, #576), as for the lines below.
 */
export function EmptyCartPlaceholder() {
  const t = useTranslator();
  return (
    <div aria-busy="true" data-footer-waits="" className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-4 border bg-card px-6 py-10">
        <ShoppingBagIcon aria-hidden="true" className="size-6" />
        <h2 className="heading m-0 text-xl">{t("cart.empty")}</h2>
        <p className="m-0 text-muted-foreground">
          {t("cart.signInBefore")}{" "}
          <span className="underline underline-offset-3">{t("cart.signIn")}</span>{" "}
          {t("cart.signInAfter")}
        </p>
        <div aria-hidden="true" className="flex flex-wrap gap-2">
          {Array.from({ length: CHIP_PLACEHOLDERS }, (_, index) => (
            <span key={index} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <Placeholder chars={6} />
            </span>
          ))}
        </div>
      </div>
      <section className="flex flex-col gap-4">
        <h2 className="heading m-0 text-xl">{t("cart.newIn")}</h2>
        <div className={`grid grid-cols-2 md:grid-cols-4 ${PRODUCT_CARDS}`}>
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="min-w-0">
              <ProductCardPlaceholder />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/**
 * The cart page's layout with `lines` placeholder lines, and the summary as it is drawn, its
 * figures placeholders and its controls disabled until the cart arrives. The footer waits for the
 * cart (`data-footer-waits`, #576): the static shell's one line cannot know the cart's height.
 */
export function CartPagePlaceholder({ lines }: { lines: number }) {
  const t = useTranslator();
  const { money } = useCart();
  return (
    <div
      aria-busy="true"
      data-footer-waits=""
      data-slot="cart-page"
      className="flex flex-wrap items-start gap-x-12 gap-y-8"
    >
      <div className="flex min-w-0 flex-[1_1_640px] flex-col">
        <ul data-slot="cart-lines" className="m-0 list-none border-t p-0">
          {Array.from({ length: lines }, (_, index) => (
            <CartLinePlaceholder key={index} />
          ))}
        </ul>
      </div>
      <aside
        aria-labelledby="cart-summary-title"
        data-slot="cart-summary"
        className="flex min-w-0 flex-[0_1_400px] flex-col gap-3.5 border bg-card p-5"
      >
        <h2 id="cart-summary-title" className="heading m-0 text-lg leading-7">
          {t("cart.summary")}
        </h2>
        <fieldset disabled className="contents">
          <div className="flex flex-col gap-2">
            <CouponForm labelled />
          </div>
        </fieldset>
        <CartTotals cart={null} updating={false} money={money} page />
        <button type="button" disabled className={buttonVariants({ size: "lg" })}>
          {t("cart.checkout")}
        </button>
      </aside>
    </div>
  );
}
