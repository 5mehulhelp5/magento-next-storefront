import type { Metadata } from "next";
import { Suspense } from "react";

import { CartPageFallback, CartPageView } from "@/components/cart/cart-page-view";
import { EmptyCart } from "@/components/cart/empty-cart";
import { ReorderToast } from "@/components/cart/cart-toasts";
import { Hole } from "@/components/shell/hole";
import { readCart } from "@/lib/cart/read";
import { readCartLinesHint } from "@/lib/session/cookies";
import { translator } from "@/lib/i18n/messages";
import { pageMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// The cart page (spec 05, section 4.1): its heading is the static shell, and the cart is a
// request-time hole that reads the cookie's cart from Magento. It is never cached or tagged
// (spec 00 rules 1 and 3). A cookie that names no usable cart shows the empty cart, and the
// provider's repair clears the cookie (spec 05, section 4.3).

/** The cart is private: `noindex`, no canonical URL. */
export async function generateMetadata(): Promise<Metadata> {
  const site = await siteSeo(await storeFromRootParams());
  return pageMetadata(site, {
    title: translator(site.locale)("cart.pageTitle"),
    description: "",
    path: null,
    noindex: true,
  });
}

async function CartContents({ store }: { store: StoreContext }) {
  const { cart, cartKey, read } = await readCart(store);
  return (
    <CartPageView cart={cart} cartKey={cartKey} read={read} empty={<EmptyCart store={store} />} />
  );
}

/**
 * The request's first part: the line count the browser last wrote (no Magento call), so the
 * placeholder streamed right after the static shell draws the cart's own lines, or the empty cart,
 * while Magento reads the cart (D-123).
 */
async function HintedCart({ store }: { store: StoreContext }) {
  const hint = await readCartLinesHint();
  return (
    <Suspense fallback={<CartPageFallback hint={hint} />}>
      <CartContents store={store} />
    </Suspense>
  );
}

async function Reordered({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <ReorderToast partial={(await searchParams).reorder === "partial"} />;
}

export default async function CartPage({ searchParams }: PageProps<"/[store]/cart">) {
  const store = await storeFromRootParams();
  const t = translator(await storeLocale(store));
  return (
    <main
      data-template="cart"
      className="mx-auto flex w-full max-w-360 flex-col gap-6 px-4 pt-8 pb-16 md:px-8"
    >
      <h1 className="heading text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]">
        {t("cart.pageTitle")}
      </h1>
      {/* After a reorder that left items out (P5-4, #579): a toast, so nothing in the cart moves. Read
          from the address, so in a hole that draws nothing. */}
      <Suspense fallback={null}>
        <Reordered searchParams={searchParams} />
      </Suspense>
      <Hole fallback={<CartPageFallback />}>
        <HintedCart store={store} />
      </Hole>
    </main>
  );
}
