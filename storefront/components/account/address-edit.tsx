import { AddressForm } from "@/components/account/address-form";
import { SignedOut } from "@/components/account/signed-out";
import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { readAccountCustomer } from "@/lib/customer/read";
import type { Translate } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { getAddressForm } from "@/lib/store/server";
import type { AddressCountry, AddressFormConfig } from "@/lib/store/types";

// The address form's pages (new and edit): the customer is read first, so the countries' cached read
// never starts before the request's own data (spec 00 rule 1 keeps the customer out of it).

const TITLE = "heading m-0 text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]";

export function AddressFormHeading({ title }: { title: string }) {
  return <h1 className={TITLE}>{title}</h1>;
}

/** A country with no name to show, so the placeholder's select stays blank. */
const blankCountry = (code: string): AddressCountry => ({
  code,
  name: "",
  regionRequired: false,
  postcodeRequired: true,
  regions: [],
});

/**
 * The countries the placeholder's form needs to draw the store's fields, without the directory
 * itself (hundreds of names in every static shell): the store's default country, blank, with its
 * own layout and region field; and a second one when the store allows several, because a store
 * with one country shows no country field.
 */
function placeholderCountries(config: AddressFormConfig | null): AddressCountry[] {
  const countries = config?.countries ?? [];
  const first = countries.find((entry) => entry.code === config?.defaultCountry) ?? countries[0];
  const shown: AddressCountry = {
    ...blankCountry(first?.code ?? ""),
    regionRequired: first?.regionRequired ?? false,
    postcodeRequired: first?.postcodeRequired ?? true,
    regions: first?.regions.slice(0, 1) ?? [],
  };
  return countries.length === 1 ? [shown] : [shown, blankCountry("other")];
}

/**
 * The form itself, empty and inert, while the address and the countries are read: as many street
 * lines, the optional fields and the country's and region's fields the store's form has (its cached
 * settings, `config`), with no country named. Without them, Magento's defaults: two street lines,
 * an optional company and several countries.
 */
export function AddressFormPlaceholder({ config }: { config: AddressFormConfig | null }) {
  const countries = placeholderCountries(config);
  return (
    <AddressForm
      address={null}
      config={{
        countries,
        defaultCountry: null,
        streetLines: config?.streetLines ?? 2,
        telephoneRequired: config?.telephoneRequired ?? true,
        company: config?.company ?? "optional",
        vatId: config?.vatId ?? "hidden",
      }}
      country={countries[0]!.code}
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
