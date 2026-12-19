import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CheckoutFallback, CheckoutView } from "@/components/checkout/checkout-view";
import { Hole } from "@/components/shell/hole";
import { readCheckout } from "@/lib/checkout/read";
import { env } from "@/lib/config/env";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import { pageMetadata } from "@/lib/seo/metadata";
import { getAddressForm } from "@/lib/store/server";
import type { AddressFormConfig } from "@/lib/store/types";
import { siteSeo } from "@/lib/seo/site";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// The checkout (spec 06 section 2): its heading is the static shell, and the steps and summary are a
// request-time hole that reads the cookie's quote from Magento, never cached or tagged (spec 00
// rules 1 and 3). Every step's state lives on the quote, so a reload continues where the shopper
// was. The proxy sends a visitor without a cart cookie to /cart, and so does the page for a cart that
// turns out empty or gone.

/**
 * The placeholder's directory: the countries without their regions, but for the store's default
 * country, which its inert form shows, so the regions (most of the data) reach the browser once,
 * with the form.
 */
function placeholderDirectory(config: AddressFormConfig): AddressFormConfig {
  return {
    ...config,
    countries: config.countries.map((country) =>
      country.code === config.defaultCountry ? country : { ...country, regions: [] },
    ),
  };
}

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
  // The cart page draws the empty cart (the Cart boards) and its provider repairs a cookie that
  // names no usable cart (spec 05 section 4.3).
  if (state.kind === "empty") redirect("/cart");
  // The directory's cached read takes the store alone (spec 00 rule 1 keeps the quote out of it).
  const addressForm = await getAddressForm(store);
  return (
    <CheckoutView
      quote={state.quote}
      signedIn={state.signedIn}
      addresses={state.addresses}
      addressForm={addressForm}
      botCheck={env.botCheck}
      money={{ locale, currency: store.currency }}
      t={t}
    />
  );
}

export default async function CheckoutPage() {
  const store = await storeFromRootParams();
  const t = translator(await storeLocale(store));
  // The placeholder draws the guest's form from the directory data; without it, the e-mail alone.
  const addressForm = await getAddressForm(store).then(placeholderDirectory, () => null);
  return (
    <main
      data-template="checkout"
      className="mx-auto flex w-full max-w-360 flex-col gap-6 px-4 pt-6 pb-16 md:px-8"
    >
      <h1 className="heading text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]">
        {t("checkout.pageTitle")}
      </h1>
      <Hole fallback={<CheckoutFallback addressForm={addressForm} t={t} />}>
        <CheckoutContents store={store} t={t} />
      </Hole>
    </main>
  );
}
