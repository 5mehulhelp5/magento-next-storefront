import type { AccountAddress, OrderAddress } from "@/lib/customer/types";

// An address as the account pages write it: the name, the company, the street lines, the city line
// in the country's order, and the country's name in the store's locale.

/** Countries whose city line is "City, ST 12345". */
const CITY_REGION_POSTCODE = new Set(["US", "CA", "AU"]);

/** Countries whose city line is "12345 City". */
const POSTCODE_CITY = new Set([
  "AT",
  "BE",
  "CH",
  "CZ",
  "DE",
  "DK",
  "ES",
  "FI",
  "FR",
  "GE",
  "GR",
  "HU",
  "IS",
  "IT",
  "LU",
  "NL",
  "NO",
  "PL",
  "PT",
  "SE",
  "SK",
]);

function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function cityLine(
  city: string,
  region: string | null,
  postcode: string | null,
  country: string,
): string {
  const code = postcode ?? "";
  if (CITY_REGION_POSTCODE.has(country)) {
    return [region ? `${city}, ${region}` : city, code].filter(Boolean).join(" ");
  }
  if (POSTCODE_CITY.has(country)) return [code, city].filter(Boolean).join(" ");
  return [city, code].filter(Boolean).join(", ");
}

export type Lines = {
  firstName: string;
  lastName: string;
  company: string | null;
  street: readonly string[];
  city: string;
  region: string | null;
  postcode: string | null;
  countryCode: string | null;
};

function lines(address: Lines, locale: string): string[] {
  const country = address.countryCode ?? "";
  return [
    `${address.firstName} ${address.lastName}`.trim(),
    address.company ?? "",
    ...address.street,
    cityLine(address.city, address.region, address.postcode, country),
    country ? countryName(country, locale) : "",
  ].filter(Boolean);
}

/**
 * An address on one line, as a done checkout step shows it: the name, the street, the city line and
 * the country, joined by commas.
 */
export function addressOnOneLine(address: Lines, locale: string): string {
  return lines({ ...address, company: null }, locale).join(", ");
}

/**
 * A saved address in a choice: the name, the street lines, then the city line and the country on
 * one line, each on its own line (`\n`).
 */
export function addressInLines(address: Lines, locale: string): string {
  const country = address.countryCode ?? "";
  const city = cityLine(address.city, address.region, address.postcode, country);
  return [
    `${address.firstName} ${address.lastName}`.trim(),
    address.company ?? "",
    ...address.street,
    [city, country ? countryName(country, locale) : ""].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join("\n");
}

/** An address book entry, one line per element; its region by code where it has one. */
export function addressLines(address: AccountAddress, locale: string): string[] {
  return lines(
    { ...address, region: address.region?.code || address.region?.name || null },
    locale,
  );
}

/** An order's address; Magento keeps its region by name. */
export function orderAddressLines(address: OrderAddress, locale: string): string[] {
  return lines(address, locale);
}

/** The name an address is known by in a button's label. */
export function addressName(address: AccountAddress): string {
  return [address.street[0], address.city].filter(Boolean).join(", ");
}
