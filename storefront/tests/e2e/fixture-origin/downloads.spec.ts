import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { failOnCspViolations } from "../support/csp";
import { injectData as inject, removeInjection } from "../support/fixture-origin";
import { setSessionCookie } from "../support/session";

failOnCspViolations(test);

// The account's downloads page (#441, spec 05 section 5, D-177, D-178) against the fixture origin, as
// CI runs it: Magento's answer to the session's token comes from an injection (Magento's answers to
// a customer token are never recorded, D-057). The file itself, through Shubo_Downloads, is
// `magento/downloads.spec.ts`. Only this file injects `CustomerDownloads`, so no other file running
// beside it takes its answers (the page's cache check is here, not in `account-cache.spec.ts`).

test.describe.configure({ mode: "serial" });

const pages = en.accountPages;
const KEY = "MC4xMjM0NTYgMTcwMDAwMDAwMDEyMzQ1Ng,,";

const injected: string[] = [];

async function answer(items: unknown[], times = 3) {
  injected.push("CustomerDownloads");
  await inject("CustomerDownloads", {}, { customerDownloadableProducts: { items } }, times);
}

test.afterEach(async () => {
  for (const operation of injected.splice(0)) await removeInjection(operation, {});
});

// The loaded list, never the hole's placeholder (`aria-busy`), whose rows are as many.
const table = (page: Page) => page.locator('[data-slot="downloads"]:not([aria-busy]):visible');

const item = (order: string, status: string, remaining: string, title: string, linkTitle = "") => ({
  order_increment_id: order,
  date: "2026-12-01 10:00:00",
  status,
  remaining_downloads: remaining,
  title,
  link_title: linkTitle,
  link_hash: `${KEY}${order.slice(-1)}`,
});

test("lists each purchased link with Magento's status and count; only an available one downloads", async ({
  page,
  baseURL,
}) => {
  await setSessionCookie(page.context(), baseURL);
  await answer([
    item("000000041", "available", "3", "Linen pattern", "Sizes 34-40"),
    item("000000042", "pending", "Unlimited", "Wool pattern"),
    item("000000043", "expired", "0", "Silk pattern"),
  ]);
  await page.goto("/account/downloads");
  await expect(page.getByRole("heading", { level: 1, name: pages.downloads })).toBeVisible();
  const rows = table(page).locator('[data-slot="download-row"]');
  await expect(rows).toHaveCount(3);

  const linen = rows.filter({ hasText: "Linen pattern" });
  await expect(linen).toContainText("Sizes 34-40");
  await expect(linen.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusAvailable,
  );
  await expect(linen.locator('[data-slot="download-remaining"]')).toHaveText("3");
  await expect(linen.locator('[data-slot="download-form"]')).toHaveAttribute(
    "action",
    `/account/downloads/file/${KEY}1`,
  );
  await expect(linen.locator('[data-slot="download-form"]')).toHaveAttribute("method", "post");
  await expect(linen.getByRole("link", { name: "000000041" })).toHaveAttribute(
    "href",
    "/account/orders/000000041",
  );

  const wool = rows.filter({ hasText: "Wool pattern" });
  await expect(wool.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusPending,
  );
  await expect(wool.locator('[data-slot="download-remaining"]')).toHaveText(
    pages.downloadUnlimited,
  );
  await expect(wool.locator('[data-slot="download-form"]')).toHaveCount(0);

  const silk = rows.filter({ hasText: "Silk pattern" });
  await expect(silk.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusExpired,
  );
  await expect(silk.locator('[data-slot="download-form"]')).toHaveCount(0);

  const menu = page.locator('[data-slot="account-menu"]:visible');
  await expect(menu.getByRole("link", { name: pages.downloads })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Pressed, the form posts to the handler through the proxy with the key's case kept (D-177). The
  // fixture origin has no Shubo_Downloads, so Magento's answer is a refusal, which navigates to the
  // page's notice rather than being saved as a file.
  await answer([item("000000041", "available", "3", "Linen pattern", "Sizes 34-40")]);
  await linen
    .getByRole("button", { name: pages.downloadLabel.replace("{title}", "Linen pattern") })
    .click();
  await expect(page).toHaveURL(/\/account\/downloads\?download=(missing|failed)$/);
  await expect(page.locator('[data-slot="download-notice"]:visible')).toBeVisible();
});

test("the file route spends nothing on a GET, a HEAD or another site's POST", async ({
  page,
  baseURL,
}) => {
  await setSessionCookie(page.context(), baseURL);
  const path = `/account/downloads/file/${KEY}1`;
  for (const response of [
    await page.request.get(path, { maxRedirects: 0 }),
    await page.request.head(path, { maxRedirects: 0 }),
  ]) {
    expect(response.status()).toBe(405);
  }
  const foreign = await page.request.post(path, {
    headers: { Origin: "https://elsewhere.example" },
    maxRedirects: 0,
  });
  expect(foreign.status()).toBe(303);
  expect(foreign.headers()["location"]).toBe("/account/downloads?download=elsewhere");
  // Never a 301 to a case-folded path: the handler itself answers.
  const own = await page.request.post(path, {
    headers: { Origin: new URL(baseURL!).origin },
    maxRedirects: 0,
  });
  expect(own.status()).toBe(303);
  expect(own.headers()["location"]).toMatch(/^\/account\/downloads\?download=(missing|failed)$/);
});

test("names why the last download gave no file, and ignores a notice it does not know", async ({
  page,
  baseURL,
}) => {
  await setSessionCookie(page.context(), baseURL);
  await answer([item("000000041", "available", "1", "Linen pattern")], 6);
  await page.goto("/account/downloads?download=expired");
  await expect(page.locator('[data-slot="download-notice"]:visible')).toHaveText(
    pages.downloadRefusedExpired,
  );
  // Every refusal the handler names has its words, `elsewhere` (another site's POST) included.
  await page.goto("/account/downloads?download=elsewhere");
  await expect(page.locator('[data-slot="download-notice"]:visible')).toHaveText(
    pages.downloadRefusedElsewhere,
  );
  await page.goto("/account/downloads?download=%3Cb%3E");
  await expect(table(page)).toBeVisible();
  await expect(page.locator('[data-slot="download-notice"]')).toHaveCount(0);
});

test("with nothing bought, the empty state", async ({ page, baseURL }) => {
  await setSessionCookie(page.context(), baseURL);
  await answer([]);
  await page.goto("/account/downloads");
  await expect(page.locator('[data-slot="downloads-empty"]:visible')).toContainText(
    pages.downloadsEmptyTitle,
  );
});

test("the page is private and never stored, as a document and as RSC (D-132)", async ({
  page,
  baseURL,
}) => {
  await setSessionCookie(page.context(), baseURL);
  await answer([], 6);
  for (const route of ["/account/downloads", "/account/downloads?download=expired"]) {
    for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
      const response = await page.request.get(route, {
        headers,
        maxRedirects: headers.RSC ? 2 : 0,
      });
      const label = `${route} ${Object.keys(headers).join("") || "document"}`;
      expect(response.status(), label).toBe(200);
      const cacheControl = response.headers()["cache-control"] ?? "";
      expect(cacheControl, label).toContain("private");
      expect(cacheControl, label).toContain("no-store");
      expect(cacheControl, label).not.toMatch(/s-maxage|public/);
    }
  }
});
