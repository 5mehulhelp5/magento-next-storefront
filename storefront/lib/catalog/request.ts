import {
  ALL_TAG,
  BARE_CATEGORY_TAG,
  BARE_CMS_PAGE_TAG,
  BARE_PRODUCT_TAG,
  categoryTag,
  cmsPageTag,
  entityIdFromUid,
  productTag,
} from "@/lib/cache/tag-names";
import { env } from "@/lib/config/env";
import { graphql } from "@/lib/graphql/gql";
import type { RouteQuery } from "@/lib/graphql/graphql";
import {
  magento,
  MagentoGraphQLError,
  MagentoServerError,
  MagentoUnavailable,
} from "@/lib/magento/magento";
import { runtimeCache } from "@/lib/platform/runtime-cache";
import type { StoreContext } from "@/lib/store/request";

// URL resolution for proxy.ts (spec 02, section 6): an in-process map, then the runtime cache, then
// Magento's `route` query.

export type ResolvedRoute =
  | { kind: "product"; urlKey: string }
  | { kind: "category"; uid: string }
  | { kind: "cms"; identifier: string }
  /** `path` is decoded and starts with "/"; `query` is "" or a query and/or fragment ("?…", "#…"). */
  | { kind: "redirect"; path: string; query: string; status: 301 | 302 }
  | { kind: "not-found" }
  | { kind: "unavailable" };

type Stored = Exclude<ResolvedRoute, { kind: "unavailable" }>;

const ROUTE_DOCUMENT = graphql(`
  query Route($url: String!) {
    route(url: $url) {
      __typename
      type
      relative_url
      redirect_code
      ... on ProductInterface {
        uid
        sku
        url_key
      }
      ... on CategoryTree {
        uid
        url_key
        url_path
      }
      ... on CmsPage {
        identifier
        page_id
      }
    }
  }
`);

type RouteResult = RouteQuery["route"];

const SECOND = 1000;
const ROUTE_TIMEOUT_MS = 3 * SECOND;
const MAP_LIFETIME_MS = 60 * SECOND;
const UNAVAILABLE_LIFETIME_MS = 5 * SECOND;
const FOUND_FRESH_MS = 10 * 60 * SECOND;
const NOT_FOUND_FRESH_MS = 60 * SECOND;
const STORED_SECONDS = 24 * 60 * 60;
const MAX_MAP_ENTRIES = 5_000;
/** url_rewrite.request_path is a VARCHAR(255); a longer path cannot be a Magento URL. */
const MAX_PATH_LENGTH = 255;
const KEY_VERSION = "v1";

type MapEntry = { route: ResolvedRoute; until: number };

const routeMap = new Map<string, MapEntry>();
const inFlight = new Map<string, Promise<ResolvedRoute>>();
// While set, a path with no fresh entry gets `unavailable` at once instead of its own timeout.
const magentoDown = { until: 0 };
// Paths whose lookup timed out recently: one URL that never answers (a rewrite loop) must not mark
// all of Magento down, so a timeout marks it only when another path timed out within the window.
const recentTimeouts = new Map<string, number>();

function lifetimes(): { found: number; notFound: number; map: number } {
  const seconds = env.routeCacheFreshSeconds;
  if (seconds !== undefined) {
    const ms = seconds * SECOND;
    return { found: ms, notFound: ms, map: Math.min(ms, MAP_LIFETIME_MS) };
  }
  return { found: FOUND_FRESH_MS, notFound: NOT_FOUND_FRESH_MS, map: MAP_LIFETIME_MS };
}

function remember(key: string, route: ResolvedRoute, lifetime: number): void {
  routeMap.delete(key);
  routeMap.set(key, { route, until: Date.now() + lifetime });
  if (routeMap.size > MAX_MAP_ENTRIES) {
    const oldest = routeMap.keys().next();
    if (!oldest.done) routeMap.delete(oldest.value);
  }
}

// ---- Turning Magento's answer into a route --------------------------------------------------

type Lookup = { route: Stored; tags: string[] };

const NOT_FOUND: Lookup = { route: { kind: "not-found" }, tags: [ALL_TAG] };

function entityTags(route: NonNullable<RouteResult>): string[] {
  if (route.type === "PRODUCT" && "uid" in route && route.uid) {
    const id = entityIdFromUid(route.uid);
    const tag = id === null ? null : productTag(id);
    return tag ? [tag, BARE_PRODUCT_TAG, ALL_TAG] : [BARE_PRODUCT_TAG, ALL_TAG];
  }
  if (route.type === "CATEGORY" && "uid" in route && route.uid) {
    const id = entityIdFromUid(route.uid);
    const tag = id === null ? null : categoryTag(id);
    return tag ? [tag, BARE_CATEGORY_TAG, ALL_TAG] : [BARE_CATEGORY_TAG, ALL_TAG];
  }
  if (route.type === "CMS_PAGE") {
    // page_id is Shubo_ContentGraphQl's (spec 04, section 3.2).
    const tag = "page_id" in route && route.page_id != null ? cmsPageTag(route.page_id) : null;
    return tag ? [tag, BARE_CMS_PAGE_TAG, ALL_TAG] : [BARE_CMS_PAGE_TAG, ALL_TAG];
  }
  return [ALL_TAG];
}

// Magento's relative_url for a custom rewrite is whatever the admin typed: it may start with a
// slash, carry a query or capitals, or be an absolute or protocol-relative URL. Only a path on our
// own origin is followed. "" is the site root (Shubo_HeadlessGraphQl's answer for the home page).
function redirectTarget(relativeUrl: string): { path: string; query: string } | null {
  if (/^[\\/]{2}|^\\/.test(relativeUrl)) return null;
  const trimmed = relativeUrl.replace(/^\//, "");
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) || trimmed.includes("\\")) return null;
  const queryAt = trimmed.search(/[?#]/);
  const path = queryAt === -1 ? trimmed : trimmed.slice(0, queryAt);
  const query = queryAt === -1 ? "" : trimmed.slice(queryAt);
  // The admin may type the target encoded or not; the proxy encodes the decoded path once.
  const decoded = path.split("/").map(decodeSegment).join("/");
  if (decoded.startsWith("/") || decoded.includes("\\")) return null;
  return { path: `/${decoded.toLowerCase()}`.replace(/\/$/, "") || "/", query };
}

// A segment that is not valid percent-encoding (a literal "50%-off") is kept as typed.
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

// The one public path of the entity (spec 02, section 3), or null when the answer does not say.
function canonicalPath(route: NonNullable<RouteResult>): string | null {
  let path: string | null | undefined = null;
  if (route.type === "PRODUCT" && "url_key" in route) path = route.url_key;
  else if (route.type === "CATEGORY" && "url_path" in route) path = route.url_path;
  else if (route.type === "CMS_PAGE" && "identifier" in route) path = route.identifier;
  // A value with a leading slash or a backslash would make the redirect leave the site.
  if (!path || path.startsWith("/") || path.includes("\\")) return null;
  return `/${path.toLowerCase()}`;
}

function toRoute(route: NonNullable<RouteResult>): Stored | null {
  if (route.type === "PRODUCT" && "url_key" in route && route.url_key) {
    return { kind: "product", urlKey: route.url_key };
  }
  if (route.type === "CATEGORY" && "uid" in route && route.uid) {
    return { kind: "category", uid: route.uid };
  }
  if (route.type === "CMS_PAGE" && "identifier" in route && route.identifier) {
    return { kind: "cms", identifier: route.identifier };
  }
  return null;
}

/** `path` is the normalised public path without its leading slash. */
function toLookup(path: string, route: RouteResult): Lookup {
  if (!route) return NOT_FOUND;
  const requested = `/${path}`;
  if (route.redirect_code === 301 || route.redirect_code === 302) {
    const target = route.relative_url == null ? null : redirectTarget(route.relative_url);
    if (!target || target.path === requested) {
      console.error("route query: redirect target is not another path on this site", {
        path,
        target: route.relative_url,
      });
      return NOT_FOUND;
    }
    return {
      route: { kind: "redirect", ...target, status: route.redirect_code },
      tags: entityTags(route),
    };
  }
  const found = toRoute(route);
  if (!found) return NOT_FOUND;
  // A system path (catalog/product/view/id/8) or an alias rewrite reaches the entity under a second
  // URL: send it to the entity's own (#110).
  const canonical = canonicalPath(route);
  if (canonical && canonical !== requested) {
    return {
      route: { kind: "redirect", path: canonical, query: "", status: 301 },
      tags: entityTags(route),
    };
  }
  return { route: found, tags: entityTags(route) };
}

function isTimeout(error: unknown): boolean {
  for (let e: unknown = error, depth = 0; e instanceof Error && depth < 5; depth += 1) {
    if (e.name === "TimeoutError" || e.name === "AbortError" || /timed out/.test(e.message)) {
      return true;
    }
    e = e.cause;
  }
  return false;
}

/**
 * `fault`: Magento answered, but with what may be a passing fault rather than an answer about this
 * URL: a 500 with a JSON body (#120), or a 200 whose `errors[]` are not all no-such-entity (#308).
 */
type Fetched = (Lookup & { fault?: true }) | { route: { kind: "unavailable" }; timeout: boolean };

/**
 * Magento's answer that this URL has no entity (the hop limit, a non-entity rewrite): every entry is
 * no-such-entity and belongs to `route` itself. One from a nested field's resolver, beside route
 * data, says nothing about the URL.
 */
function isNoSuchEntity(error: MagentoGraphQLError): boolean {
  return (
    error.errors.length > 0 &&
    error.errors.every(
      (e) =>
        e.category === "graphql-no-such-entity" &&
        (e.path === undefined || (e.path.length === 1 && e.path[0] === "route")),
    )
  );
}

async function fetchRoute(store: StoreContext, path: string): Promise<Fetched> {
  try {
    const { data } = await magento(
      ROUTE_DOCUMENT,
      { url: path },
      { store, method: "GET", timeoutMs: ROUTE_TIMEOUT_MS, retry: false },
    );
    return toLookup(path, data.route);
  } catch (error) {
    if (error instanceof MagentoServerError) {
      console.error("route query: Magento answered 500 with a GraphQL body", { path, error });
      return { ...NOT_FOUND, fault: true };
    }
    if (error instanceof MagentoGraphQLError) {
      if (isNoSuchEntity(error)) {
        console.error("route query: Magento answered no such entity", { path, error });
        return NOT_FOUND;
      }
      // "Internal server error" with no category, or any other category: not about this URL.
      console.error("route query: Magento answered with a GraphQL error", { path, error });
      return { ...NOT_FOUND, fault: true };
    }
    if (!(error instanceof MagentoUnavailable)) {
      console.error("route query failed; treating Magento as unavailable", { path, error });
    }
    return { route: { kind: "unavailable" }, timeout: isTimeout(error) };
  }
}

// ---- The runtime cache (layer 2) ------------------------------------------------------------

type StoredEntry = { key: string; route: Stored; freshUntil: number };

function storedKey(store: StoreContext, path: string): string {
  return `route:${KEY_VERSION}:${env.routeCacheScope}:${store.code}:${path}`;
}

function isStoredEntry(value: unknown, key: string): value is StoredEntry {
  if (value === null || typeof value !== "object") return false;
  const entry = value as Partial<StoredEntry>;
  return (
    entry.key === key &&
    typeof entry.freshUntil === "number" &&
    typeof entry.route === "object" &&
    entry.route !== null &&
    typeof entry.route.kind === "string"
  );
}

async function readStored(key: string): Promise<StoredEntry | null> {
  try {
    const value = await runtimeCache().get(key);
    return isStoredEntry(value, key) ? value : null;
  } catch (error) {
    console.error("route cache: read failed", { error });
    return null;
  }
}

async function writeStored(key: string, lookup: Lookup, freshUntil: number): Promise<void> {
  const entry: StoredEntry = { key, route: lookup.route, freshUntil };
  try {
    await runtimeCache().set(key, entry, { ttlSeconds: STORED_SECONDS, tags: lookup.tags });
  } catch (error) {
    console.error("route cache: write failed", { error });
  }
}

// ---- The down mark --------------------------------------------------------------------------

function markUnavailable(path: string, timeout: boolean): void {
  const now = Date.now();
  if (!timeout) {
    magentoDown.until = now + UNAVAILABLE_LIFETIME_MS;
    return;
  }
  for (const [other, at] of recentTimeouts) {
    if (at <= now - UNAVAILABLE_LIFETIME_MS) recentTimeouts.delete(other);
  }
  recentTimeouts.set(path, now);
  if (recentTimeouts.size >= 2) magentoDown.until = now + UNAVAILABLE_LIFETIME_MS;
}

function markAvailable(): void {
  magentoDown.until = 0;
  recentTimeouts.clear();
}

// ---- resolveRoute ---------------------------------------------------------------------------

async function lookUp(store: StoreContext, path: string, key: string): Promise<ResolvedRoute> {
  const times = lifetimes();
  const stored = await readStored(key);
  const now = Date.now();
  if (stored && stored.freshUntil > now) {
    remember(key, stored.route, Math.min(times.map, stored.freshUntil - now));
    return stored.route;
  }

  const fetched: Fetched =
    magentoDown.until > now
      ? { route: { kind: "unavailable" }, timeout: false }
      : await fetchRoute(store, path);
  if (fetched.route.kind === "unavailable") {
    if (!("tags" in fetched) && magentoDown.until <= now) markUnavailable(path, fetched.timeout);
    // A stale entry keeps the URL reachable while Magento is down.
    const route: ResolvedRoute = stored ? stored.route : { kind: "unavailable" };
    remember(key, route, UNAVAILABLE_LIFETIME_MS);
    return route;
  }

  markAvailable();
  // A fault may be passing: it must not replace a stored entry that keeps the URL reachable.
  if ("fault" in fetched && stored) {
    remember(key, stored.route, UNAVAILABLE_LIFETIME_MS);
    return stored.route;
  }
  const lookup = fetched as Lookup;
  const fresh = lookup.route.kind === "not-found" ? times.notFound : times.found;
  await writeStored(key, lookup, Date.now() + fresh);
  remember(key, lookup.route, Math.min(times.map, fresh));
  return lookup.route;
}

/** `path` is the normalised, decoded public path without its leading slash. */
export async function resolveRoute(store: StoreContext, path: string): Promise<ResolvedRoute> {
  // Magento counts characters; JavaScript's length counts UTF-16 units.
  if (path.length > MAX_PATH_LENGTH && [...path].length > MAX_PATH_LENGTH) {
    return { kind: "not-found" };
  }
  const key = storedKey(store, path);
  const cached = routeMap.get(key);
  if (cached && cached.until > Date.now()) return cached.route;

  const pending = inFlight.get(key);
  if (pending) return pending;

  const lookup = lookUp(store, path, key).finally(() => inFlight.delete(key));
  inFlight.set(key, lookup);
  return lookup;
}

const IGNORED_PARAMS = new Set([
  "gclid",
  "fbclid",
  "msclkid",
  "gad_source",
  "ref",
  "_ga",
  "mc_cid",
  "mc_eid",
]);

/**
 * The listing parameters that are not filters: the page, the sort and its direction, as
 * `lib/catalog/listing-url.ts` names them (that module is the browser's too, so it is not imported
 * here; tests/unit/listing-url.test.ts checks the two agree).
 */
export const NON_FILTER_PARAMS: ReadonlySet<string> = new Set(["p", "sort", "dir"]);

/**
 * The view of a category a query selects (spec 03, section 3.2): the default view without listing
 * parameters; the refine view for a page or a sort; the filtered refine view when anything else is
 * asked for, which the proxy takes to be a filter, so its shell reserves the chips' row (#577). A
 * category's filter codes are its listing's, which the proxy does not read: a parameter that turns
 * out not to be a filter gets the filtered view, whose reserved row then closes.
 */
export function listingView(search: URLSearchParams): "default" | "refine" | "filtered" {
  let view: "default" | "refine" = "default";
  for (const name of search.keys()) {
    if (name.startsWith("utm_") || IGNORED_PARAMS.has(name)) continue;
    if (!NON_FILTER_PARAMS.has(name)) return "filtered";
    view = "refine";
  }
  return view;
}

// ---- The category route's internal path segment (spec 01, section 6; D-080) -------------------
//
// A category UID is base64 (Magento's `uid`, "Mw==" for ID 3). Written into the path with its "="
// escaped, a page that generateStaticParams prerendered is never found: Next.js 16.4 stores it under
// the param as returned ("Mw==") but looks the request up by the params encoded once more. So the
// segment is the UID in base64url without padding, which needs no escaping. Any other UID is escaped
// behind a "~", which base64url never holds, so the two forms cannot be confused.

const CANONICAL_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const OTHER_UID = "~";

/** The path segment for a category UID. */
export function categoryParam(uid: string): string {
  if (uid === "" || !CANONICAL_BASE64.test(uid)) return OTHER_UID + encodeURIComponent(uid);
  return uid.replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

/** The category UID a path segment names: the inverse of `categoryParam`. */
export function categoryUid(param: string): string {
  if (param.startsWith(OTHER_UID)) return decodeURIComponent(param.slice(OTHER_UID.length));
  const base64 = param.replace(/-/g, "+").replace(/_/g, "/");
  return base64 + "=".repeat((4 - (base64.length % 4)) % 4);
}
