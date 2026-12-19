/** A store's language and currency, from Magento's store configuration (D-036). */
export type StoreConfig = {
  /** BCP 47, for example `en-US`; Magento's `en_US`. */
  readonly locale: string;
  /** ISO 4217; the currency prices are shown in (`default_display_currency_code`). */
  readonly currency: string;
  /** ISO 4217; the currency Magento keeps prices in. */
  readonly baseCurrency: string;
  /** The shop's name for the header: the logo's alt text, else the store view's name; null if neither. */
  readonly name: string | null;
  /** The CMS page shown at `/` (`web/default/cms_home_page`); null when Magento names none. */
  readonly homePage: string | null;
  readonly seo: StoreSeo;
};

/** Magento's page title and description defaults (Content > Design > Configuration > HTML Head). */
export type StoreSeo = {
  /** The title of a page that sets none; null when Magento has none. */
  readonly defaultTitle: string | null;
  /** Written before and after every page's own title, with a space; null when unset. */
  readonly titlePrefix: string | null;
  readonly titleSuffix: string | null;
  /** The description of a page that has none of its own; null when unset. */
  readonly defaultDescription: string | null;
};

/** A country of the address form, with its regions when Magento lists them. */
export type AddressCountry = {
  readonly code: string;
  readonly name: string;
  /** Magento requires a region for addresses in this country (`general/region/state_required`). */
  readonly regionRequired: boolean;
  /** False where Magento lists the country in `general/country/optional_zip_countries`. */
  readonly postcodeRequired: boolean;
  readonly regions: readonly {
    readonly id: number;
    readonly code: string;
    readonly name: string;
  }[];
};

/** The most street lines Magento can be set to take (`customer/address/street_lines`, 1 to 20). */
export const MAX_STREET_LINES = 20;

/** The address form's settings from Magento. */
export type AddressFormConfig = {
  readonly countries: readonly AddressCountry[];
  /** The store's default country, when the store allows it. */
  readonly defaultCountry: string | null;
  /** How many street lines Magento takes. */
  readonly streetLines: number;
  /** Whether Magento requires a phone number (`customer/address/telephone_show`). */
  readonly telephoneRequired: boolean;
  /** The company field: the store's `customer/address/company_show`. */
  readonly company: AddressFieldVisibility;
  /** The VAT number: shown where the store shows it on the storefront, never required. */
  readonly vatId: AddressFieldVisibility;
};

/** Whether the address form shows a field of Magento's optional ones, and requires it. */
export type AddressFieldVisibility = "hidden" | "optional" | "required";
