import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";

import { env } from "@/lib/config/env";

import { parseCartLines } from "./cart-lines";
import { seal, unseal } from "./seal";
import {
  CART_COOKIE,
  CART_LINES_COOKIE,
  EDITOR_COOKIE,
  GUEST_ORDER_COOKIE,
  SESSION_COOKIE,
} from "./request";

// The storefront's cookies (spec 05 section 2). Readers work in Server Components, which must call
// them inside Suspense (they make the route request-time); writers and clearers work only in
// Server Actions and route handlers. A cookie that does not unseal reads as absent.

/** `sf_session`: the customer token, its expiry (Unix seconds) and the customer's numeric ID. */
export type CustomerSession = {
  readonly token: string;
  readonly expiresAt: number;
  readonly customerId: number;
};

/**
 * `sf_cart`: the masked cart ID, whose cart it is, the store view it was made in (its code), and
 * when it was last written (Unix seconds; 0 in a cookie written before P5-1), which decides its
 * daily renewal. A cookie written before P5-1 named the store view `website`.
 */
export type CartCookie = {
  readonly cartId: string;
  readonly owner: "guest" | "customer";
  readonly store: string;
  readonly writtenAt: number;
};

/** `sf_guest_order`: what the confirmation page needs to show a guest's order. */
export type GuestOrderCookie = {
  readonly number: string;
  readonly token: string;
};

/**
 * `sf_editor`: the CMS editor session (spec 04 section 5) for one admin and one store view; the token's
 * expiry (Unix seconds) and what Magento allowed at the exchange (`<type>:<action>`).
 */
export type EditorSession = {
  readonly token: string;
  readonly expiresAt: number;
  readonly store: string;
  readonly permissions: readonly string[];
};

type Spec<T> = {
  readonly name: string;
  readonly path: string;
  readonly parse: (data: unknown) => T | null;
};

const DAY = 24 * 60 * 60;
const CART_LIFETIME = 30 * DAY;
const GUEST_ORDER_LIFETIME = 30 * 60;
const EDITOR_LIFETIME = 8 * 60 * 60;
// Browsers drop a cookie whose name, value and attributes exceed 4096 bytes.
const MAX_VALUE_LENGTH = 3800;

// The payloads are sealed by this server, so they are not untrusted input; a payload with another
// shape reads as absent. Unknown keys are dropped, not refused: a cookie written by a newer
// deployment, read by an older one still serving during a deploy, keeps its session or cart. The
// bounds are far above real values; the sealed value's own limit (MAX_VALUE_LENGTH) caps them all.
const Text = (max: number) => z.string().min(1).max(max);
const Seconds = z.number().int();
const StoreCode = Text(64);

const SessionPayload = z.object({
  token: Text(2048),
  expiresAt: Seconds,
  customerId: z.number().int().positive(),
}) satisfies z.ZodType<CustomerSession>;

const CartPayload = z
  .object({
    cartId: Text(255),
    owner: z.enum(["guest", "customer"]),
    // `website` is how a cookie written before P5-1 named the store view; as before, it is read
    // only when `store` is missing, and only the code read is checked.
    store: z.unknown().optional(),
    website: z.unknown().optional(),
    writtenAt: Seconds.nonnegative().default(0),
  })
  .transform(({ store, website, ...cart }) => {
    const code = StoreCode.safeParse(store ?? website);
    return code.success ? { ...cart, store: code.data } : null;
  }) satisfies z.ZodType<CartCookie | null>;

const GuestOrderPayload = z.object({
  number: Text(64),
  // Magento's guest order token encrypts `number|email|billing last name` (core's `Token` resolver
  // passes the last name to a parameter named `$postcode`): about 420 characters for a 254-character
  // address and a long name, longer after key rotations.
  token: Text(1024),
}) satisfies z.ZodType<GuestOrderCookie>;

const EditorPayload = z.object({
  token: Text(255),
  expiresAt: Seconds,
  store: StoreCode,
  permissions: z.array(Text(64)).max(64),
}) satisfies z.ZodType<EditorSession>;

function parser<T>(schema: z.ZodType<T | null>): (data: unknown) => T | null {
  return (data) => {
    const parsed = schema.safeParse(data);
    return parsed.success ? parsed.data : null;
  };
}

const SESSION: Spec<CustomerSession> = {
  name: SESSION_COOKIE,
  path: "/",
  parse: parser(SessionPayload),
};

const CART: Spec<CartCookie> = { name: CART_COOKIE, path: "/", parse: parser(CartPayload) };

const GUEST_ORDER: Spec<GuestOrderCookie> = {
  name: GUEST_ORDER_COOKIE,
  path: "/",
  parse: parser(GuestOrderPayload),
};

const EDITOR: Spec<EditorSession> = {
  name: EDITOR_COOKIE,
  path: "/editor",
  parse: parser(EditorPayload),
};

/** Browsers reject Secure cookies on a plain-HTTP origin, such as local http://shop.test:3000. */
function secure(): boolean {
  return new URL(env.storefrontOrigin).protocol === "https:";
}

function attributes(spec: Spec<unknown>, maxAge: number) {
  return { httpOnly: true, sameSite: "lax", secure: secure(), path: spec.path, maxAge } as const;
}

function secrets(): string[] {
  const previous = env.sessionSealSecretPrevious;
  return previous ? [env.sessionSealSecret, previous] : [env.sessionSealSecret];
}

async function read<T>(spec: Spec<T>): Promise<T | null> {
  const value = (await cookies()).get(spec.name)?.value;
  if (!value) return null;
  const data = await unseal(spec.name, value, { secrets: secrets() });
  return data === null ? null : spec.parse(data);
}

async function write<T>(spec: Spec<T>, data: T, expiresAt: number): Promise<void> {
  // Seals the checked copy, so fields a caller passed beyond the cookie's type are left out.
  const parsed = spec.parse(data);
  if (parsed === null) throw new TypeError(`${spec.name}: invalid cookie contents`);
  const maxAge = expiresAt - Math.floor(Date.now() / 1000);
  if (maxAge <= 0) throw new RangeError(`${spec.name}: expiresAt is not in the future`);
  const value = await seal(spec.name, parsed, { secret: env.sessionSealSecret, expiresAt });
  if (value.length > MAX_VALUE_LENGTH) throw new RangeError(`${spec.name}: sealed value too long`);
  (await cookies()).set(spec.name, value, attributes(spec, maxAge));
}

async function clear(spec: Spec<unknown>): Promise<void> {
  // A deletion must carry the cookie's own Path, or the browser keeps the original.
  (await cookies()).set(spec.name, "", attributes(spec, 0));
}

const fromNow = (seconds: number) => Math.floor(Date.now() / 1000) + seconds;

export function readSession(): Promise<CustomerSession | null> {
  return read(SESSION);
}

/** The cookie lives exactly as long as the token: `session.expiresAt` is the token's `exp`. */
export function writeSession(session: CustomerSession): Promise<void> {
  return write(SESSION, session, session.expiresAt);
}

export function clearSession(): Promise<void> {
  return clear(SESSION);
}

export function readCartCookie(): Promise<CartCookie | null> {
  return read(CART);
}

/**
 * Writes the cookie for 30 days. A cart action writes it when the cart is new or another one, and
 * otherwise at most once a day (`cartCookieDue`): setting a cookie in a Server Action re-renders the
 * current page in the action's answer, which a write on every click would cost every time (D-111).
 */
export function writeCartCookie(cart: Omit<CartCookie, "writtenAt">): Promise<void> {
  return write(CART, { ...cart, writtenAt: Math.floor(Date.now() / 1000) }, fromNow(CART_LIFETIME));
}

/** Whether the cart cookie is due for its daily renewal. */
export function cartCookieDue(cart: CartCookie): boolean {
  return Math.floor(Date.now() / 1000) - cart.writtenAt >= DAY;
}

export function clearCartCookie(): Promise<void> {
  return clear(CART);
}

/**
 * The cart's line count as the browser last wrote it (`sf_cart_lines`, D-123): only a hint for the
 * cart page's placeholder, never for anything Magento decides. With no usable hint: 0 when there is
 * no cart cookie either (D-181), otherwise null.
 */
export async function readCartLinesHint(): Promise<number | null> {
  const jar = await cookies();
  const lines = parseCartLines(jar.get(CART_LINES_COOKIE)?.value);
  // Neither a hint nor a cart cookie: a visitor who never had a cart, whose cart is empty. The
  // browser writes no hint for that (D-181), so anonymous browsing leaves no cookie.
  if (lines === null && !jar.get(CART_COOKIE)?.value) return 0;
  return lines;
}

export function readGuestOrder(): Promise<GuestOrderCookie | null> {
  return read(GUEST_ORDER);
}

export function writeGuestOrder(order: GuestOrderCookie): Promise<void> {
  return write(GUEST_ORDER, order, fromNow(GUEST_ORDER_LIFETIME));
}

export function clearGuestOrder(): Promise<void> {
  return clear(GUEST_ORDER);
}

export function readEditorSession(): Promise<EditorSession | null> {
  return read(EDITOR);
}

/** The cookie lives as long as Magento's session, and never longer than 8 hours. */
export function writeEditorSession(session: EditorSession): Promise<void> {
  return write(EDITOR, session, Math.min(session.expiresAt, fromNow(EDITOR_LIFETIME)));
}

export function clearEditorSession(): Promise<void> {
  return clear(EDITOR);
}
