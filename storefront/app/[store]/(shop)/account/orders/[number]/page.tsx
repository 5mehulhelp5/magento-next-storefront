import { Suspense } from "react";

import { accountMetadata } from "@/components/account/account-metadata";
import { AccountPageFrame } from "@/components/account/account-nav";
import { OrderMissing, OrderView } from "@/components/account/order-view";
import { SignedOut } from "@/components/account/signed-out";
import { Hole } from "@/components/shell/hole";
import { PLACEHOLDER_PARAM } from "@/components/shell/static-params";
import { Placeholder } from "@/components/ui/placeholder";
import { readOrder } from "@/lib/customer/read";
import { ORDER_NUMBER } from "@/lib/customer/limits";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// One of the customer's orders (spec 05 section 5; the AccountPages boards). The number is the
// URL's; the order is read at request time with the customer's token, so another customer's number
// finds nothing. The static shell is prerendered for the placeholder alone. `?cancel=` is the page
// loaded again after a cancellation request (#401), read in the hole only.

type OrderPageProps = PageProps<"/[store]/account/orders/[number]">;

export function generateStaticParams() {
  return [{ number: PLACEHOLDER_PARAM }];
}

export function generateMetadata() {
  return accountMetadata("accountPages.orderTitle");
}

/** The URL's order number, or null for one Magento could not have issued. */
async function numberOf(params: OrderPageProps["params"]): Promise<string | null> {
  const { number } = await params;
  return number !== PLACEHOLDER_PARAM && ORDER_NUMBER.test(number) ? number : null;
}

async function Crumb({ params, t }: { params: OrderPageProps["params"]; t: Translate }) {
  const number = await numberOf(params);
  return number ? t("accountPages.orderCrumb", { number }) : t("accountPages.orderTitle");
}

async function Order({
  store,
  locale,
  params,
  searchParams,
}: {
  store: StoreContext;
  locale: string;
  params: OrderPageProps["params"];
  searchParams: OrderPageProps["searchParams"];
}) {
  const t = translator(locale);
  const number = await numberOf(params);
  if (!number) return <OrderMissing t={t} />;
  const read = await readOrder(store, number);
  if (read.signedOut) return <SignedOut t={t} next={`/account/orders/${number}`} />;
  // `?cancel=sent|unknown`: the page loaded again after a cancellation request (`cancelOrder`).
  const { cancel: param } = await searchParams;
  const cancel = param === "sent" || param === "unknown" ? param : null;
  return read.value ? (
    <OrderView order={read.value} t={t} locale={locale} cancel={cancel} />
  ) : (
    <OrderMissing t={t} />
  );
}

export default async function OrderPage({ params, searchParams }: OrderPageProps) {
  const store = await storeFromRootParams();
  const locale = await storeLocale(store);
  const t = translator(locale);
  return (
    <AccountPageFrame
      section="orders"
      crumb={
        <Suspense fallback={<Placeholder chars={15} />}>
          <Crumb params={params} t={t} />
        </Suspense>
      }
      t={t}
    >
      <Hole fallback={<OrderView order={null} t={t} locale={locale} />}>
        <Order store={store} locale={locale} params={params} searchParams={searchParams} />
      </Hole>
    </AccountPageFrame>
  );
}
