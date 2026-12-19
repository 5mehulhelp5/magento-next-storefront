// How the address form lays out a country's locality (spec 06 section 3): the order of city,
// region and postcode, and their names. United States addresses read city, state, ZIP code (the
// Checkout boards); every other country postcode, city, region (the account's address form board).
// A market pack's address profile may replace a country's layout; the form and the action stay.

export type LocalityField = "city" | "region" | "postcode";

export type AddressLayout = {
  readonly locality: readonly LocalityField[];
  /** The postcode's and region's names: "ZIP code" and "State", or "Postcode" and "State or region". */
  readonly names: "us" | "default";
};

export function addressLayout(countryCode: string): AddressLayout {
  return countryCode === "US"
    ? { locality: ["city", "region", "postcode"], names: "us" }
    : { locality: ["postcode", "city", "region"], names: "default" };
}
