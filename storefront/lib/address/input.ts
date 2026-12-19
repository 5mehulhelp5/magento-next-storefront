import "server-only";

import { z } from "zod";

import {
  ADDRESS_LINE_LENGTH,
  NAME_LENGTH,
  POSTCODE_LENGTH,
  TELEPHONE_LENGTH,
} from "@/lib/customer/limits";
import { MAX_STREET_LINES } from "@/lib/store/types";

// The address's strict schema (spec 06 section 3, rule 13 of spec 00): its shape is fixed for every
// country; the country-dependent rules (`rules.ts`) run after it, against Magento's cached directory
// data. Required-ness is the rules' too, so an empty postcode or region parses and is refused there.

const LINE = z.string().trim().max(ADDRESS_LINE_LENGTH.max);

export const addressFieldsSchema = z.strictObject({
  firstName: z.string().trim().max(NAME_LENGTH.max),
  lastName: z.string().trim().max(NAME_LENGTH.max),
  company: LINE,
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  street: LINE,
  streetMore: z.array(LINE).max(MAX_STREET_LINES - 1),
  postcode: z.string().trim().max(POSTCODE_LENGTH.max),
  city: LINE,
  regionId: z.number().int().positive().nullable(),
  region: LINE,
  telephone: z.string().trim().max(TELEPHONE_LENGTH.max),
  vatId: LINE,
});
