import { readdirSync } from "node:fs";
import path from "node:path";

import { expect } from "@playwright/test";
import type { APIResponse, Page, Response } from "@playwright/test";

import { cartCount } from "./cart";

// The leak test (P5-6, spec 10 section 4 item 1, D-181): the route table every leak spec reads, and
// the two-visitor sweep. The table names every route file under app/ (a page or a route handler);
// `leak.spec.ts` fails when a file is added or removed without a row here, so a new route is either
// covered or excluded with its reason.

/** What a response's `Cache-Control` may be. */
export type CacheKind =
  /** Next.js's prerendered page: `s-maxage=…` for a shared cache, never `private`. */
  | "shared"
  /** A request-time page: `private` and `no-store`, nothing a shared cache keeps. */
  | "private"
  /** A route handler's own `no-store`. */
  | "no-store"
  /** The search suggestions' CDN rule (spec 03 section 4): `public, s-maxage=60`. */
  | "suggest"
  /** A static metadata file (the favicon): `public, max-age=0, must-revalidate`. */
  | "file"
  /** No `Cache-Control` at all (the proxy's redirects, `next start`'s metadata files). */
  | "none";

export type Probe = {
  readonly url: string;
  readonly method?: "GET" | "POST";
  /** The status a request with no cookie at all gets. */
  readonly status: number;
  readonly cache: CacheKind;
  /** Where a redirect goes. */
  readonly location?: string;
  /**
   * Whether a request with the visitors' cookies is checked too: the same status and
   * `Cache-Control`, and for a shared page the same bytes. False where a session makes the page
   * read the customer (the account), which the two-visitor test covers with real sessions.
   */
  readonly withCookies?: boolean;
  /** A 404 with no body is right too: the handler's secret is not set (CI's build). */
  readonly unconfigured?: boolean;
};

export type LeakRoute = {
  /** The route file, relative to app/. */
  readonly file: string;
  readonly probes?: readonly Probe[];
  /** Covered by another row's probes: the same request renders it. */
  readonly sameAs?: string;
  /** Why the leak test does not request it. */
  readonly excluded?: string;
};

// Product of every type (Shubo_E2eFixtures: the URL key is the SKU in lower case).
const PRODUCTS = [
  "/e2e-simple",
  "/e2e-config",
  "/e2e-bundle",
  "/e2e-grouped",
  "/e2e-virtual",
  "/e2e-download",
  "/e2e-custom",
];

const SHOP = "[store]/(shop)";
const EDITOR = "[store]/(editor)/editor";

const shared = (url: string): Probe => ({ url, status: 200, cache: "shared" });
const requestTime = (url: string): Probe => ({ url, status: 200, cache: "private" });
const toSignIn = (url: string, next = url): Probe => ({
  url,
  status: 302,
  cache: "none",
  location: `/sign-in?next=${encodeURIComponent(next)}`,
  withCookies: false,
});

export const ROUTES: readonly LeakRoute[] = [
  { file: `${SHOP}/page.tsx`, probes: [shared("/")] },
  { file: `${SHOP}/x-cms/[...identifier]/page.tsx`, probes: [shared("/e2e-cms")] },
  {
    file: `${SHOP}/x-category/[uid]/page.tsx`,
    probes: [requestTime("/e2e"), requestTime("/e2e/paging")],
  },
  {
    file: `${SHOP}/x-category/[uid]/refine/page.tsx`,
    probes: [requestTime("/e2e/paging?color=4")],
  },
  { file: `${SHOP}/x-category/[uid]/@count/page.tsx`, sameAs: `${SHOP}/x-category/[uid]/page.tsx` },
  {
    file: `${SHOP}/x-category/[uid]/@count/refine/page.tsx`,
    sameAs: `${SHOP}/x-category/[uid]/refine/page.tsx`,
  },
  { file: `${SHOP}/x-product/[urlKey]/page.tsx`, probes: PRODUCTS.map(requestTime) },
  { file: `${SHOP}/search/page.tsx`, probes: [requestTime("/search")] },
  {
    file: `${SHOP}/search/x-query/[query]/page.tsx`,
    probes: [requestTime("/search?q=downloadable")],
  },
  {
    file: "api/search/suggest/route.ts",
    probes: [
      { url: "/api/search/suggest?q=ab", status: 200, cache: "suggest" },
      { url: "/api/search/suggest?q=downloadable", status: 200, cache: "suggest" },
    ],
  },
  { file: `${SHOP}/contact/page.tsx`, probes: [shared("/contact")] },
  { file: `${SHOP}/cart/page.tsx`, probes: [requestTime("/cart")] },
  { file: `${SHOP}/sign-in/page.tsx`, probes: [shared("/sign-in")] },
  {
    // Without a cart cookie the proxy sends the visitor to the cart; with one, the quote is read at
    // request time (P6-13).
    file: "[store]/(checkout)/checkout/page.tsx",
    probes: [
      { url: "/checkout", status: 302, cache: "none", location: "/cart", withCookies: false },
    ],
  },
  {
    // With a session the page reads the customer's order by its number (P6-9), as the account does:
    // the two-visitor test covers that with real sessions.
    file: `${SHOP}/checkout/confirmation/[number]/page.tsx`,
    probes: [{ ...requestTime("/checkout/confirmation/000000123"), withCookies: false }],
  },

  { file: `${SHOP}/register/page.tsx`, probes: [shared("/register")] },
  { file: `${SHOP}/forgot-password/page.tsx`, probes: [shared("/forgot-password")] },
  { file: `${SHOP}/signed-out/page.tsx`, probes: [shared("/signed-out")] },
  {
    file: `${SHOP}/customer/account/createPassword/page.tsx`,
    probes: [shared("/customer/account/createPassword")],
  },
  {
    file: `${SHOP}/customer/account/route.ts`,
    probes: [{ url: "/customer/account", status: 302, cache: "no-store", location: "/account" }],
  },
  {
    file: `${SHOP}/customer/account/[...path]/route.ts`,
    probes: [
      { url: "/customer/account/login", status: 302, cache: "no-store", location: "/account" },
    ],
  },
  {
    file: `${SHOP}/customer/account/confirm/route.ts`,
    probes: [
      {
        url: "/customer/account/confirm",
        status: 303,
        cache: "no-store",
        location: "/sign-in?confirmed=0",
      },
    ],
  },
  { file: `${SHOP}/newsletter/confirmed/page.tsx`, probes: [shared("/newsletter/confirmed")] },
  { file: `${SHOP}/newsletter/link-failed/page.tsx`, probes: [shared("/newsletter/link-failed")] },
  {
    file: `${SHOP}/newsletter/link-invalid/page.tsx`,
    probes: [shared("/newsletter/link-invalid")],
  },
  {
    file: `${SHOP}/newsletter/unsubscribed/page.tsx`,
    probes: [shared("/newsletter/unsubscribed")],
  },
  {
    file: `${SHOP}/newsletter/subscriber/confirm/[[...link]]/route.ts`,
    probes: [
      {
        url: "/newsletter/subscriber/confirm",
        status: 303,
        cache: "no-store",
        location: "/newsletter/link-invalid",
      },
    ],
  },
  {
    file: `${SHOP}/newsletter/subscriber/unsubscribe/[[...link]]/route.ts`,
    probes: [
      {
        url: "/newsletter/subscriber/unsubscribe",
        status: 303,
        cache: "no-store",
        location: "/newsletter/link-invalid",
      },
    ],
  },
  // "Find a guest order" (P6-9): the form without `?order=`; an order only with the cookie that
  // holds its token, which the visitors' cookies do not.
  {
    file: `${SHOP}/sales/guest/view/page.tsx`,
    probes: [requestTime("/sales/guest/view"), requestTime("/sales/guest/view?order=000000123")],
  },
  // The page Magento's cancellation link opens (D-208); a link that is not whole asks Magento nothing.
  {
    file: `${SHOP}/sales/guest/cancel/page.tsx`,
    probes: [requestTime("/sales/guest/view/?action=cancel"), requestTime("/sales/guest/cancel")],
  },
  {
    file: `${SHOP}/downloadable/download/[...link]/route.ts`,
    probes: [
      { url: "/downloadable/download/sample/sample_id/999999/", status: 404, cache: "none" },
    ],
  },
  { file: `${SHOP}/account/page.tsx`, probes: [toSignIn("/account")] },
  { file: `${SHOP}/account/orders/page.tsx`, probes: [toSignIn("/account/orders")] },
  {
    file: `${SHOP}/account/orders/[number]/page.tsx`,
    probes: [toSignIn("/account/orders/000000001")],
  },
  { file: `${SHOP}/account/addresses/page.tsx`, probes: [toSignIn("/account/addresses")] },
  { file: `${SHOP}/account/addresses/new/page.tsx`, probes: [toSignIn("/account/addresses/new")] },
  { file: `${SHOP}/account/addresses/[id]/page.tsx`, probes: [toSignIn("/account/addresses/1")] },
  { file: `${SHOP}/account/profile/page.tsx`, probes: [toSignIn("/account/profile")] },
  { file: `${SHOP}/account/newsletter/page.tsx`, probes: [toSignIn("/account/newsletter")] },
  { file: `${SHOP}/account/wishlist/page.tsx`, probes: [toSignIn("/account/wishlist")] },
  { file: `${SHOP}/account/downloads/page.tsx`, probes: [toSignIn("/account/downloads")] },
  {
    file: `${SHOP}/account/downloads/file/[key]/route.ts`,
    probes: [
      { ...toSignIn("/account/downloads/file/AbC-1_2,3", "/account/downloads"), method: "POST" },
    ],
  },
  {
    file: `${SHOP}/unavailable-page/route.ts`,
    // Internal: the proxy rewrites to it only when Magento cannot answer (magento-down.spec.ts); a
    // request for its own path is a 404.
    probes: [{ url: "/unavailable-page", status: 404, cache: "private" }],
  },
  {
    file: `${SHOP}/x-design/page.tsx`,
    excluded:
      "the design-system preview: served only with DESIGN_PREVIEW=1 on a local deployment, never in the browser-test build; it holds no customer data",
  },
  {
    file: `${EDITOR}/[type]/[id]/page.tsx`,
    probes: [{ url: "/editor/cms-page/2", status: 404, cache: "private" }],
  },
  {
    file: `${EDITOR}/preview/[type]/[id]/page.tsx`,
    probes: [{ url: "/editor/preview/cms-page/2", status: 404, cache: "private" }],
  },
  {
    file: `${EDITOR}/enter/route.ts`,
    probes: [{ url: "/editor/enter", status: 400, cache: "no-store" }],
  },
  {
    file: `${EDITOR}/api/products/route.ts`,
    probes: [{ url: "/editor/api/products?q=e2e", status: 401, cache: "no-store" }],
  },
  {
    file: `${EDITOR}/api/products/by-sku/route.ts`,
    probes: [{ url: "/editor/api/products/by-sku?sku=E2E-SIMPLE", status: 401, cache: "no-store" }],
  },
  {
    file: `${EDITOR}/api/categories/route.ts`,
    probes: [{ url: "/editor/api/categories", status: 401, cache: "no-store" }],
  },
  {
    file: `${EDITOR}/api/categories/by-uid/route.ts`,
    probes: [{ url: "/editor/api/categories/by-uid?uid=Mw", status: 401, cache: "no-store" }],
  },
  {
    file: `${EDITOR}/api/cms-pages/route.ts`,
    probes: [{ url: "/editor/api/cms-pages", status: 401, cache: "no-store" }],
  },
  {
    file: `${EDITOR}/api/upload/route.ts`,
    probes: [{ url: "/editor/api/upload", method: "POST", status: 401, cache: "no-store" }],
  },
  {
    file: "api/revalidate/route.ts",
    probes: [
      {
        url: "/api/revalidate",
        method: "POST",
        status: 401,
        cache: "no-store",
        unconfigured: true,
      },
    ],
  },
  {
    file: "api/revalidate/manual/route.ts",
    probes: [
      {
        url: "/api/revalidate/manual",
        method: "POST",
        status: 401,
        cache: "no-store",
        unconfigured: true,
      },
    ],
  },
  {
    file: "api/ops/maintenance/route.ts",
    probes: [
      {
        url: "/api/ops/maintenance",
        method: "POST",
        status: 401,
        cache: "no-store",
        unconfigured: true,
      },
    ],
  },
  { file: "favicon.ico", probes: [{ url: "/favicon.ico", status: 200, cache: "file" }] },
  { file: "robots.txt/route.ts", probes: [{ url: "/robots.txt", status: 200, cache: "none" }] },
  { file: "sitemap.xml/route.ts", probes: [{ url: "/sitemap.xml", status: 200, cache: "none" }] },
  {
    file: "sitemap/[...shard]/route.ts",
    probes: [
      { url: "/sitemap/categories.xml", status: 200, cache: "none" },
      { url: "/sitemap/cms.xml", status: 200, cache: "none" },
    ],
  },
];

// What Next.js serves from a file in app/: a page, a route handler, or a metadata file (its file
// conventions: sitemap, robots, manifest, favicon and the icon and image files, static or generated).
const ROUTE_FILE =
  /^(?:(?:page|route)\.[jt]sx?|(?:sitemap|robots|manifest)\.(?:[jt]sx?|xml|txt|json|webmanifest)|favicon\.ico|(?:icon|apple-icon|opengraph-image|twitter-image)\d*\.(?:[jt]sx?|ico|jpe?g|png|gif|svg))$/;

/** Every page, route handler and metadata file under app/, relative to it. */
export function appRouteFiles(): string[] {
  const root = path.join(process.cwd(), "app");
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      // The test-only pages scripts/e2e.mjs copies in for a browser-test build (D-053).
      if (entry.isDirectory() && entry.name === "(e2e-fixture)") continue;
      if (entry.isDirectory()) walk(full);
      else if (ROUTE_FILE.test(entry.name)) {
        found.push(path.relative(root, full).split(path.sep).join("/"));
      }
    }
  };
  walk(root);
  return found.sort();
}

/** Checks a response's `Cache-Control` against its kind. */
export function expectCache(response: APIResponse | Response, kind: CacheKind, label: string) {
  const value = response.headers()["cache-control"];
  switch (kind) {
    case "shared":
      expect(value, label).toMatch(/(^|, )s-maxage=\d+/);
      expect(value, label).not.toMatch(/private|no-store/);
      return;
    case "private":
      expect(value, label).toMatch(/(^|, )private(,|$)/);
      expect(value, label).toMatch(/(^|, )no-store(,|$)/);
      expect(value, label).not.toMatch(/public|s-maxage/);
      return;
    case "no-store":
      expect(value, label).toBe("no-store");
      return;
    case "suggest":
      expect(value, label).toBe("public, s-maxage=60");
      return;
    case "file":
      expect(value, label).toBe("public, max-age=0, must-revalidate");
      return;
    case "none":
      expect(value, label).toBeUndefined();
  }
}

// ---- The two-visitor sweep ----------------------------------------------------------------------

/** A response that held markers of another visitor's. */
export type Hit = {
  readonly visit: string;
  readonly url: string;
  readonly status: number;
  readonly labels: readonly string[];
};

/**
 * One line of a hit for the log: whose markers, which, where. Every one of the other's values in the
 * URL is replaced by its label, so nothing of theirs is printed (the log is public).
 */
export function describeHit(visitor: Visitor, other: Visitor, hit: Hit): string {
  const mask = (text: string) =>
    Object.entries(other.markers).reduce(
      (masked, [label, value]) => masked.split(value).join(`<${label}>`),
      decodeURIComponentSafe(text),
    );
  return `${visitor.name} got ${other.name}'s ${hit.labels.join(", ")} in ${mask(hit.url)} (${hit.status}, visit ${mask(hit.visit)})`;
}

/** One response a visitor's browser received from the storefront, with its text. */
type Received = {
  readonly visit: string;
  readonly url: string;
  readonly status: number;
  readonly cacheControl: string | undefined;
  /** A Server Action's answer (a POST marked `Next-Action`). */
  readonly action: boolean;
  /** Playwright's resource type of the request: `document`, `fetch`, … */
  readonly kind: string;
  readonly text: string;
};

const TEXT_TYPES = /text\/html|text\/x-component|application\/json|text\/plain|xml/;

/** A browser context of the test, and what identifies its customer or guest session. */
export class Visitor {
  readonly received: Received[] = [];
  /** Every `Set-Cookie` this visitor's browser received, by URL and cookie name. */
  readonly setCookies: string[] = [];
  private pending: Promise<void>[] = [];
  private visit = "";

  constructor(
    readonly name: string,
    readonly page: Page,
    /** The storefront's origin: only its responses are kept. */
    private readonly origin: string,
    /** Strings that only this visitor's data or session contains. */
    readonly markers: Readonly<Record<string, string>>,
    /** The badge's count this visitor's cart has. */
    public cartCount: string,
    /** Checks this visitor's own state on a page (the wishlist heart). */
    readonly onPage: (url: string) => Promise<void> = async () => {},
  ) {
    page.on("response", (response) => this.pending.push(this.keep(response)));
    page.on("request", () => (this.inFlight += 1));
    const done = () => (this.inFlight = Math.max(0, this.inFlight - 1));
    page.on("requestfinished", done);
    page.on("requestfailed", done);
  }

  private inFlight = 0;

  /**
   * Waits until no request has been in flight for half a second (the holes, the prefetches and the
   * badge's summary): Playwright's `networkidle` waits its whole timeout after a Back.
   */
  private async quiet() {
    const deadline = Date.now() + 15_000;
    let since = Date.now();
    while (Date.now() < deadline) {
      if (this.inFlight > 0) since = Date.now();
      else if (Date.now() - since >= 500) return;
      await this.page.waitForTimeout(50);
    }
  }

  private async keep(response: Response) {
    const visit = this.visit;
    const url = new URL(response.url());
    if (url.origin !== this.origin) return;
    // `headers()` leaves out the cookie headers; `allHeaders()` has them.
    const setCookie = (await response.allHeaders().catch(() => ({}) as Record<string, string>))[
      "set-cookie"
    ];
    if (setCookie) {
      for (const line of setCookie.split("\n")) {
        this.setCookies.push(`${url.pathname}: ${line.split("=")[0]}`);
      }
    }
    if (url.pathname.startsWith("/_next/static/")) return;
    const type = response.headers()["content-type"] ?? "";
    // A redirect has no body; anything else that carries text is read, or listed as unread.
    if (response.status() >= 300 && response.status() < 400) return;
    if (!TEXT_TYPES.test(type)) return;
    const entry = {
      visit,
      url: url.pathname + url.search,
      status: response.status(),
      cacheControl: response.headers()["cache-control"],
      action: Boolean(response.request().headers()["next-action"]),
      kind: response.request().resourceType(),
    };
    try {
      this.received.push({ ...entry, text: await response.text() });
    } catch {
      this.unread.push(entry);
    }
  }

  /**
   * Responses whose body the browser no longer had when it was read: a prefetch the next page load
   * cancelled. A document or a Server Action answer among them fails `expectNoLeak`, which cannot
   * search what it cannot read.
   */
  readonly unread: Omit<Received, "text">[] = [];

  /** The badge shows this visitor's own count, and `onPage` its own state, on the page now open. */
  private async checkPage(url: string) {
    const badge = cartCount(this.page).first();
    await expect(badge, `${this.name}'s badge on ${url}`).toBeVisible();
    await expect(badge, `${this.name}'s badge on ${url}`).toHaveText(this.cartCount);
    await this.onPage(url);
  }

  /** Loads `url` as a document, waits for its holes, prefetches and summaries, and checks the badge. */
  async load(url: string) {
    this.visit = url;
    await this.page.goto(url);
    await this.settle();
    await this.checkPage(url);
  }

  /** Presses Back and waits as `load` does. */
  async back(label: string) {
    this.visit = `back: ${label}`;
    await this.page.goBack();
    await this.settle();
    const now = new URL(this.page.url());
    await this.checkPage(now.pathname + now.search);
  }

  async settle() {
    await this.page.waitForLoadState("load");
    await this.quiet();
    await this.flush();
  }

  async flush() {
    const pending = this.pending;
    this.pending = [];
    await Promise.all(pending);
  }

  /**
   * The responses that hold any of `markers`, by the markers' labels (never their values: the log
   * is public). `counted` are leaks. `excused` are hits of a marker that the response's own URL names
   * (the visitor asked for it: A's order number in B's request for A's order page, which the page
   * echoes, or in the guest's sign-in redirect's `next`); only that marker, only that response. A
   * spec asserts exactly which excused hits it expects, so the exclusion cannot hide anything else.
   */
  found(markers: Readonly<Record<string, string>>) {
    const counted: Hit[] = [];
    const excused: Hit[] = [];
    for (const entry of this.received) {
      const sent = decodeURIComponentSafe(entry.url);
      const hit = (labels: string[]) => ({
        visit: entry.visit,
        url: entry.url,
        status: entry.status,
        labels,
      });
      const inText = Object.entries(markers).filter(([, value]) => entry.text.includes(value));
      const mine = inText.filter(([, value]) => !sent.includes(value)).map(([label]) => label);
      const echoed = inText.filter(([, value]) => sent.includes(value)).map(([label]) => label);
      if (mine.length) counted.push(hit(mine));
      if (echoed.length) excused.push(hit(echoed));
    }
    return { counted, excused };
  }

  /** The responses that hold this visitor's own data. */
  ownResponses() {
    const values = Object.values(this.markers);
    return this.received.filter((entry) => values.some((m) => entry.text.includes(m)));
  }
}

/**
 * Every visitor loads every URL, each URL started by the next visitor in turn, so each one in turn
 * reads what another has just warmed; then each presses Back through its last pages.
 */
export async function sweep(visitors: readonly Visitor[], urls: readonly string[], backs = 3) {
  for (const [index, url] of urls.entries()) {
    for (let turn = 0; turn < visitors.length; turn++) {
      await visitors[(index + turn) % visitors.length]!.load(url);
    }
  }
  for (const visitor of visitors) {
    for (let step = 1; step <= backs; step++) await visitor.back(`step ${step}`);
  }
}

/**
 * Nothing of one visitor reached the other, and every Server Action answer and every response that
 * holds a visitor's own data is one no shared cache keeps. `expectOwn` names the URLs whose responses must show the visitor's
 * own data, so the search for the other's markers is not vacuous.
 */
export function expectNoLeak(visitors: readonly Visitor[], expectOwn: Map<Visitor, string[]>) {
  for (const visitor of visitors) {
    for (const other of visitors) {
      if (other === visitor) continue;
      // One line per response, so the report fits the tail of a log that keeps only its end.
      const leaks = visitor
        .found(other.markers)
        .counted.map((hit) => describeHit(visitor, other, hit));
      expect(leaks, `${visitor.name} received:\n${leaks.join("\n")}\n`).toEqual([]);
    }
    expect(
      visitor.unread.filter((entry) => entry.kind === "document" || entry.action),
      `${visitor.name}: documents and Server Action answers whose body could not be read`,
    ).toEqual([]);
    // A Server Action answers one visitor (the badge's summary, the wishlist's state): never kept.
    for (const entry of visitor.received.filter((received) => received.action)) {
      const label = `${visitor.name}'s Server Action answer on ${entry.visit}`;
      expect(entry.cacheControl ?? "", label).toMatch(/no-store/);
      expect(entry.cacheControl ?? "", label).not.toMatch(/public|s-maxage/);
    }
    for (const entry of visitor.ownResponses()) {
      const label = `${visitor.name}'s data in ${entry.url} (visit ${entry.visit})`;
      expect(entry.cacheControl ?? "", label).toMatch(/no-store/);
      expect(entry.cacheControl ?? "", label).not.toMatch(/public|s-maxage/);
    }
    for (const url of expectOwn.get(visitor) ?? []) {
      expect(
        visitor.ownResponses().some((entry) => entry.visit === url),
        `${visitor.name} saw their own data on ${url}`,
      ).toBe(true);
    }
  }
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
