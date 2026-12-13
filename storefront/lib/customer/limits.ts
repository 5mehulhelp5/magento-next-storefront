// The account fields' limits, with no Zod (D-121): `input.ts`'s strict schemas use them, and so do
// the account forms' own checks in the browser, which only show errors sooner.

/**
 * The browser's own check of `type="email"` (WHATWG HTML), so the form and the action agree on what
 * an address is; Magento refuses one it does not take with its own message.
 */
export const HTML5_EMAIL =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

/** Magento's own limit on an e-mail address is 255. */
export const EMAIL_LENGTH = { min: 3, max: 255 } as const;

/** Magento checks its own password rules (length, character classes); this only bounds the size. */
export const PASSWORD_LENGTH = { min: 1, max: 256 } as const;

/** The longest `next` path sign-in and registration take; a longer one is not sent. */
export const NEXT_MAX_LENGTH = 2048;

/** A first or last name, trimmed. */
export const NAME_LENGTH = { min: 1, max: 255 } as const;

/** Whether `value` is an address the actions take (the browser trims it first, as it sends it). */
export function isEmail(value: string): boolean {
  return (
    value.length >= EMAIL_LENGTH.min && value.length <= EMAIL_LENGTH.max && HTML5_EMAIL.test(value)
  );
}

/** A line of an address, a company, a city or a region (Magento's columns are 255 wide). */
export const ADDRESS_LINE_LENGTH = { min: 1, max: 255 } as const;

/** A postcode; Magento checks its own pattern per country. */
export const POSTCODE_LENGTH = { max: 32 } as const;

/** A telephone number: digits, spaces, `+`, `-`, brackets and dots. */
export const TELEPHONE = /^[0-9+\-(). ]+$/;
export const TELEPHONE_LENGTH = { min: 1, max: 32 } as const;

/** Magento's order number: its increment ID. */
export const ORDER_NUMBER = /^[A-Za-z0-9-]{1,32}$/;

/** A cancellation's reason: one of the store's, which Magento keeps as free text. */
export const CANCELLATION_REASON_LENGTH = { min: 1, max: 255 } as const;
