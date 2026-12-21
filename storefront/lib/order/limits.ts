// The guest order lookup's limits, with no Zod (D-121): `input.ts`'s strict schemas use them, and
// so does the form's own check in the browser, which only shows errors sooner.

/** The billing last name, trimmed (Magento's column is 255 wide). */
export const LAST_NAME_LENGTH = { min: 1, max: 255 } as const;
