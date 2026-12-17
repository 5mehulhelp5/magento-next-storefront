import type { Metadata } from "next";

import { CheckoutFallback, CheckoutView } from "@/components/checkout/checkout-view";
import { EmptyCart } from "@/components/cart/empty-cart";
import { CartRepair } from "@/components/checkout/cart-repair";
import { Hole } from "@/components/shell/hole";
import { readCheckout } from "@/lib/checkout/read";
import { env } from "@/lib/config/env";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import { pageMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// The checkout (spec 06 section 2): its heading is the static shell, and the steps and summary are a
// request-time hole that reads the cookie's quote from Magento, never cached or tagged (spec 00
// rules 1 and 3). Every step's state lives on the quote, so a reload continues where the shopper
// was. The proxy sends a visitor without a cart cookie to /cart; a cart that turns out empty or gone
// shows the empty cart in place of the steps.

/** The checkout is private: `noindex`, no canonical URL. */
export async function generateMetadata(): Promise<Metadata> {
  const site = await siteSeo(await storeFromRootParams());
  return pageMetadata(site, {
    title: translator(site.locale)("checkout.pageTitle"),
    description: "",
    path: null,
    noindex: true,
  });
}

async function CheckoutContents({ store, t }: { store: StoreContext; t: Translate }) {
  const [state, locale] = await Promise.all([readCheckout(store), storeLocale(store)]);
  if (state.kind === "empty") {
    return (
      <>
        {state.repair && <CartRepair />}
        <EmptyCart store={store} />
      </>
    );
  }
  return (
    <CheckoutView
      quote={state.quote}
      signedIn={state.signedIn}
      botCheck={env.botCheck}
      money={{ locale, currency: store.currency }}
      t={t}
    />
  );
}

export default async function CheckoutPage() {
  const store = await storeFromRootParams();
  const t = translator(await storeLocale(store));
  return (
    <main
      data-template="checkout"
      className="mx-auto flex w-full max-w-360 flex-col gap-6 px-4 pt-6 pb-16 md:px-8"
    >
      <h1 className="heading text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]">
        {t("checkout.pageTitle")}
      </h1>
      <Hole fallback={<CheckoutFallback t={t} />}>
        <CheckoutContents store={store} t={t} />
      </Hole>
    </main>
  );
}
