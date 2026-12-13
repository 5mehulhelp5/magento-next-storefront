import { accountMetadata } from "@/components/account/account-metadata";
import { AccountPageFrame } from "@/components/account/account-nav";
import { DownloadNotice, DownloadsView } from "@/components/account/downloads-view";
import { SignedOut } from "@/components/account/signed-out";
import { Hole } from "@/components/shell/hole";
import { DownloadNoticeInput } from "@/lib/downloads/input";
import { readPurchasedDownloads } from "@/lib/downloads/read";
import { translator } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// The customer's purchased downloads (spec 05 section 5, D-178; no board of its own: the orders
// page's look). The list is a request-time hole, never cached; `?download=` names why the last
// download gave no file (the route handler's redirect, D-177).

export function generateMetadata() {
  return accountMetadata("accountPages.downloads");
}

async function Downloads({
  store,
  locale,
  searchParams,
}: {
  store: StoreContext;
  locale: string;
  searchParams: PageProps<"/[store]/account/downloads">["searchParams"];
}) {
  const t = translator(locale);
  const [read, query] = await Promise.all([readPurchasedDownloads(store), searchParams]);
  if (read.signedOut) return <SignedOut t={t} next="/account/downloads" />;
  const refusal = DownloadNoticeInput.safeParse(query.download);
  return (
    <>
      {refusal.success && <DownloadNotice refusal={refusal.data} t={t} />}
      <DownloadsView downloads={read.value} t={t} locale={locale} />
    </>
  );
}

export default async function DownloadsPage({
  searchParams,
}: PageProps<"/[store]/account/downloads">) {
  const store = await storeFromRootParams();
  const locale = await storeLocale(store);
  const t = translator(locale);
  return (
    <AccountPageFrame section="downloads" crumb={t("accountPages.downloads")} t={t}>
      <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]">
        {t("accountPages.downloads")}
      </h1>
      <Hole fallback={<DownloadsView downloads={null} t={t} locale={locale} />}>
        <Downloads store={store} locale={locale} searchParams={searchParams} />
      </Hole>
    </AccountPageFrame>
  );
}
