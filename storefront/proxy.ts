import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { categoryParam, hasListingParams, resolveRoute } from "@/lib/catalog/request";
import { env } from "@/lib/config/env";
import {
  DOWNLOAD_PREFIX,
  PURCHASED_FILE_PREFIX,
  parseSamplePath,
  purchasedFileKey,
} from "@/lib/downloads/request";
import {
  isSearchable,
  normaliseQuery,
  QUERY_PARAM,
  querySegment,
  SEARCH_PATH,
} from "@/lib/search/request";
import { hasCartCookie, hasEditorCookie, hasSessionCookie } from "@/lib/session/request";
import { storeCodes, storeFromHost } from "@/lib/store/request";
import type { StoreContext } from "@/lib/store/request";

// The proxy pipeline of spec 02, section 5. Magento owns the URL space; code owns the paths below.

const INTERNAL_PREFIXES = [
  "x-product",
  "x-category",
  "x-cms",
  "not-found-page",
  "unavailable-page",
  "x-design",
];

// Magento's e-mail links (spec 05): served by our own routes under these paths, unchanged, because
// Magento's paths contain capitals and trailing segments.
const EMAIL_LINK_PREFIXES = ["/customer/", "/newsletter/", "/sales/", "/shipping/"];

// The guest's cancellation link (P6-9): Magento puts it on the guest order page's path with
// `action=cancel`; a page cannot act on a GET, so it goes to its route handler, its query unchanged.
const GUEST_ORDER_VIEW = /^\/sales\/guest\/view\/?$/;
const GUEST_CANCEL_LINK = "/sales/guest/cancel";

const CODE_OWNED = new Set([
  "search",
  "cart",
  "checkout",
  "account",
  "sign-in",
  "register",
  "forgot-password",
  "signed-out",
  "contact",
  "editor",
]);

// The editor's pages (spec 04, section 6): the editor and its full-page preview (P3-10); any other
// path under /editor but its entry and its API is a 404.
/** The largest page or block ID Magento can store (`lib/cms/entity.ts`, `editorEntity`). */
const MAX_ENTITY_ID = 2_147_483_647;
const EDITOR_PAGE = /^\/editor\/(?:preview\/)?(?:cms-page|cms-block)\/[1-9]\d{0,9}$/;
// The editor's route handlers (spec 04, section 6). They check the session themselves and answer a
// request without one with a 401 in JSON, which a picker in an open editor can show.
const EDITOR_API =
  /^\/editor\/api\/(?:products|products\/by-sku|categories|categories\/by-uid|cms-pages|upload)$/;

/** A Server Action call: a POST to the page that holds the action, marked by Next.js. */
function isServerAction(request: NextRequest): boolean {
  return request.method === "POST" && request.headers.has("next-action");
}

// A path whose last segment has a file extension is never Magento's (its URLs have no suffix). The
// app's own files skip the proxy by the matcher; the metadata files below pass through it; any other
// such path is a 404, answered by the one not-found route instead of being rendered under [store]
// with its first segment as a store code, which would cache one entry per name (#195, D-072).
const APP_FILE =
  /^\/(?:manifest\.(?:json|webmanifest)|(?:icon|apple-icon|opengraph-image|twitter-image)[\w-]*\.\w+)$/;

function hasFileExtension(pathname: string): boolean {
  return /\.[^/]*$/.test(pathname);
}

// The design-system preview (spec 07, section 4): only with DESIGN_PREVIEW=1 on a local deployment.
const DESIGN_PREVIEW_PATH = "/design-preview";

// Magento stores request paths decoded, so lookups and case folding work on the decoded path.
function decodePath(pathname: string): string | null {
  try {
    return pathname.split("/").map(decodeURIComponent).join("/");
  } catch {
    return null;
  }
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function normalise(path: string): string {
  const collapsed = path.replace(/\/{2,}/g, "/").toLowerCase();
  return collapsed.length > 1 && collapsed.endsWith("/") ? collapsed.slice(0, -1) : collapsed;
}

function firstSegment(path: string): string {
  return path.split("/")[1] ?? "";
}

function isInternal(path: string): boolean {
  const first = firstSegment(path);
  return INTERNAL_PREFIXES.includes(first) || storeCodes.includes(first);
}

function rewrite(request: NextRequest, store: StoreContext, internalPath: string) {
  const url = request.nextUrl.clone();
  url.pathname = `/${store.code}${internalPath}`;
  return NextResponse.rewrite(url);
}

// A rewrite's status is not kept when the target is prerendered (D-038): the 404 comes from the
// target having no route (global-not-found.tsx renders it), the 503 from the unavailable-page handler.
function notFound(request: NextRequest, store: StoreContext) {
  return rewrite(request, store, "/not-found-page");
}

function unavailable(request: NextRequest, store: StoreContext) {
  return rewrite(request, store, "/unavailable-page");
}

/**
 * `path` is decoded; the incoming query string is merged in, and a parameter the target sets wins.
 * Null when the target would leave the site.
 */
function redirect(request: NextRequest, path: string, query: string, status: 301 | 302) {
  const incoming = new URL(request.url);
  const url = new URL(encodePath(path) + query, incoming);
  if (url.origin !== incoming.origin) {
    console.error("proxy: redirect target leaves the site", { path });
    return null;
  }
  for (const [name, value] of incoming.searchParams) {
    if (!url.searchParams.has(name)) url.searchParams.append(name, value);
  }
  return NextResponse.redirect(url, status);
}

/**
 * A searchable query goes to the route that holds it in its path (D-078, as `querySegment`), so that route's layout,
 * with the filter panel, stays mounted while the query's filter, sort and page links change only
 * its page. The query string is kept: the page reads its listing parameters from it.
 */
function search(request: NextRequest, store: StoreContext, path: string) {
  if (path !== SEARCH_PATH) return notFound(request, store);
  const query = normaliseQuery(request.nextUrl.searchParams.get(QUERY_PARAM));
  if (!isSearchable(query)) return rewrite(request, store, SEARCH_PATH);
  return rewrite(request, store, `${SEARCH_PATH}/x-query/${querySegment(query)}`);
}

function codeOwned(request: NextRequest, store: StoreContext, path: string) {
  const first = firstSegment(path);
  if (first === "search") return search(request, store, path);
  if (first === "account" && !hasSessionCookie(request)) {
    const next = path + request.nextUrl.search;
    return NextResponse.redirect(
      new URL(`/sign-in?next=${encodeURIComponent(next)}`, request.url),
      302,
    );
  }
  if (
    first === "checkout" &&
    !path.startsWith("/checkout/confirmation/") &&
    !hasCartCookie(request) &&
    // A step's action whose cookie is gone goes on: it answers that the cart is gone, and the page
    // reloads, where a redirect would reach the form as an unknown failure.
    !isServerAction(request)
  ) {
    return NextResponse.redirect(new URL("/cart", request.url), 302);
  }
  if (first === "editor" && path !== "/editor/enter" && !EDITOR_API.test(path)) {
    if (!EDITOR_PAGE.test(path)) return notFound(request, store);
    // An ID above Magento's (a signed 32-bit column), which the page would answer with its
    // not-found view after its shell, with status 200.
    if (Number(path.slice(path.lastIndexOf("/") + 1)) > MAX_ENTITY_ID) {
      return notFound(request, store);
    }
    // A Server Action from an open editor whose cookie has run out goes on: it finds no session and
    // answers "expired" itself (D-086), where a 404 would reach the editor as an unknown failure.
    if (!hasEditorCookie(request) && !isServerAction(request)) return notFound(request, store);
  }
  return rewrite(request, store, encodePath(path));
}

export async function proxy(request: NextRequest) {
  const store = storeFromHost(request.headers.get("host"));
  const { pathname, search } = request.nextUrl;

  if (EMAIL_LINK_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    if (
      GUEST_ORDER_VIEW.test(pathname) &&
      request.nextUrl.searchParams.get("action") === "cancel"
    ) {
      return rewrite(request, store, GUEST_CANCEL_LINK);
    }
    return rewrite(request, store, pathname);
  }

  // Magento's sample files, on the paths it builds (D-145): unchanged, to the route that streams
  // them. Any other path under it (a purchased link's, #262) goes on like any path, to a 404.
  if (pathname.startsWith(DOWNLOAD_PREFIX) && parseSamplePath(pathname)) {
    return rewrite(request, store, pathname);
  }

  // A purchased file (D-177): its key is case-sensitive, so the path goes on as it is, never
  // case-folded below; without a session, sign-in, back to the downloads.
  const purchased = purchasedFileKey(pathname);
  if (purchased !== null) {
    if (!hasSessionCookie(request)) {
      return NextResponse.redirect(
        new URL(`/sign-in?next=${encodeURIComponent("/account/downloads")}`, request.url),
        302,
      );
    }
    return rewrite(request, store, `${PURCHASED_FILE_PREFIX}${purchased}`);
  }

  if (hasFileExtension(pathname)) {
    // A store-code prefix is an internal URL, such as the browser-test pages' (D-053).
    if (APP_FILE.test(pathname) || storeCodes.includes(firstSegment(pathname))) {
      return NextResponse.next();
    }
    return notFound(request, store);
  }

  const decoded = decodePath(pathname);
  if (decoded === null) return notFound(request, store);

  const path = normalise(decoded);
  if (path !== decoded) {
    return NextResponse.redirect(new URL(encodePath(path) + search, request.url), 301);
  }

  if (isInternal(path)) return notFound(request, store);

  if (path === "/") return rewrite(request, store, "");
  if (CODE_OWNED.has(firstSegment(path))) return codeOwned(request, store, path);

  if (path === DESIGN_PREVIEW_PATH && env.designPreview) {
    return rewrite(request, store, "/x-design");
  }

  const route = await resolveRoute(store, path.slice(1));
  switch (route.kind) {
    case "redirect":
      return redirect(request, route.path, route.query, route.status) ?? notFound(request, store);
    case "product":
      return rewrite(request, store, `/x-product/${encodeURIComponent(route.urlKey)}`);
    case "category": {
      const view = hasListingParams(request.nextUrl.searchParams) ? "/refine" : "";
      return rewrite(request, store, `/x-category/${categoryParam(route.uid)}${view}`);
    }
    case "cms":
      return rewrite(request, store, `/x-cms/${encodePath(route.identifier)}`);
    case "not-found":
      return notFound(request, store);
    case "unavailable":
      return unavailable(request, store);
  }
}

export const config = {
  matcher: [
    // Vercel BotID's script and proxy (`withBotId` in next.config.ts rewrites them to Vercel's API;
    // the prefix is the package's own, D-111) pass by untouched.
    "/((?!_next/static/|_next/image|\\.well-known/|api/|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$|sitemap/.*\\.xml$|149e9513-01fa-4fb0-aad4-566afd725d1b/).*)",
  ],
};
