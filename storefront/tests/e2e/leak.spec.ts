import { expect, request, test } from "@playwright/test";
import type { APIRequestContext, APIResponse, BrowserContext } from "@playwright/test";

import { setCartCookie } from "./support/cart";
import { editorEntryCode } from "./support/editor";
import { ROUTES, appRouteFiles, expectCache } from "./support/leak";
import type { Probe } from "./support/leak";
import { setSessionCookie } from "./support/session";

// The leak test's no-cookie half (P5-6, spec 10 section 4 item 1, D-181), in both projects: CI's
// fixture origin on every pull request, local Magento in the Magento check. The two-visitor half,
// with real sessions, is `magento/leak.spec.ts`; `fixture-origin/leak.spec.ts` runs its cart part
// on the recordings.
//
// - Every route file under app/ is in the table (support/leak.ts), covered or excluded with a reason.
// - A request with no cookie gets the public answer: the table's status and Cache-Control, and
//   never `Set-Cookie`. The same request with a session and a cart cookie gets the same status and
//   Cache-Control, and a page a shared cache keeps (`s-maxage`) is byte for byte the same: the
//   cached shell never depends on who asked first.
// - Spec 05 check 1: anonymous browsing of the home, category, product, CMS and search pages
//   leaves the browser with no cookie.
// - The editor: a page an editor has open is a 404 for a visitor without the editor's cookie.

const BOARD_CART = "e2e-board-cart";

test("every route file under app/ is covered or excluded", () => {
  const rows = ROUTES.map((route) => route.file).sort();
  expect(new Set(rows).size, "a route file listed twice").toBe(rows.length);
  expect(rows).toEqual(appRouteFiles());
  for (const route of ROUTES) {
    const ways = [route.probes, route.sameAs, route.excluded].filter(Boolean).length;
    expect(ways, `${route.file}: probes, sameAs or excluded, exactly one`).toBe(1);
    if (route.sameAs) expect(rows, route.file).toContain(route.sameAs);
  }
});

function send(context: APIRequestContext, probe: Probe, origin: string, headers = {}) {
  const options = { headers: { ...headers }, maxRedirects: 0 };
  if (probe.method === "POST") {
    return context.post(probe.url, { ...options, headers: { ...headers, Origin: origin } });
  }
  return context.get(probe.url, options);
}

function expectNoSetCookie(response: APIResponse, label: string) {
  const set = response.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie");
  expect(
    set.map((h) => h.value.split("=")[0]),
    `${label}: Set-Cookie`,
  ).toEqual([]);
}

async function withCookies(context: BrowserContext, baseURL: string) {
  await setSessionCookie(context, baseURL);
  await setCartCookie(context, BOARD_CART, baseURL);
}

test("a request with no cookie gets the public answer and no cookie; one with cookies, the same headers", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const origin = new URL(baseURL!).origin;
  const bare = await request.newContext({ baseURL });
  const signed = await browser.newContext({ baseURL });
  await withCookies(signed, baseURL!);
  const probes = ROUTES.flatMap((route) => route.probes ?? []);
  for (const probe of probes) {
    const label = `${probe.method ?? "GET"} ${probe.url}`;
    const response = await send(bare, probe, origin);
    if (probe.unconfigured && response.status() === 404) {
      expect(await response.text(), label).toBe("");
      expectCache(response, "none", label);
    } else {
      expect(response.status(), label).toBe(probe.status);
      expectCache(response, probe.cache, label);
    }
    expectNoSetCookie(response, label);
    if (probe.location !== undefined) {
      expect(response.headers()["location"], label).toBe(probe.location);
    }
    // A client navigation's payload of the same page (Next.js redirects a bare RSC request to the
    // URL with its `_rsc` parameter).
    if (probe.status === 200 && !["none", "suggest", "file"].includes(probe.cache)) {
      const rsc = await bare.get(probe.url, { headers: { RSC: "1" }, maxRedirects: 2 });
      expect(rsc.status(), `${label} RSC`).toBe(200);
      expectCache(rsc, probe.cache, `${label} RSC`);
      expectNoSetCookie(rsc, `${label} RSC`);
    }
    if (probe.withCookies === false) continue;
    const cookied = await send(signed.request, probe, origin);
    const cookiedLabel = `${label}, with a session and a cart cookie`;
    expect(cookied.status(), cookiedLabel).toBe(response.status());
    expect(cookied.headers()["cache-control"], cookiedLabel).toBe(
      response.headers()["cache-control"],
    );
    expectNoSetCookie(cookied, cookiedLabel);
    if (probe.cache === "shared") {
      expect((await cookied.body()).equals(await response.body()), `${cookiedLabel}: bytes`).toBe(
        true,
      );
    }
  }
  await bare.dispose();
  await signed.close();
});

test("spec 05 check 1: anonymous browsing of home, category, product, CMS and search pages sets no cookie", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  // `headers()` leaves out the cookie headers; `allHeaders()` has them, a rejected cookie included.
  const setCookies: string[] = [];
  const pending: Promise<void>[] = [];
  page.on("response", (response) => {
    pending.push(
      response.allHeaders().then(
        (headers) => {
          if (headers["set-cookie"]) {
            setCookies.push(`${response.url()}: ${headers["set-cookie"].split("=")[0]}`);
          }
        },
        () => {},
      ),
    );
  });
  for (const url of [
    "/",
    "/e2e",
    "/e2e/paging?color=4",
    "/e2e-simple",
    "/e2e-config",
    "/e2e-cms",
  ]) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
  }
  // Client navigations too: a product from the category, then the search.
  await page.goto("/e2e/paging");
  await page.waitForLoadState("networkidle");
  await page.locator('main a[href="/e2e-page-02"]').first().click();
  await expect(page).toHaveURL(/\/e2e-page-02$/);
  await page.waitForLoadState("networkidle");
  await page.goto("/search?q=downloadable");
  await page.waitForLoadState("networkidle");
  await Promise.all(pending);
  expect(setCookies).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  await context.close();
});

test("a page an editor has open is a 404, with no editor content, for a visitor without the editor's cookie", async ({
  browser,
  baseURL,
}) => {
  const { code, type, id } = await editorEntryCode();
  const editor = await browser.newContext({ baseURL });
  const entered = await editor.request.get(`/editor/enter?code=${code}`, { maxRedirects: 0 });
  expect(entered.status()).toBe(303);
  const path = `/editor/${type}/${id}`;
  const open = await editor.request.get(path);
  expect(open.status()).toBe(200);
  expectCache(open, "private", path);

  const visitor = await request.newContext({ baseURL });
  for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
    const response = await visitor.get(path, { headers, maxRedirects: 2 });
    expect(response.status(), `${path} ${JSON.stringify(headers)}`).toBe(404);
    expectCache(response, "private", path);
    expect(await response.text()).not.toContain('data-slot="editor');
  }
  await visitor.dispose();
  await editor.close();
});
