import type { Metadata } from "next";

import { Notice } from "@/components/account/form-parts";
import { GuestOrderLookup } from "@/components/account/guest-order-lookup";
import { OrderView } from "@/components/account/order-view";
import { Hole } from "@/components/shell/hole";
import { ORDER_NUMBER } from "@/lib/customer/limits";
import { translator } from "@/lib/i18n/messages";
import { readGuestOrderView } from "@/lib/order/read";
import { pageMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// "Find a guest order" (spec 05 section 3; the Account-lookup boards), at Magento's own path, which
// its e-mails link to. `?order=<number>` shows that order while `sf_guest_order` holds it (set by
// the lookup or by placing the order): the account's order detail without the account menu.
// Otherwise the lookup form. Read at request time inside the hole, never cached (spec 00 rule 1).
// `&cancel=requested` is the page loaded again after "Request cancellation": Magento e-mailed the
// link, which opens `../cancel/page.tsx`.

type GuestOrderPageProps = PageProps<"/[store]/sales/guest/view">;

const MAIN = "mx-auto flex w-full max-w-360 flex-col gap-6 px-4 pt-8 pb-16 md:px-8";

export async function generateMetadata(): Promise<Metadata> {
  const site = await siteSeo(await storeFromRootParams());
  return pageMetadata(site, {
    title: translator(site.locale)("account.findGuestOrder"),
    description: "",
    path: null,
    noindex: true,
  });
}

function single(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

async function GuestOrder({
  store,
  locale,
  searchParams,
}: {
  store: StoreContext;
  locale: string;
  searchParams: GuestOrderPageProps["searchParams"];
}) {
  const t = translator(locale);
  const query = await searchParams;
  const number = single(query.order);
  const order =
    number && ORDER_NUMBER.test(number) ? await readGuestOrderView(store, number) : null;
  if (!order) return <GuestOrderLookup />;
  return (
    <>
      {query.cancel === "requested" && order.canCancel && (
        <Notice tone="success">{t("account.guestCancelRequested")}</Notice>
      )}
      <OrderView order={order} t={t} locale={locale} guest />
    </>
  );
}

export default async function GuestOrderPage({ searchParams }: GuestOrderPageProps) {
  const store = await storeFromRootParams();
  const locale = await storeLocale(store);
  return (
    <main data-template="guest-order" className={MAIN}>
      <Hole fallback={<GuestOrderLookup waiting />}>
        <GuestOrder store={store} locale={locale} searchParams={searchParams} />
      </Hole>
    </main>
  );
}
