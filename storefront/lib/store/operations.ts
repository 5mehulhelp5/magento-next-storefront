import "server-only";

import { graphql } from "@/lib/graphql/gql";
import { magento } from "@/lib/magento/magento";
import type { StoreContext } from "@/lib/store/request";
import { toStoreConfig } from "@/lib/store/config";
import { MAX_STREET_LINES } from "@/lib/store/types";
import type {
  AddressCountry,
  AddressFieldVisibility,
  AddressFormConfig,
  StoreConfig,
} from "@/lib/store/types";

const STORE_CONFIG_DOCUMENT = graphql(`
  query StoreConfig {
    storeConfig {
      locale
      base_currency_code
      default_display_currency_code
      logo_alt
      store_name
      default_title
      default_description
      title_prefix
      title_suffix
      cms_home_page
    }
  }
`);

export async function fetchStoreConfig(store: StoreContext): Promise<StoreConfig> {
  const { data } = await magento(STORE_CONFIG_DOCUMENT, {}, { store, method: "GET" });
  return toStoreConfig(data, store.currency);
}

const ADDRESS_FORM_DOCUMENT = graphql(`
  query AddressForm {
    storeConfig {
      default_country
      locale
      countries_with_required_region
      optional_zip_countries
      storefront_address_fields {
        company
        vat_id
      }
    }
    countries {
      id
      full_name_locale
      available_regions {
        id
        code
        name
      }
    }
    customAttributeMetadataV2(
      attributes: [
        { attribute_code: "street", entity_type: "customer_address" }
        { attribute_code: "telephone", entity_type: "customer_address" }
      ]
    ) {
      items {
        code
        is_required
        ... on CustomerAttributeMetadata {
          multiline_count
        }
      }
    }
  }
`);

/**
 * The address form's settings (spec 06 section 3): the countries the store allows, with their
 * regions, by name in the store's locale; whether each requires a region and a postcode
 * (`general/region/state_required`, `general/country/optional_zip_countries`); the store's default
 * country; how many street lines Magento takes (`customer/address/street_lines`); and whether the
 * phone is required (`customer/address/telephone_show`).
 */
export async function fetchAddressForm(store: StoreContext): Promise<AddressFormConfig> {
  const { data } = await magento(ADDRESS_FORM_DOCUMENT, {}, { store, method: "GET" });
  const locale = (data.storeConfig?.locale ?? "en_US").replace("_", "-");
  const regionRequired = codes(data.storeConfig?.countries_with_required_region);
  const postcodeOptional = codes(data.storeConfig?.optional_zip_countries);
  const countries = (data.countries ?? [])
    .flatMap((country): AddressCountry[] =>
      country?.id
        ? [
            {
              code: country.id,
              name: country.full_name_locale || country.id,
              regionRequired: regionRequired.has(country.id),
              postcodeRequired: !postcodeOptional.has(country.id),
              regions: (country.available_regions ?? []).flatMap((region) =>
                region && typeof region.id === "number" && region.name
                  ? [{ id: region.id, code: region.code ?? "", name: region.name }]
                  : [],
              ),
            },
          ]
        : [],
    )
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const items = data.customAttributeMetadataV2?.items ?? [];
  const street = items.find((item) => item?.code === "street");
  const telephone = items.find((item) => item?.code === "telephone");
  const lines = street && "multiline_count" in street ? (street.multiline_count ?? 0) : 0;
  const defaultCountry = data.storeConfig?.default_country ?? null;
  return {
    countries,
    defaultCountry: countries.some((country) => country.code === defaultCountry)
      ? defaultCountry
      : null,
    streetLines: Math.min(Math.max(lines, 1), MAX_STREET_LINES),
    telephoneRequired: telephone?.is_required ?? true,
    company: visibility(data.storeConfig?.storefront_address_fields?.company),
    vatId: visibility(data.storeConfig?.storefront_address_fields?.vat_id),
  };
}

/** A field's visibility from `Shubo_HeadlessGraphQl`; hidden when Magento answers none. */
function visibility(value: string | null | undefined): AddressFieldVisibility {
  return value === "REQUIRED" ? "required" : value === "OPTIONAL" ? "optional" : "hidden";
}

/** A comma-separated list of country codes from Magento's configuration. */
function codes(list: string | null | undefined): ReadonlySet<string> {
  return new Set(
    (list ?? "")
      .split(",")
      .map((code) => code.trim())
      .filter(Boolean),
  );
}
