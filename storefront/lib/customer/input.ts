import "server-only";
import { z } from "zod";

import { MAX_STREET_LINES } from "@/lib/store/types";

import {
  ADDRESS_LINE_LENGTH,
  CANCELLATION_REASON_LENGTH,
  EMAIL_LENGTH,
  HTML5_EMAIL,
  NAME_LENGTH,
  NEXT_MAX_LENGTH,
  ORDER_NUMBER,
  PASSWORD_LENGTH,
  POSTCODE_LENGTH,
  TELEPHONE,
  TELEPHONE_LENGTH,
} from "./limits";

// The customer actions' input (spec 05, section 3). Every schema is strict; none names a customer:
// the session cookie does.

/** An e-mail address: `limits.ts`'s rule, which the browser's check shares. */
export const emailSchema = z
  .string()
  .min(EMAIL_LENGTH.min)
  .max(EMAIL_LENGTH.max)
  .regex(HTML5_EMAIL);

export const passwordSchema = z.string().min(PASSWORD_LENGTH.min).max(PASSWORD_LENGTH.max);

const NAME = z.string().trim().min(NAME_LENGTH.min).max(NAME_LENGTH.max);

// A control character or a backslash anywhere refuses the target.
// oxlint-disable-next-line no-control-regex -- the control characters are what it looks for
const UNSAFE = /[\u0000-\u001f\u007f\\]/;

/**
 * Where sign-in or registration goes next (spec 05, section 3): a path on this site, or `/account`.
 * The value must begin with `/`, its second character must be neither `/` nor `\`, and it must hold
 * no control character; then the same holds for the path it resolves to (`/.//evil.example`
 * resolves to `//evil.example`, a host), which must stay on the site's origin.
 */
export function safeNext(value: string | undefined): string {
  if (!value || value.length > 2048 || !isLocalPath(value)) return "/account";
  const base = "https://storefront.invalid";
  try {
    const url = new URL(value, base);
    const resolved = url.pathname + url.search + url.hash;
    return url.origin === base && isLocalPath(resolved) ? resolved : "/account";
  } catch {
    return "/account";
  }
}

function isLocalPath(value: string): boolean {
  return value.startsWith("/") && value[1] !== "/" && value[1] !== "\\" && !UNSAFE.test(value);
}

/** Where the next path comes from: the page's address, checked by `safeNext` after the schema. */
const NEXT = z.string().max(NEXT_MAX_LENGTH).optional();

export const signInSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
  next: NEXT,
});

export const registerSchema = z.strictObject({
  firstName: NAME,
  lastName: NAME,
  email: emailSchema,
  password: passwordSchema,
  newsletter: z.boolean(),
  next: NEXT,
});

export const sendLinkSchema = z.strictObject({ email: emailSchema });

/** Magento's reset token: 32 characters of letters and digits. */
export const newPasswordSchema = z.strictObject({
  email: emailSchema,
  token: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9]+$/),
  password: passwordSchema,
});

// ---- The account pages (spec 05 section 5, P5-4) ------------------------------------------------

const LINE = z.string().trim().max(ADDRESS_LINE_LENGTH.max);
const REQUIRED_LINE = LINE.min(ADDRESS_LINE_LENGTH.min);

/** An address of the address book (the provisional form, until P6-5's). */
export const addressSchema = z.strictObject({
  firstName: NAME,
  lastName: NAME,
  company: LINE,
  street: REQUIRED_LINE,
  streetMore: z.array(LINE).max(MAX_STREET_LINES - 1),
  city: REQUIRED_LINE,
  postcode: z.string().trim().max(POSTCODE_LENGTH.max),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  regionId: z.number().int().positive().nullable(),
  region: LINE,
  telephone: z.string().trim().min(TELEPHONE_LENGTH.min).max(TELEPHONE_LENGTH.max).regex(TELEPHONE),
  defaultShipping: z.boolean(),
  defaultBilling: z.boolean(),
});

/** Magento's address `uid`: base64 of its ID. */
const ADDRESS_UID = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9+/=]+$/);

export const createAddressSchema = z.strictObject({ address: addressSchema });

export const updateAddressSchema = z.strictObject({ uid: ADDRESS_UID, address: addressSchema });

export const deleteAddressSchema = z.strictObject({ uid: ADDRESS_UID });

/** The profile: the names, and the address with the password when the address changes. */
export const profileSchema = z.strictObject({
  firstName: NAME,
  lastName: NAME,
  email: emailSchema,
  password: z.string().max(PASSWORD_LENGTH.max),
});

export const changePasswordSchema = z.strictObject({
  currentPassword: passwordSchema,
  newPassword: passwordSchema,
});

export const newsletterSchema = z.strictObject({ subscribed: z.boolean() });

export const orderNumberSchema = z.strictObject({ number: z.string().regex(ORDER_NUMBER) });

/** An order's cancellation: the URL's number and one of the store's reasons (checked against Magento's). */
export const cancelOrderSchema = z.strictObject({
  number: z.string().regex(ORDER_NUMBER),
  reason: z.string().min(CANCELLATION_REASON_LENGTH.min).max(CANCELLATION_REASON_LENGTH.max),
});
