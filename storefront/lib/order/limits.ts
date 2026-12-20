// The guest order lookup's limits, with no Zod (D-121): `input.ts`'s strict schemas use them, and
// so does the form's own check in the browser, which only shows errors sooner.

/** The billing last name, trimmed (Magento's column is 255 wide). */
export const LAST_NAME_LENGTH = { min: 1, max: 255 } as const;

/**
 * Magento's order token: the encrypted `number|email|billing last name` (core's `Token` resolver
 * passes the last name to `Model\Order\Token::encrypt()`, whose parameter is named `$postcode`),
 * about 420 characters for a 254-character address, longer after key rotations (as
 * `sf_guest_order` bounds it).
 */
export const ORDER_TOKEN_LENGTH = { max: 1024 } as const;
