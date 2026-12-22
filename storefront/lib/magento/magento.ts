import "server-only";

import { setTimeout as sleep } from "node:timers/promises";

import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import type { Span } from "@opentelemetry/api";
import { Kind, parse } from "graphql/language";
import type { DocumentNode, OperationDefinitionNode } from "graphql/language";

import { UNAVAILABLE_DIGEST_PREFIX } from "@/components/shell/unavailable-digest";
import { env } from "@/lib/config/env";
import type { TypedDocumentString } from "@/lib/graphql/graphql";
import { isRecord } from "@/lib/is-record";
import { reportAnswer, reportUnavailable } from "@/lib/platform/circuit-breaker";
import { logEvent } from "@/lib/platform/log";
import { privateHash } from "@/lib/platform/private-hash";
import type { StoreContext } from "@/lib/store/request";

// The only module that sends GraphQL requests to Magento (spec 01, section 1). The proxy imports it,
// so it obeys the request.ts import restrictions of spec 00 section 3.

/** One entry of a GraphQL response's `errors`, with Magento's category and code when present. */
export type MagentoErrorEntry = {
  readonly message: string;
  readonly category?: string;
  readonly code?: string;
  readonly path?: readonly (string | number)[];
};

const TRANSIENT_DIGEST_PREFIX = "MAGENTO_TRANSIENT;";

/**
 * GraphQL error categories that say our request or our configuration is wrong, not that Magento
 * failed for now: a document that no longer matches the schema, or credentials it refuses.
 */
const NON_TRANSIENT_CATEGORIES = new Set([
  "graphql-input",
  "graphql-authorization",
  "graphql-authentication",
]);

/**
 * No error's `message` holds Magento's words, which can quote a visitor's e-mail address or cart ID:
 * errors are logged, by us and by Next.js. The words are in `errors`, for what the shopper is shown.
 */
export abstract class MagentoError extends Error {
  readonly operation: string;
  readonly status: number | undefined;

  constructor(message: string, details: { operation: string; status?: number; cause?: unknown }) {
    super(message, details.cause === undefined ? undefined : { cause: details.cause });
    this.operation = details.operation;
    this.status = details.status;
  }
}

/**
 * An error whose answer has `errors[]`. They sit in a private field: Node.js prints a property named
 * `errors` of any error, enumerable or not, and Next.js logs the errors a render throws.
 */
abstract class MagentoAnswerError extends MagentoError {
  readonly #errors: readonly MagentoErrorEntry[];

  constructor(
    message: string,
    details: { operation: string; status?: number },
    errors: readonly MagentoErrorEntry[],
  ) {
    super(message, details);
    this.#errors = errors;
  }

  /** Magento's own words among them: for the shopper, never for a log. */
  get errors(): readonly MagentoErrorEntry[] {
    return this.#errors;
  }
}

/** Network error, timeout, 502–504, other 5xx and 3xx, 429, or a 500 or 200 without a JSON body. */
export class MagentoUnavailable extends MagentoError {
  override name = "MagentoUnavailable";
  /** Survives the trip to a client error boundary, which sees only the digest (spec 02, section 8). */
  readonly digest = `${UNAVAILABLE_DIGEST_PREFIX}${crypto.randomUUID()}`;
}

/**
 * True for a Magento failure that may pass by itself (Magento unreachable, a fault inside it, or
 * `errors[]` outside the request and authorisation categories), on either side of a cache scope:
 * only the digest survives one, so those errors carry their own (`lib/cache/failure.ts`; spec 01,
 * section 3, rule 6; D-077). A bad request, a refused origin secret or token, and a document
 * Magento rejects are bugs or misconfiguration, and are not transient.
 */
export function isTransientMagentoError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("digest" in error)) return false;
  const { digest } = error;
  return (
    typeof digest === "string" &&
    (digest.startsWith(TRANSIENT_DIGEST_PREFIX) || digest.startsWith(UNAVAILABLE_DIGEST_PREFIX))
  );
}

const transientDigest = () => `${TRANSIENT_DIGEST_PREFIX}${crypto.randomUUID()}`;

/** HTTP 500 with a JSON GraphQL body: a fault inside Magento. */
export class MagentoServerError extends MagentoAnswerError {
  override name = "MagentoServerError";
  /** Transient: a fault inside Magento (`isTransientMagentoError`). */
  readonly digest = transientDigest();
}

/** HTTP 401: the customer token expired or was revoked. */
export class MagentoUnauthenticated extends MagentoError {
  override name = "MagentoUnauthenticated";
}

/**
 * HTTP 403: Magento's `graphql-authorization` answers, whose `errors` say so, and edge refusing a
 * missing or wrong origin secret, which has none.
 */
export class MagentoForbidden extends MagentoError {
  override name = "MagentoForbidden";
  constructor(
    message: string,
    details: { operation: string; status?: number },
    readonly errors: readonly MagentoErrorEntry[] = [],
  ) {
    super(message, details);
  }
}

/** HTTP 400 and any other 4xx except 401, 403 and 429: a bug in our request. */
export class MagentoBadRequest extends MagentoAnswerError {
  override name = "MagentoBadRequest";
}

/** HTTP 200 with `errors[]`: no usable data, or partial data on a read. */
export class MagentoGraphQLError extends MagentoAnswerError {
  override name = "MagentoGraphQLError";
  /** Transient unless an entry's category says the request or credentials are wrong. */
  readonly digest: string | undefined;

  constructor(
    message: string,
    details: { operation: string; status?: number },
    errors: readonly MagentoErrorEntry[],
  ) {
    super(message, details, errors);
    const transient = errors.every((e) => !e.category || !NON_TRANSIENT_CATEGORIES.has(e.category));
    this.digest = transient ? transientDigest() : undefined;
  }

  get categories(): string[] {
    return [...new Set(this.errors.flatMap((e) => (e.category ? [e.category] : [])))];
  }

  get codes(): string[] {
    return [...new Set(this.errors.flatMap((e) => (e.code ? [e.code] : [])))];
  }
}

/** What the visitor's browser sent, forwarded on cart mutations and placeOrder (spec 01, 1.3). */
export type BrowserContext = {
  readonly userAgent?: string;
  readonly ip?: string;
};

export type MagentoOptions = {
  /** Required, no default (spec 00 rule 15). */
  readonly store: StoreContext;
  /** GET for public cacheable reads, POST for everything else. */
  readonly method: "GET" | "POST";
  /** Customer token; POST only, and never from inside a cached function. */
  readonly token?: string;
  /** POST only; never on cached reads. */
  readonly browser?: BrowserContext;
  /** Covers the queue for a slot, every attempt and the wait between them. Default 8000. */
  readonly timeoutMs?: number;
  /** GET reads retry once on MagentoUnavailable; the proxy's `route` call passes false. */
  readonly retry?: boolean;
  /**
   * Return partial data with its errors instead of throwing. Default: true for mutations, false
   * for queries. POST only, and never inside a cached function, so partial data is never cached.
   */
  readonly acceptPartial?: boolean;
};

/**
 * `data` is never null. `errors` is empty unless the call accepted partial data (every mutation,
 * and reads that pass `acceptPartial`); the caller shows them as user errors (spec 01, 1.2).
 */
export type MagentoResult<T> = { readonly data: T; readonly errors: readonly MagentoErrorEntry[] };

const DEFAULT_TIMEOUT_MS = 8000;
const GET_CONCURRENCY = 8;
const RETRY_JITTER_MIN_MS = 100;
const RETRY_JITTER_MAX_MS = 400;

// Per-process semaphore around GET reads, so a cold cache does not stampede Magento from one
// instance (spec 00 rule 14 allows this state here).
const getSlots: { active: number; waiting: (() => void)[] } = { active: 0, waiting: [] };

type Operation = { kind: "query" | "mutation" | "subscription"; name: string };

const ANONYMOUS_QUERY: Operation = { kind: "query", name: "anonymous" };

// Documents come from codegen, a fixed set, so each is parsed once per process (spec 00 rule 14
// allows this state here: it describes code, not a request).
const operations = new Map<string, Operation>();

/**
 * The document's first operation definition, read by `graphql`'s parser (so comments, strings and
 * fragments before it are not misread). A document that does not parse (codegen validates every
 * one, so none does) is sent as an anonymous query, for Magento to refuse.
 */
export function describeOperation(document: string): Operation {
  let operation = operations.get(document);
  if (operation === undefined) {
    operation = readOperation(document);
    operations.set(document, operation);
  }
  return operation;
}

function readOperation(document: string): Operation {
  let definitions: DocumentNode["definitions"];
  try {
    definitions = parse(document, { noLocation: true }).definitions;
  } catch {
    return ANONYMOUS_QUERY;
  }
  const first = definitions.find(
    (definition): definition is OperationDefinitionNode =>
      definition.kind === Kind.OPERATION_DEFINITION,
  );
  if (!first) return ANONYMOUS_QUERY;
  return { kind: first.operation, name: first.name?.value ?? "anonymous" };
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException("Aborted", "AbortError");
}

async function acquireGetSlot(signal: AbortSignal): Promise<() => void> {
  if (signal.aborted) throw abortReason(signal);
  if (getSlots.active < GET_CONCURRENCY) {
    getSlots.active += 1;
  } else {
    await new Promise<void>((resolve, reject) => {
      const grant = () => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      };
      const onAbort = () => {
        const at = getSlots.waiting.indexOf(grant);
        if (at !== -1) getSlots.waiting.splice(at, 1);
        reject(abortReason(signal));
      };
      signal.addEventListener("abort", onAbort, { once: true });
      getSlots.waiting.push(grant);
    });
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const next = getSlots.waiting.shift();
    // The slot passes straight to the next waiter, so active stays the same.
    if (next) next();
    else getSlots.active -= 1;
  };
}

function isJson(response: Response): boolean {
  const type = (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase();
  return type === "application/json" || type === "application/graphql-response+json";
}

// An unread body keeps its connection out of the pool until garbage collection.
async function discard(response: Response): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}

function toEntries(errors: unknown): MagentoErrorEntry[] {
  if (!Array.isArray(errors)) return [];
  return errors.map((raw): MagentoErrorEntry => {
    const error = (raw ?? {}) as {
      message?: unknown;
      path?: unknown;
      extensions?: { category?: unknown; code?: unknown };
    };
    const entry: {
      message: string;
      category?: string;
      code?: string;
      path?: (string | number)[];
    } = { message: typeof error.message === "string" ? error.message : "Unknown GraphQL error" };
    if (typeof error.extensions?.category === "string") entry.category = error.extensions.category;
    if (typeof error.extensions?.code === "string") entry.code = error.extensions.code;
    if (Array.isArray(error.path)) entry.path = error.path as (string | number)[];
    return entry;
  });
}

/** What the errors are, without Magento's words: each entry's category, code and field. */
function summary(errors: readonly MagentoErrorEntry[]): string {
  const kinds = errors.map((e) =>
    [e.category ?? "no category", e.code, e.path?.join(".")].filter(Boolean).join(" "),
  );
  return [...new Set(kinds)].join("; ") || "no errors";
}

// Reads a JSON body that classification needs; an unparsable one is an unavailable answer.
async function readJson(
  response: Response,
  operation: string,
): Promise<{ data?: unknown; errors?: unknown }> {
  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    const aborted =
      error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
    const message = aborted
      ? "Magento request timed out while reading the response"
      : `Magento answered ${response.status} with unreadable JSON`;
    throw new MagentoUnavailable(message, {
      operation,
      status: response.status,
      // A parse error quotes the body, which can be a customer's answer.
      ...(aborted && { cause: error }),
    });
  }
  return body !== null && typeof body === "object" ? body : {};
}

// With errors, a response whose top-level fields are all null carries nothing usable. Without
// errors, null is an answer: `route` and `cmsPage` return it for an unknown URL or page.
function hasUsableData(data: Record<string, unknown>): boolean {
  return Object.values(data).some((v) => v !== null && v !== undefined);
}

type Request = { url: string; init: RequestInit };

function buildRequest(
  document: string,
  variables: Record<string, unknown>,
  options: MagentoOptions,
  operation: Operation,
): Request {
  const { store } = options;
  // Same spelling on every request, so Varnish's hash on these headers never splits.
  const headers: Record<string, string> = {
    Store: store.code,
    "Content-Currency": store.currency,
  };
  const originSecret = env.originSecret;
  if (originSecret) headers["X-Origin-Secret"] = originSecret;
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.browser?.userAgent) headers["User-Agent"] = options.browser.userAgent;
  if (options.browser?.ip) headers["X-Forwarded-For"] = options.browser.ip;

  const url = new URL(env.magentoGraphqlUrl);
  if (options.method === "GET") {
    url.searchParams.set("query", document);
    url.searchParams.set("variables", JSON.stringify(variables));
    if (operation.name !== "anonymous") url.searchParams.set("operationName", operation.name);
    // Throws a TypeError here, not as a network error later, on a value with a line break.
    return { url: url.href, init: { method: "GET", headers: new Headers(headers) } };
  }
  headers["Content-Type"] = "application/json";
  const body: Record<string, unknown> = { query: document, variables };
  if (operation.name !== "anonymous") body.operationName = operation.name;
  return {
    url: url.href,
    init: { method: "POST", headers: new Headers(headers), body: JSON.stringify(body) },
  };
}

async function attempt<T>(
  request: Request,
  operation: Operation,
  acceptPartial: boolean,
  signal: AbortSignal,
  span: Span,
): Promise<MagentoResult<T>> {
  const op = operation.name;
  let response: Response;
  try {
    // Manual: a redirect would carry the origin secret to wherever it points.
    response = await fetch(request.url, { ...request.init, redirect: "manual", signal });
  } catch (error) {
    throw new MagentoUnavailable("Magento could not be reached", { operation: op, cause: error });
  }

  const { status } = response;
  span.setAttribute("http.response.status_code", status);
  const cache = response.headers.get("x-magento-cache-debug");
  if (cache) span.setAttribute("magento.cache", cache.toLowerCase());
  const json = isJson(response);
  const details = { operation: op, status };

  if (status === 200 && json) {
    const body = await readJson(response, op);
    const errors = toEntries(body.errors);
    if (!isRecord(body.data) || (errors.length > 0 && !hasUsableData(body.data))) {
      throw new MagentoGraphQLError(
        errors.length ? summary(errors) : "Magento answered without data",
        details,
        errors,
      );
    }
    if (errors.length && !acceptPartial) {
      throw new MagentoGraphQLError(`Partial data: ${summary(errors)}`, details, errors);
    }
    return { data: body.data as T, errors };
  }

  if (status === 500 && json) {
    const errors = toEntries((await readJson(response, op)).errors);
    throw new MagentoServerError(`Magento answered 500: ${summary(errors)}`, details, errors);
  }
  if (status === 400 || (status >= 402 && status < 500 && status !== 403 && status !== 429)) {
    const errors = json ? toEntries((await readJson(response, op)).errors) : [];
    if (!json) await discard(response);
    throw new MagentoBadRequest(`Magento answered ${status}: ${summary(errors)}`, details, errors);
  }

  if (status === 403 && json) {
    // Its text stays out of the message, which is logged; a body that cannot be read has no errors.
    const body = await readJson(response, op).catch(() => null);
    throw new MagentoForbidden("Magento answered 403", details, toEntries(body?.errors));
  }

  await discard(response);
  if (status === 401) throw new MagentoUnauthenticated("Magento answered 401", details);
  if (status === 403) throw new MagentoForbidden("Magento answered 403", details);
  if (status === 200) throw new MagentoUnavailable("Magento answered 200 without JSON", details);
  throw new MagentoUnavailable(`Magento answered ${status}`, details);
}

/**
 * The digests of what Next.js's own `fetch` throws in place of sending a POST (16.4,
 * `server/lib/patch-fetch.js`): the promise it hands a prerender, rejected once that is complete
 * (beside every visit to the cart or the checkout), and its refusal to generate a page statically.
 * Strings, since the proxy imports this file and Next.js exports neither; a unit test compares them
 * with the installed version's.
 */
const NOT_SENT_DIGESTS = new Set(["HANGING_PROMISE_REJECTION", "DYNAMIC_SERVER_USAGE"]);

/** Whether Next.js ended the call without sending it: that says nothing about Magento (#653). */
function neverSent(failure: MagentoError): boolean {
  for (let error: unknown = failure; error instanceof Error; error = error.cause) {
    if ("digest" in error && NOT_SENT_DIGESTS.has(String(error.digest))) return true;
  }
  return false;
}

/**
 * Sends one GraphQL document, written with `graphql()` from `lib/graphql/gql.ts`, to Magento for
 * one store. Throws a MagentoError subclass (spec 01, section 1.2); returns data only when it is
 * usable.
 */
export async function magento<TResult, TVariables extends Record<string, unknown>>(
  typedDocument: TypedDocumentString<TResult, TVariables>,
  variables: TVariables,
  options: MagentoOptions,
): Promise<MagentoResult<TResult>> {
  const store = options?.store as Partial<StoreContext> | undefined;
  if (!store?.code || !store.currency) {
    throw new TypeError("magento() requires a store context with a code and a currency");
  }
  if (options.method !== "GET" && options.method !== "POST") {
    throw new TypeError('magento() requires method "GET" or "POST"');
  }
  if (
    options.method === "GET" &&
    (options.token !== undefined || options.browser !== undefined || options.acceptPartial)
  ) {
    throw new TypeError("magento(): a token, browser context or acceptPartial is POST only");
  }

  // graphql() returns {} for a string codegen has not seen, which would be sent as
  // "[object Object]"; `next dev` does not type-check, so this is the only place it shows.
  // oxlint-disable-next-line unicorn/no-instanceof-builtins -- codegen's TypedDocumentString extends String
  const document = typedDocument instanceof String ? typedDocument.toString() : "";
  if (!document.trim()) {
    throw new TypeError(
      "magento() needs a document generated by codegen; run `corepack pnpm codegen` after editing a graphql() document",
    );
  }
  const operation = describeOperation(document);
  const { method } = options;
  // Never the variables themselves (spec 10, section 5).
  const hash = () => privateHash(JSON.stringify(variables));
  return trace.getTracer("storefront").startActiveSpan(
    `magento ${operation.name}`,
    {
      kind: SpanKind.CLIENT,
      attributes: {
        "graphql.operation.name": operation.name,
        "graphql.operation.type": operation.kind,
        "http.request.method": method,
        "magento.store": store.code,
      },
    },
    async (span) => {
      if (span.isRecording()) span.setAttribute("magento.variables_hash", hash());
      try {
        return await send<TResult>(document, variables, options, operation, span);
      } catch (error) {
        if (isEndedByNext(error)) {
          span.setAttribute("magento.ended_by_next", true);
          throw error;
        }
        const type = error instanceof Error ? error.name : "unknown";
        span.setAttribute("error.type", type);
        span.setStatus({ code: SpanStatusCode.ERROR });
        if (error instanceof MagentoError) {
          logFailure(error, { method, store: store.code, variables: hash() });
        }
        throw error;
      } finally {
        span.end();
      }
    },
  );
}

/**
 * Whether Next.js ended the call: it rejects the fetches still in flight once the prerender of a
 * prefetched page is complete. That says nothing about Magento, so it is no error of a span or a log.
 */
function isEndedByNext(error: unknown): boolean {
  const cause = error instanceof MagentoUnavailable ? error.cause : undefined;
  return isRecord(cause) && cause.digest === "HANGING_PROMISE_REJECTION";
}

/**
 * Categories in which Magento answers what it was asked and says no. Without a category, or with
 * `internal`, an entry is a fault inside Magento, though the answer is a 200.
 */
const REFUSALS = new Set(["graphql-input", "graphql-no-such-entity", "graphql-already-exists"]);
/** Of a visitor's own call these are refusals too; of a catalogue read, a wrong configuration. */
const VISITOR_REFUSALS = new Set(["graphql-authorization", "graphql-authentication"]);

/** Whether a failed call is one of Magento's ordinary answers, so no alarm: a refusal, an expired token. */
function isOrdinary(error: MagentoError, method: string): boolean {
  // A 429 can be about one visitor's address, as for the circuit breaker.
  if (error instanceof MagentoUnauthenticated || error.status === 429) return true;
  if (!(error instanceof MagentoGraphQLError) || error.errors.length === 0) return false;
  return error.errors.every(
    ({ category = "" }) =>
      REFUSALS.has(category) || (method === "POST" && VISITOR_REFUSALS.has(category)),
  );
}

/** Magento's errors by type: `warn` for its ordinary answers, `error` for what an alert is about. */
function logFailure(
  error: MagentoError,
  call: { readonly method: string; readonly store?: string; readonly variables: string },
): void {
  const entries = error instanceof MagentoAnswerError ? error.errors : [];
  logEvent(isOrdinary(error, call.method) ? "warn" : "error", "magento.error", {
    type: error.name,
    operation: error.operation,
    status: error.status,
    reason: error.message,
    ...call,
    // A GET is a catalogue read, whose words help and concern no customer.
    ...(call.method === "GET" && entries.length > 0 && { words: entries.map((e) => e.message) }),
  });
}

async function send<TResult>(
  document: string,
  variables: Record<string, unknown>,
  options: MagentoOptions,
  operation: Operation,
  span: Span,
): Promise<MagentoResult<TResult>> {
  const request = buildRequest(document, variables, options, operation);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const signal = AbortSignal.timeout(timeoutMs);
  const isGet = options.method === "GET";
  const attempts = isGet && options.retry !== false ? 2 : 1;
  const acceptPartial = options.acceptPartial ?? operation.kind === "mutation";

  for (let n = 1; ; n += 1) {
    let release: (() => void) | undefined;
    try {
      if (isGet) release = await acquireGetSlot(signal);
      const result = await attempt<TResult>(request, operation, acceptPartial, signal, span);
      if (!isGet) reportAnswer();
      return result;
    } catch (error) {
      const failure =
        error instanceof MagentoError
          ? error
          : new MagentoUnavailable("Magento request timed out", {
              operation: operation.name,
              cause: error,
            });
      if (!isGet && !neverSent(failure)) {
        if (!(failure instanceof MagentoUnavailable)) reportAnswer();
        // Not a 429, which can be about one visitor's address, nor a call given longer than usual
        // (a carrier's rates, a placement): neither says Magento is down for everyone.
        else if (failure.status !== 429 && !(signal.aborted && timeoutMs > DEFAULT_TIMEOUT_MS)) {
          reportUnavailable();
        }
      }
      // A 429 asks for less traffic, so it is not retried.
      const retryable = failure instanceof MagentoUnavailable && failure.status !== 429;
      if (!retryable || n >= attempts || signal.aborted) {
        throw failure;
      }
    } finally {
      release?.();
    }
    const jitter =
      RETRY_JITTER_MIN_MS + Math.random() * (RETRY_JITTER_MAX_MS - RETRY_JITTER_MIN_MS);
    try {
      await sleep(jitter, undefined, { signal });
    } catch (error) {
      // Node rejects with its own AbortError; the signal's reason says it was the timeout.
      throw new MagentoUnavailable("Magento request timed out", {
        operation: operation.name,
        cause: signal.reason ?? error,
      });
    }
  }
}
