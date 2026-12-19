import type { CheckoutAddressFieldsFragment } from "@/lib/graphql/graphql";

import type { CheckoutAddress } from "./types";

// A quote address as the checkout shows it (spec 06 section 3), from Magento's answer.

export function toCheckoutAddress(address: CheckoutAddressFieldsFragment): CheckoutAddress | null {
  const countryCode = address.country.code;
  if (!countryCode) return null;
  const region = address.region;
  return {
    firstName: address.firstname,
    lastName: address.lastname,
    company: address.company || null,
    street: address.street.filter((line): line is string => Boolean(line)),
    city: address.city,
    region:
      region && (region.label || region.code)
        ? {
            id:
              typeof region.region_id === "number" && region.region_id > 0
                ? region.region_id
                : null,
            name: region.label ?? null,
            code: region.code ?? null,
          }
        : null,
    postcode: address.postcode || null,
    countryCode,
    countryName: address.country.label || countryCode,
    telephone: address.telephone || null,
    vatId: address.vat_id || null,
    customerAddressUid: address.customer_address_uid ?? null,
  };
}

/** Whether two quote addresses are the same address (the billing checkbox's state on a reload). */
export function sameAddress(a: CheckoutAddress, b: CheckoutAddress): boolean {
  return (
    a.firstName === b.firstName &&
    a.lastName === b.lastName &&
    a.company === b.company &&
    a.street.join("\n") === b.street.join("\n") &&
    a.city === b.city &&
    (a.region?.id ?? null) === (b.region?.id ?? null) &&
    (a.region?.name ?? null) === (b.region?.name ?? null) &&
    a.postcode === b.postcode &&
    a.countryCode === b.countryCode &&
    a.telephone === b.telephone &&
    a.vatId === b.vatId
  );
}
