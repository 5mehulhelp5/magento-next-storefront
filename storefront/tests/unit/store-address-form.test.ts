import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The address form's settings as `fetchAddressForm` reads them from Magento (spec 06 section 3):
// the countries' rules from core GraphQL, and the company's and VAT number's visibility from
// `Shubo_HeadlessGraphQl`'s `storefront_address_fields`, against a stubbed Magento (fetch).

const { fetchAddressForm } = await import("@/lib/store/operations");
const { storeFromCode } = await import("@/lib/store/request");

function answer(fields: unknown) {
  return {
    data: {
      storeConfig: {
        default_country: "US",
        locale: "en_US",
        countries_with_required_region: "US",
        optional_zip_countries: "GB",
        storefront_address_fields: fields,
      },
      countries: [
        { id: "US", full_name_locale: "United States", available_regions: [] },
        { id: "GB", full_name_locale: "United Kingdom", available_regions: null },
      ],
      customAttributeMetadataV2: {
        items: [
          { code: "street", is_required: true, multiline_count: 3 },
          { code: "telephone", is_required: false, multiline_count: 0 },
        ],
      },
    },
  };
}

let response: unknown;

beforeEach(() => {
  vi.stubEnv("VERCEL_TARGET_ENV", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("CI", undefined);
  vi.stubEnv("STOREFRONT_ORIGIN", "http://shop.test:3000");
  vi.stubEnv("STORE_CURRENCY", "USD");
  vi.stubEnv("SESSION_SEAL_SECRET", "s".repeat(40));
  vi.stubEnv("MAGENTO_GRAPHQL_URL", "http://api.shop.test:8180/graphql");
  vi.stubEnv("MAGENTO_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("MAGENTO_MEDIA_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("ORIGIN_SECRET", "a".repeat(64));
  vi.stubEnv("REDIS_URL", "redis://127.0.0.1:6380");
  vi.stubGlobal("fetch", async () => Response.json(response));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("fetchAddressForm", () => {
  const store = storeFromCode("default");

  it("reads the countries' rules, the street lines and the phone from Magento", async () => {
    response = answer({ company: "OPTIONAL", vat_id: "HIDDEN" });
    await expect(fetchAddressForm(store)).resolves.toEqual({
      countries: [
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
          regions: [],
        },
      ],
      defaultCountry: "US",
      streetLines: 3,
      telephoneRequired: false,
      company: "optional",
      vatId: "hidden",
    });
  });

  it.each([
    [{ company: "REQUIRED", vat_id: "OPTIONAL" }, "required", "optional"],
    [{ company: "HIDDEN", vat_id: "REQUIRED" }, "hidden", "required"],
    [null, "hidden", "hidden"],
  ])("maps storefront_address_fields %j", async (fields, company, vatId) => {
    response = answer(fields);
    await expect(fetchAddressForm(store)).resolves.toMatchObject({ company, vatId });
  });
});
