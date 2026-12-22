import type { Metadata } from "next";

import {
  GuestCancellation,
  GuestCancellationFallback,
} from "@/components/account/guest-cancellation";
import { Hole } from "@/components/shell/hole";
import { translator } from "@/lib/i18n/messages";
import { readGuestCancellation } from "@/lib/order/read";
import { pageMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams } from "@/lib/store/root";

// A guest's cancellation (spec 05 section 3, D-208; the Account-cancel boards): the page Magento's
// e-mailed link opens. Magento builds the link as
// `/sales/guest/view/?order_id=…&confirmation_key=…&orderRef=…&action=cancel`; the proxy sends a
// `/sales/guest/view` with `action=cancel` here, and the browser keeps the link's address. Opening
// it, by the guest or by a mail scanner, only reads the order (at request time inside the hole,
// never cached, spec 00 rule 1): only the page's button cancels, through a Server Action.

type GuestCancelPageProps = PageProps<"/[store]/sales/guest/cancel">;

export async function generateMetadata(): Promise<Metadata> {
  const site = await siteSeo(await storeFromRootParams());
  return pageMetadata(site, {
    title: translator(site.locale)("account.guestCancelPageTitle"),
    description: "",
    path: null,
    noindex: true,
  });
}

async function Cancellation({
  store,
  searchParams,
}: {
  store: StoreContext;
  searchParams: GuestCancelPageProps["searchParams"];
}) {
  return <GuestCancellation read={await readGuestCancellation(store, await searchParams)} />;
}

export default async function GuestCancelPage({ searchParams }: GuestCancelPageProps) {
  const store = await storeFromRootParams();
  return (
    <main
      data-template="guest-cancel"
      className="mx-auto flex w-full max-w-360 flex-col gap-6 px-4 pt-8 pb-16 md:px-8"
    >
      <Hole fallback={<GuestCancellationFallback />}>
        <Cancellation store={store} searchParams={searchParams} />
      </Hole>
    </main>
  );
}
