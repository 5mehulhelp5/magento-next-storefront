import "server-only";
import { z } from "zod";

import { emailSchema } from "@/lib/customer/input";
import { ORDER_NUMBER } from "@/lib/customer/limits";

import { LAST_NAME_LENGTH } from "./limits";

// The guest order lookup's input (spec 05 section 3, P6-9). The schema is strict; it names no order
// ID: the cookie holds the order's token.

const ORDER = z.string().trim().regex(ORDER_NUMBER);

/** "Find a guest order": the number, the e-mail and the billing last name, as Magento compares them. */
export const findGuestOrderSchema = z.strictObject({
  number: ORDER,
  email: z.string().trim().pipe(emailSchema),
  lastName: z.string().trim().min(LAST_NAME_LENGTH.min).max(LAST_NAME_LENGTH.max),
});
