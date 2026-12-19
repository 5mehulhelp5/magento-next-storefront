import { accountMetadata } from "@/components/account/account-metadata";
import { AccountPageFrame } from "@/components/account/account-nav";
import {
  AddressEdit,
  AddressFormHeading,
  AddressFormPlaceholder,
} from "@/components/account/address-edit";
import { Hole } from "@/components/shell/hole";
import { PLACEHOLDER_PARAM } from "@/components/shell/static-params";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { getAddressForm } from "@/lib/store/server";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// An address of the address book, edited (spec 05 section 5; provisional until P6-5). The ID is
// the URL's; the address is found in the customer's own book, so another customer's ID finds
// nothing. The static shell is prerendered for the placeholder alone.

type EditPageProps = PageProps<"/[store]/account/addresses/[id]">;

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_PARAM }];
}

export function generateMetadata() {
  return accountMetadata("accountPages.editAddressTitle");
}

async function Edit({
  store,
  params,
  t,
}: {
  store: StoreContext;
  params: EditPageProps["params"];
  t: Translate;
}) {
  const { id } = await params;
  const number = /^[1-9]\d{0,9}$/.test(id) ? Number(id) : 0;
  return <AddressEdit store={store} id={number} t={t} />;
}

export default async function EditAddressPage({ params }: EditPageProps) {
  const store = await storeFromRootParams();
  const t = translator(await storeLocale(store));
  // The store's form settings, cached for the store alone (spec 00 rule 1).
  const placeholder = await getAddressForm(store).catch(() => null);
  return (
    <AccountPageFrame section="addresses" crumb={t("accountPages.addresses")} t={t}>
      <AddressFormHeading title={t("accountPages.editAddressTitle")} />
      <Hole fallback={<AddressFormPlaceholder config={placeholder} />}>
        <Edit store={store} params={params} t={t} />
      </Hole>
    </AccountPageFrame>
  );
}
