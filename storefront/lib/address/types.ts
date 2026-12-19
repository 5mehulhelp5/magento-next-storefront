// The address form's domain types (spec 06 section 3): one shape for the checkout's addresses and
// the account's address book, as both forms send it.

/** An address as the form sends it, trimmed; `streetMore` holds lines 2 and up. */
export type AddressFields = {
  readonly firstName: string;
  readonly lastName: string;
  readonly company: string;
  readonly countryCode: string;
  readonly street: string;
  readonly streetMore: readonly string[];
  readonly postcode: string;
  readonly city: string;
  /** Magento's region, where Magento lists the country's regions; else null. */
  readonly regionId: number | null;
  /** The region as text, for a country without Magento's list. */
  readonly region: string;
  readonly telephone: string;
  readonly vatId: string;
};

export type AddressField = keyof AddressFields;

/**
 * Why a field is refused: `required` (empty where it must be filled), `invalid` (not a value the
 * field takes: a country the store does not allow, a region of another country, a phone number with
 * other characters) or `tooLong`.
 */
export type AddressProblem = "required" | "invalid" | "tooLong";
