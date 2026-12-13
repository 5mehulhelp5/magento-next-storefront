import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import {
  PASSWORD,
  expectHardNavigation,
  register,
  signIn,
  signOut,
  uniqueEmail,
} from "../support/account";
import { fixtures } from "../support/magento";

// The account's purchased downloads (#441, spec 05 section 5, D-177, D-178) against local Magento:
// Shubo_E2eFixtures places an order of E2E-DOWNLOAD for a customer each test registers, and the
// file comes through the storefront's route handler from Shubo_Downloads, which counts it. Another
// customer's link, a guest, another site's POST and a GET get no file and spend nothing.

const pages = en.accountPages;

const rows = (page: Page) =>
  page.locator('[data-slot="downloads"]:not([aria-busy]):visible [data-slot="download-row"]');

/** The order's row, its Download button and the path its form posts to. */
async function rowOf(page: Page, order: string) {
  const row = rows(page).filter({ hasText: order });
  const button = row.locator('[data-slot="download-link"]');
  const path = (await row.locator('[data-slot="download-form"]').getAttribute("action")) ?? "";
  return { row, button, path };
}

/** A POST of the file's form, as the page's own form sends it. */
function post(page: Page, path: string, origin: string) {
  return page.request.post(path, { headers: { Origin: origin }, maxRedirects: 0 });
}

test("a customer downloads a file they bought, and Magento counts it", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const email = uniqueEmail("downloads");
  await register(page, email);
  const paid = await fixtures.placeDownloadOrder(email, true, 2);
  const unpaid = await fixtures.placeDownloadOrder(email, false, 0);

  await page.goto("/account/downloads");
  await expect(rows(page)).toHaveCount(2);
  const { row, button, path } = await rowOf(page, paid);
  await expect(row).toContainText("E2E Downloadable");
  await expect(row.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusAvailable,
  );
  await expect(row.locator('[data-slot="download-remaining"]')).toHaveText("2");
  expect(path).toMatch(/^\/account\/downloads\/file\/[A-Za-z0-9_,-]+$/);
  const pending = rows(page).filter({ hasText: unpaid });
  await expect(pending.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusPending,
  );
  await expect(pending.locator('[data-slot="download-form"]')).toHaveCount(0);

  // A GET of the path (a link from anywhere) spends nothing.
  expect((await page.request.get(path, { maxRedirects: 0 })).status()).toBe(405);

  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  // Magento keeps the uploaded name, with a suffix when a file of that name was there already.
  expect(download.suggestedFilename()).toMatch(/^e2e-download(_\d+)?\.pdf$/);
  const body = await readFile(await download.path());
  expect(body.subarray(0, 5).toString()).toBe("%PDF-");

  const response = await post(page, path, origin);
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["content-disposition"]).toMatch(/^attachment; /);
  expect(response.headers()["set-cookie"]).toBeUndefined();

  // Two downloads of two: none left. The row's button, pressed again, gives no file: the page's
  // notice, by a normal navigation.
  await button.click();
  await expect(page).toHaveURL(/\/account\/downloads\?download=expired$/);
  await expect(page.locator('[data-slot="download-notice"]:visible')).toHaveText(
    pages.downloadRefusedExpired,
  );
  const spent = rows(page).filter({ hasText: paid });
  await expect(spent.locator('[data-slot="download-remaining"]')).toHaveText("0");
  await expect(spent.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusExpired,
  );
  await expect(spent.locator('[data-slot="download-form"]')).toHaveCount(0);
});

test("another customer's link, a guest and another site's POST get no file", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const owner = uniqueEmail("downloads-owner");
  await register(page, owner);
  const order = await fixtures.placeDownloadOrder(owner, true, 3);
  await page.goto("/account/downloads");
  const { path } = await rowOf(page, order);
  expect(path).not.toBe("");

  // Another site's POST, with the owner signed in: refused before Magento is asked.
  const foreign = await post(page, path, "https://elsewhere.example");
  expect(foreign.status()).toBe(303);
  expect(foreign.headers()["location"]).toBe("/account/downloads?download=elsewhere");
  await page.goto("/account");
  await signOut(page);

  // A guest: the proxy sends the path to sign-in, back to the downloads (never to the file), and
  // nothing reaches Magento.
  const guest = await post(page, path, origin);
  expect(guest.status()).toBe(302);
  expect(guest.headers()["location"]).toMatch(/\/sign-in\?next=%2Faccount%2Fdownloads$/);

  const other = uniqueEmail("downloads-other");
  await register(page, other);
  const response = await post(page, path, origin);
  expect(response.status()).toBe(303);
  expect(response.headers()["location"]).toBe("/account/downloads?download=missing");

  // The owner's count is untouched by all of it.
  await page.goto("/account");
  await signOut(page);
  await page.goto("/sign-in");
  await expectHardNavigation(page, () => signIn(page, owner, PASSWORD), /\/account$/);
  await page.goto("/account/downloads");
  await expect(
    rows(page).filter({ hasText: order }).locator('[data-slot="download-remaining"]'),
  ).toHaveText("3");
});
