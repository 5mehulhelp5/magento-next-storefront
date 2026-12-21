import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { watchCsp } from "../support/csp";
import { ROUTES } from "../support/leak";

// The Content Security Policy on every route (#78, spec 10 section 4 item 5, D-212), against the
// fixture origin: the header itself, no violation on the first load of any page a visitor with no
// cookie can open, and none after client navigations. The other states are watched where their
// tests already build them (`failOnCspViolations`): the checkout up to the placed order, the signed-in
// pages, the wishlist, the downloads, the editor and its preview, the CMS blocks with the Hero's
// video and the Video block's player.

const HEADER = "content-security-policy-report-only";

const probes = ROUTES.flatMap((route) => route.probes ?? []);
/** The pages a visitor with no cookie can open, the not-found page among them. */
const PAGES = ROUTES.filter((route) => route.file.endsWith("page.tsx"))
  .flatMap((route) => route.probes ?? [])
  .filter((probe) => probe.status === 200 || probe.status === 404)
  .map((probe) => probe.url);

async function settled(page: Page) {
  await page.waitForLoadState("networkidle");
}

test("every route answers with the policy; the build's own files do not", async ({ request }) => {
  for (const { url, method = "GET" } of probes) {
    const response = await request.fetch(url, { method, maxRedirects: 0 });
    const policy = response.headers()[HEADER];
    expect(policy, url).toContain("script-src 'self' 'unsafe-inline';");
    expect(policy, url).toContain("object-src 'none'");
  }
  const home = await (await request.get("/")).text();
  const chunk = /\/_next\/static\/[^"\\]+\.js/.exec(home)?.[0];
  expect(chunk).toBeTruthy();
  expect((await request.get(chunk as string)).headers()[HEADER]).toBeUndefined();
});

test("the watch reports what the policy refuses", async ({ page, context }) => {
  const violations = await watchCsp(context);
  await page.route("https://elsewhere.example/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "" }),
  );
  await page.goto("/contact");
  await page.evaluate(() => {
    const script = document.createElement("script");
    script.src = "https://elsewhere.example/x.js";
    document.head.append(script);
  });
  await expect
    .poll(() => violations.filter((text) => text.includes("elsewhere.example")).length)
    .toBeGreaterThan(1);
  expect(violations.some((text) => text.startsWith("script-src-elem refused"))).toBe(true);
});

test("no page reports a violation on its first load", async ({ page, context }) => {
  test.setTimeout(180_000);
  const violations = await watchCsp(context);
  expect(PAGES.length).toBeGreaterThan(20);
  for (const url of PAGES) {
    await page.goto(url);
    await settled(page);
  }
  expect(violations).toEqual([]);
});

test("no template reports a violation after a client navigation", async ({ page, context }) => {
  test.setTimeout(120_000);
  const violations = await watchCsp(context);
  await page.goto("/");
  await page.evaluate(() => {
    (window as unknown as { __softMark?: boolean }).__softMark = true;
  });
  // Next.js's own router, as a link's click drives it, so the walk needs no page to link the next.
  for (const url of [
    "/e2e",
    "/e2e/paging?color=4",
    "/e2e-simple",
    "/search?q=downloadable",
    "/cart",
    "/e2e-cms",
    "/contact",
    "/sign-in",
    "/register",
    "/forgot-password",
    "/sales/guest/view",
    "/sales/guest/cancel",
    "/",
  ]) {
    await page.evaluate((href) => {
      (window as unknown as { next: { router: { push(href: string): void } } }).next.router.push(
        href,
      );
    }, url);
    await expect(page).toHaveURL(url);
    await settled(page);
  }
  // Still the first document: no step was a full load.
  expect(
    await page.evaluate(() => (window as unknown as { __softMark?: boolean }).__softMark),
  ).toBe(true);
  expect(violations).toEqual([]);
});
