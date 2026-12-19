import { AddressForm } from "@/components/account/address-form";
import { SignedOut } from "@/components/account/signed-out";
import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { readAccountCustomer } from "@/lib/customer/read";
import type { Translate } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { getAddressForm } from "@/lib/store/server";
import type { AddressFormConfig } from "@/lib/store/types";

// The address form's pages (new and edit): the customer is read first, so the countries' cached read
// never starts before the request's own data (spec 00 rule 1 keeps the customer out of it).

const TITLE = "heading m-0 text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]";

export function AddressFormHeading({ title }: { title: string }) {
  return <h1 className={TITLE}>{title}</h1>;
}

const NO_COUNTRY = {
  code: "",
  name: "",
  regionRequired: false,
  postcodeRequired: true,
  regions: [],
} as const;

/**
 * The form itself, empty and inert, while the address and the countries are read: as many street
 * lines and the optional fields the store's form has (its cached settings, `config`), with no
 * country chosen. Without them, Magento's defaults: two street lines and an optional company.
 */
export function AddressFormPlaceholder({ config }: { config: AddressFormConfig | null }) {
  return (
    <AddressForm
      address={null}
      config={{
        countries: [NO_COUNTRY],
        defaultCountry: null,
        streetLines: config?.streetLines ?? 2,
        telephoneRequired: config?.telephoneRequired ?? true,
        company: config?.company ?? "optional",
        vatId: config?.vatId ?? "hidden",
      }}
      country=""
      waiting
    />
  );
}

export async function AddressEdit({
  store,
  id,
  t,
}: {
  store: StoreContext;
  /** The address's ID, or null for a new one. */
  id: number | null;
  t: Translate;
}) {
  const read = await readAccountCustomer(store);
  const next = id === null ? "/account/addresses/new" : `/account/addresses/${id}`;
  if (read.signedOut) return <SignedOut t={t} next={next} />;
  const address =
    id === null ? null : (read.value.addresses.find((entry) => entry.id === id) ?? null);
  if (id !== null && !address) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="m-0">{t("accountPages.addressMissing")}</p>
        <Link href="/account/addresses" prefetch="hover" className={textLinkVariants()}>
          {t("accountPages.backToAddresses")}
        </Link>
      </div>
    );
  }
  const config = await getAddressForm(store);
  // A new address starts in the customer's shipping country, else the store's (Magento's default).
  const defaultAddress = read.value.addresses.find((entry) => entry.defaultShipping);
  const country =
    defaultAddress?.countryCode ?? config.defaultCountry ?? config.countries[0]?.code ?? "";
  // Keyed by the address, so a page kept mounted shows what was saved since, not its old values.
  return (
    <AddressForm
      key={address ? JSON.stringify(address) : "new"}
      address={address}
      config={config}
      country={country}
    />
  );
}
