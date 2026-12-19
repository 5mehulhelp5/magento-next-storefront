import type { AddressFormConfig } from "@/lib/store/types";

// Magento's directory data as local Magento answers it for the countries the unit tests use: the
// United States with a required state and a required ZIP code, Germany with optional regions, and
// the United Kingdom, whose postcode is optional and which has no regions.
export const ADDRESS_FORM: AddressFormConfig = {
  countries: [
    {
      code: "DE",
      name: "Germany",
      regionRequired: false,
      postcodeRequired: true,
      regions: [{ id: 82, code: "BER", name: "Berlin" }],
    },
    {
      code: "GB",
      name: "United Kingdom",
      regionRequired: false,
      postcodeRequired: false,
      regions: [],
    },
    {
      code: "US",
      name: "United States",
      regionRequired: true,
      postcodeRequired: true,
      regions: [
        { id: 12, code: "CA", name: "California" },
        { id: 49, code: "OR", name: "Oregon" },
      ],
    },
  ],
  defaultCountry: "US",
  streetLines: 2,
  telephoneRequired: true,
  company: "optional",
  vatId: "hidden",
};
