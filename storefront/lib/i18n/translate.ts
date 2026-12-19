import type { en } from "@/messages/en";

// The translator itself, without any catalogue (spec 03, section 8; D-129). Client components get
// their messages from the root layout through `LocaleProvider`, so this module imports the English
// catalogue only as a type, which is erased: nothing here puts a message into a browser chunk.
// Server code reads a store's catalogue through `lib/i18n/messages.ts`, which is server-only.

type Shape<T> = { readonly [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };

export type Messages = Shape<typeof en>;

type Leaves<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = Leaves<Messages>;

export const FALLBACK_LOCALE = "en";

/**
 * The namespaces client components translate. Only these reach the browser, and only the store's
 * own catalogue (the root layout picks them, `clientMessages()` in `lib/i18n/messages.ts`). A client
 * component that needs a key of another namespace fails the type-check: add the namespace here.
 */
export const CLIENT_NAMESPACES = [
  "header",
  "listing",
  "search",
  "product",
  "notFound",
  "cart",
  "checkout",
  "address",
  "account",
  "contact",
  "unavailable",
  "error",
  "toast",
] as const satisfies readonly (keyof Messages)[];

export type ClientNamespace = (typeof CLIENT_NAMESPACES)[number];

export type ClientMessages = Pick<Messages, ClientNamespace>;

export type ClientMessageKey = Leaves<ClientMessages>;

/** Values for a message's `{name}` placeholders. */
export type MessageValues = Readonly<Record<string, string | number>>;

/** `t()` over the whole catalogue: server components and the editor. */
export type Translate = (key: MessageKey, values?: MessageValues) => string;

/** `t()` over the client namespaces: what `useTranslator()` gives client components. */
export type ClientTranslate = (key: ClientMessageKey, values?: MessageValues) => string;

function lookup(messages: object, key: string): string | undefined {
  let node: unknown = messages;
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null || !Object.hasOwn(node, part)) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : undefined;
}

function fill(message: string, values: MessageValues | undefined): string {
  if (!values) return message;
  return message.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : placeholder,
  );
}

/**
 * `t()` over the given messages, then the fallback's for a key they lack; a key in neither is
 * answered as written, and a placeholder without a value stays as written.
 */
export function createTranslator(messages: Messages, fallback?: Messages): Translate;
export function createTranslator(messages: ClientMessages): ClientTranslate;
export function createTranslator(messages: object, fallback?: object) {
  return (key: string, values?: MessageValues) =>
    fill(lookup(messages, key) ?? (fallback ? lookup(fallback, key) : undefined) ?? key, values);
}
