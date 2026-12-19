import {
  ADDRESS_LINE_LENGTH,
  NAME_LENGTH,
  POSTCODE_LENGTH,
  TELEPHONE,
  TELEPHONE_LENGTH,
} from "@/lib/customer/limits";
import type { AddressFormConfig } from "@/lib/store/types";

import type { AddressField, AddressFields, AddressProblem } from "./types";

// The country-dependent rules of the address form (spec 06 section 3), against Magento's directory
// data and address configuration: the actions check them after their strict parse, and the form
// shows the same refusals in the browser sooner. Plain code, no Zod: both sides import it.

export type AddressProblems = Partial<Record<AddressField, AddressProblem>>;

function line(value: string, required: boolean, max: number): AddressProblem | null {
  if (value.length > max) return "tooLong";
  return required && value.length === 0 ? "required" : null;
}

/**
 * Whether the form draws the region: wherever Magento requires one, and for a country with Magento's
 * list of regions where the address already has one (an optional region is not asked for).
 */
export function showsRegion(
  country: AddressFormConfig["countries"][number] | undefined,
  address: Pick<AddressFields, "regionId" | "region">,
): boolean {
  if (!country) return false;
  return country.regionRequired || address.regionId !== null || address.region.length > 0;
}

/** The fields Magento would refuse, or the store's configuration does not allow; empty when none. */
export function addressProblems(
  address: AddressFields,
  config: AddressFormConfig,
): AddressProblems {
  const problems: AddressProblems = {};
  const set = (field: AddressField, problem: AddressProblem | null) => {
    if (problem) problems[field] = problem;
  };
  const country = config.countries.find((entry) => entry.code === address.countryCode);
  set("firstName", line(address.firstName, true, NAME_LENGTH.max));
  set("lastName", line(address.lastName, true, NAME_LENGTH.max));
  set("company", line(address.company, config.company === "required", ADDRESS_LINE_LENGTH.max));
  set("vatId", line(address.vatId, config.vatId === "required", ADDRESS_LINE_LENGTH.max));
  set("countryCode", country ? null : address.countryCode ? "invalid" : "required");
  set("street", line(address.street, true, ADDRESS_LINE_LENGTH.max));
  if (address.streetMore.length > Math.max(config.streetLines - 1, 0)) {
    // More lines than Magento takes: only empty ones, which the form drops.
    if (address.streetMore.some((more) => more.length > 0)) set("streetMore", "invalid");
  }
  if (address.streetMore.some((more) => more.length > ADDRESS_LINE_LENGTH.max)) {
    set("streetMore", "tooLong");
  }
  set("city", line(address.city, true, ADDRESS_LINE_LENGTH.max));
  set("postcode", line(address.postcode, country?.postcodeRequired ?? false, POSTCODE_LENGTH.max));
  if (country && country.regions.length > 0) {
    if (address.regionId === null) {
      if (country.regionRequired) set("regionId", "required");
    } else if (!country.regions.some((region) => region.id === address.regionId)) {
      set("regionId", "invalid");
    }
    if (address.region.length > 0) set("region", "invalid");
  } else {
    if (address.regionId !== null) set("regionId", "invalid");
    set("region", line(address.region, country?.regionRequired ?? false, ADDRESS_LINE_LENGTH.max));
  }
  const telephone = address.telephone;
  if (telephone.length > TELEPHONE_LENGTH.max) set("telephone", "tooLong");
  else if (telephone.length === 0) set("telephone", config.telephoneRequired ? "required" : null);
  else if (!TELEPHONE.test(telephone)) set("telephone", "invalid");
  return problems;
}
