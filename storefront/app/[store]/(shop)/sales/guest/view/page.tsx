import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Notice } from "@/components/account/form-parts";
import { GuestOrderLookup } from "@/components/account/guest-order-lookup";
import { OrderView } from "@/components/account/order-view";
import { Hole } from "@/components/shell/hole";
import { ORDER_NUMBER } from "@/lib/customer/limits";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import { readGuestOrderView } from "@/lib/order/read";
import { pageMetadata } from "@/lib/seo/metadata";
import { readCanceledOrder } from "@/lib/session/outcome";
import { siteSeo } from "@/lib/seo/site";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// "Find a guest order" (spec 05 section 3; the Account-lookup boards), at Magento's own path, which
// its e-mails link to. `?order=<number>` shows that order while `sf_guest_order` holds it (set by
// the lookup or by placing the order): the account's order detail without the account menu.
// Otherwise the lookup form. `?cancel=` is what a guest's cancellation ended in: `requested` (the
// request's e-mail is on its way), and the e-mail link's outcomes from its route handler (`done`,
// said only with the handler's sealed `proof` of the canceled order's number; `refused`; `failed`). Read at request time inside the hole, never cached (spec 00
// rule 1). The cancellation link itself never reaches this page: the proxy sends it to
// `sales/guest/cancel`.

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

/** What the page says of a cancellation link's outcome; `done` only with the handler's proof. */
async function cancelNotice(
  query: Awaited<GuestOrderPageProps["searchParams"]>,
  t: Translate,
): Promise<ReactNode> {
  const cancel = single(query.cancel);
  if (cancel === "refused") return <Notice tone="error">{t("account.guestCancelRefused")}</Notice>;
  if (cancel === "failed") return <Notice tone="error">{t("account.guestCancelFailed")}</Notice>;
  const proof = single(query.proof);
  const number = cancel === "done" && proof ? await readCanceledOrder(proof) : null;
  return number ? <Notice tone="success">{t("account.guestCancelDone", { number })}</Notice> : null;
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
  const notice = await cancelNotice(query, t);
  if (!order) return <GuestOrderLookup notice={notice} />;
  return (
    <div data-slot="guest-order" className="flex flex-col gap-6">
      {single(query.cancel) === "requested" ? (
        <Notice tone="success">{t("account.guestCancelRequested")}</Notice>
      ) : (
        notice
      )}
      <OrderView order={order} t={t} locale={locale} guest />
    </div>
  );
}

export default async function GuestOrderPage({ searchParams }: GuestOrderPageProps) {
  const store = await storeFromRootParams();
  const locale = await storeLocale(store);
  return (
    <main data-template="guest-order" className={MAIN}>
      <Hole fallback={<GuestOrderLookup />}>
        <GuestOrder store={store} locale={locale} searchParams={searchParams} />
      </Hole>
    </main>
  );
}
