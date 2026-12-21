import type { Metadata } from "next";

import { ConfirmationNumberOnly, ConfirmationView } from "@/components/checkout/confirmation-view";
import { Hole } from "@/components/shell/hole";
import { PLACEHOLDER_PARAM } from "@/components/shell/static-params";
import { ORDER_NUMBER } from "@/lib/customer/limits";
import { translator } from "@/lib/i18n/messages";
import { readConfirmation } from "@/lib/order/read";
import { pageMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// The order confirmation (spec 06 section 7; the Confirmation boards): the placement's redirect
// target. The URL's number only says which order to show: the order is read at request time with
// what the visitor's cookies hold, a guest's order token (`sf_guest_order`, 30 minutes) for that
// number or the customer's session, so another visitor's number shows nothing but itself. Never
// cached (spec 00 rule 1); the static shell is prerendered for the placeholder alone.

type ConfirmationPageProps = PageProps<"/[store]/checkout/confirmation/[number]">;

export function generateStaticParams() {
  return [{ number: PLACEHOLDER_PARAM }];
}

export async function generateMetadata(): Promise<Metadata> {
  const site = await siteSeo(await storeFromRootParams());
  return pageMetadata(site, {
    title: translator(site.locale)("checkout.confirmationTitle"),
    description: "",
    path: null,
    noindex: true,
  });
}

async function Confirmation({
  store,
  locale,
  params,
}: {
  store: StoreContext;
  locale: string;
  params: ConfirmationPageProps["params"];
}) {
  const t = translator(locale);
  const { number: param } = await params;
  // A number Magento could not have issued is never sent to it.
  const number = param !== PLACEHOLDER_PARAM && ORDER_NUMBER.test(param) ? param : null;
  if (!number) return <ConfirmationNumberOnly number={null} t={t} />;
  const read = await readConfirmation(store, number);
  return read.kind === "order" ? (
    <ConfirmationView order={read.order} t={t} locale={locale} />
  ) : (
    <ConfirmationNumberOnly number={number} t={t} />
  );
}

export default async function ConfirmationPage({ params }: ConfirmationPageProps) {
  const store = await storeFromRootParams();
  const locale = await storeLocale(store);
  const t = translator(locale);
  return (
    <main
      data-template="confirmation"
      className="mx-auto flex w-full max-w-240 flex-col px-4 pt-10 pb-16 md:px-8"
    >
      <Hole fallback={<ConfirmationView order={null} t={t} locale={locale} />}>
        <Confirmation store={store} locale={locale} params={params} />
      </Hole>
    </main>
  );
}
