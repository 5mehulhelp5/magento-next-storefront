import { accountMetadata } from "@/components/account/account-metadata";
import { AccountPageFrame } from "@/components/account/account-nav";
import { SignedOut } from "@/components/account/signed-out";
import { Hole } from "@/components/shell/hole";
import { WishlistView } from "@/components/wishlist/wishlist-view";
import { translator } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";
import { getStoreConfig } from "@/lib/store/server";
import { readWishlist } from "@/lib/wishlist/read";

// The wishlist (spec 05 section 5, D-165; the AccountPages boards): a request-time hole, never
// cached, with Magento's prices and stock for the customer.

export function generateMetadata() {
  return accountMetadata("accountPages.wishlist");
}

async function CustomerWishlist({ store, locale }: { store: StoreContext; locale: string }) {
  const t = translator(locale);
  const [read, config] = await Promise.all([readWishlist(store), getStoreConfig(store)]);
  if (read.signedOut) return <SignedOut t={t} next="/account/wishlist" />;
  return <WishlistView wishlist={read.value} money={config} t={t} locale={locale} />;
}

export default async function WishlistPage() {
  const store = await storeFromRootParams();
  const locale = await storeLocale(store);
  const t = translator(locale);
  return (
    <AccountPageFrame section="wishlist" crumb={t("accountPages.wishlist")} t={t}>
      <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]">
        {t("accountPages.wishlist")}
      </h1>
      <Hole fallback={<WishlistView wishlist={null} money={null} t={t} locale={locale} />}>
        <CustomerWishlist store={store} locale={locale} />
      </Hole>
    </AccountPageFrame>
  );
}
