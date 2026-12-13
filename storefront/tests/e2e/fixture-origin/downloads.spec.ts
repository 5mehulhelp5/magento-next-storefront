import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { injectData as inject, removeInjection } from "../support/fixture-origin";
import { setSessionCookie } from "../support/session";

// The account's downloads page (#441, spec 05 section 5, D-178) against the fixture origin, as CI
// runs it: Magento's answer to the session's token comes from an injection (Magento's answers to a
// customer token are never recorded, D-057). The file itself, through Shubo_Downloads, is
// `magento/downloads.spec.ts`.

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

const table = (page: Page) => page.locator('[data-slot="downloads"]:visible');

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
  const link = linen.getByRole("link", {
    name: pages.downloadLabel.replace("{title}", "Linen pattern"),
  });
  await expect(link).toHaveAttribute("href", `/account/downloads/file/${KEY}1`);
  await expect(link).not.toHaveAttribute("download");
  await expect(linen.getByRole("link", { name: "000000041" })).toHaveAttribute(
    "href",
    "/account/orders/000000041",
  );

  // Through the proxy, with the key's case kept (D-177): never a 301 to a case-folded path. The
  // fixture origin has no Shubo_Downloads, so the handler answers with the page's notice.
  const followed = await page.request.get(`/account/downloads/file/${KEY}1`, { maxRedirects: 0 });
  expect(followed.status()).toBe(303);
  expect(followed.headers()["location"]).toMatch(
    /^\/account\/downloads\?download=(missing|failed)$/,
  );

  const wool = rows.filter({ hasText: "Wool pattern" });
  await expect(wool.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusPending,
  );
  await expect(wool.locator('[data-slot="download-remaining"]')).toHaveText(
    pages.downloadUnlimited,
  );
  await expect(wool.locator('[data-slot="download-link"]')).toHaveCount(0);

  const silk = rows.filter({ hasText: "Silk pattern" });
  await expect(silk.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusExpired,
  );
  await expect(silk.locator('[data-slot="download-link"]')).toHaveCount(0);

  // A click on the link is a same-origin navigation; a refusal (the fixture origin has no
  // Shubo_Downloads) navigates to the page's notice rather than being saved as a file.
  await answer([item("000000041", "available", "3", "Linen pattern", "Sizes 34-40")], 3);
  await link.click();
  await expect(page).toHaveURL(/\/account\/downloads\?download=(missing|failed)$/);
  await expect(page.locator('[data-slot="download-notice"]:visible')).toBeVisible();

  const menu = page.locator('[data-slot="account-menu"]:visible');
  await expect(menu.getByRole("link", { name: pages.downloads })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("names why the last download gave no file, and ignores a notice it does not know", async ({
  page,
  baseURL,
}) => {
  await setSessionCookie(page.context(), baseURL);
  await answer([item("000000041", "available", "1", "Linen pattern")], 4);
  await page.goto("/account/downloads?download=expired");
  await expect(page.locator('[data-slot="download-notice"]:visible')).toHaveText(
    pages.downloadRefusedExpired,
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
