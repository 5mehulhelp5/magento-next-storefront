import { accountMetadata } from "@/components/account/account-metadata";
import { AccountPageFrame } from "@/components/account/account-nav";
import {
  AddressEdit,
  AddressFormHeading,
  AddressFormPlaceholder,
} from "@/components/account/address-edit";
import { Hole } from "@/components/shell/hole";
import { translator } from "@/lib/i18n/messages";
import { getAddressForm } from "@/lib/store/server";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// A new address for the address book (spec 05 section 5; provisional until P6-5).

export function generateMetadata() {
  return accountMetadata("accountPages.newAddressTitle");
}

export default async function NewAddressPage() {
  const store = await storeFromRootParams();
  const t = translator(await storeLocale(store));
  // The store's form settings, cached for the store alone (spec 00 rule 1).
  const placeholder = await getAddressForm(store).catch(() => null);
  return (
    <AccountPageFrame section="addresses" crumb={t("accountPages.addresses")} t={t}>
      <AddressFormHeading title={t("accountPages.newAddressTitle")} />
      <Hole fallback={<AddressFormPlaceholder config={placeholder} />}>
        <AddressEdit store={store} id={null} t={t} />
      </Hole>
    </AccountPageFrame>
  );
}
