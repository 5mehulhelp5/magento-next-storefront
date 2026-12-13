import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { PASSWORD, register, signIn, signOut, uniqueEmail } from "../support/account";
import { fixtures } from "../support/magento";

// The account's purchased downloads (#441, spec 05 section 5, D-177, D-178) against local Magento:
// Shubo_E2eFixtures places an order of E2E-DOWNLOAD for a customer each test registers, and the
// file comes through the storefront's route handler from Shubo_Downloads, which counts it. Another
// customer's link and a guest get no file.

const pages = en.accountPages;

const rows = (page: Page) =>
  page.locator('[data-slot="downloads"]:visible [data-slot="download-row"]');

/** The download link of the order's row, and its key. */
async function linkOf(page: Page, order: string) {
  const row = rows(page).filter({ hasText: order });
  const link = row.locator('[data-slot="download-link"]');
  const href = (await link.getAttribute("href")) ?? "";
  return { row, link, href };
}

test("a customer downloads a file they bought, and Magento counts it", async ({ page }) => {
  const email = uniqueEmail("downloads");
  await register(page, email);
  const paid = await fixtures.placeDownloadOrder(email, true, 2);
  const unpaid = await fixtures.placeDownloadOrder(email, false, 0);

  await page.goto("/account/downloads");
  await expect(rows(page)).toHaveCount(2);
  const { row, link, href } = await linkOf(page, paid);
  await expect(row).toContainText("E2E Downloadable");
  await expect(row.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusAvailable,
  );
  await expect(row.locator('[data-slot="download-remaining"]')).toHaveText("2");
  expect(href).toMatch(/^\/account\/downloads\/file\/[A-Za-z0-9_,-]+$/);
  const pending = rows(page).filter({ hasText: unpaid });
  await expect(pending.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusPending,
  );
  await expect(pending.locator('[data-slot="download-link"]')).toHaveCount(0);

  const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
  // Magento keeps the uploaded name, with a suffix when a file of that name was there already.
  expect(download.suggestedFilename()).toMatch(/^e2e-download(_\d+)?\.pdf$/);
  const body = await readFile(await download.path());
  expect(body.subarray(0, 5).toString()).toBe("%PDF-");

  const response = await page.request.get(href, { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["content-disposition"]).toMatch(/^attachment; /);
  expect(response.headers()["set-cookie"]).toBeUndefined();

  // Two downloads of two: none left. The row's link, clicked again, gives no file: the page's
  // notice, by a normal navigation (the anchor has no `download` attribute).
  await link.click();
  await expect(page).toHaveURL(/\/account\/downloads\?download=expired$/);
  await expect(page.locator('[data-slot="download-notice"]:visible')).toHaveText(
    pages.downloadRefusedExpired,
  );
  const spent = rows(page).filter({ hasText: paid });
  await expect(spent.locator('[data-slot="download-remaining"]')).toHaveText("0");
  await expect(spent.locator('[data-slot="download-status"]')).toHaveText(
    pages.downloadStatusExpired,
  );
  await expect(spent.locator('[data-slot="download-link"]')).toHaveCount(0);
});

test("another customer's link and a guest get no file", async ({ page }) => {
  const owner = uniqueEmail("downloads-owner");
  await register(page, owner);
  const order = await fixtures.placeDownloadOrder(owner, true, 3);
  await page.goto("/account/downloads");
  const { href } = await linkOf(page, order);
  expect(href).not.toBe("");
  await signOut(page);

  // A guest: the proxy sends the path to sign-in, back to the downloads (never to the file, which
  // signing in would then download), and nothing reaches Magento.
  const guest = await page.request.get(href, { maxRedirects: 0 });
  expect(guest.status()).toBe(302);
  expect(guest.headers()["location"]).toMatch(/\/sign-in\?next=%2Faccount%2Fdownloads$/);

  const other = uniqueEmail("downloads-other");
  await register(page, other);
  const response = await page.request.get(href, { maxRedirects: 0 });
  expect(response.status()).toBe(303);
  expect(response.headers()["location"]).toBe("/account/downloads?download=missing");

  // The owner, opening the link from elsewhere (a typed URL here; another site's link the same):
  // no file, nothing asked of Magento, and the count untouched.
  await signOut(page);
  await signIn(page, owner, PASSWORD);
  await page.goto(href);
  await expect(page).toHaveURL(/\/account\/downloads\?download=elsewhere$/);
  await expect(page.locator('[data-slot="download-notice"]:visible')).toHaveText(
    pages.downloadRefusedElsewhere,
  );
  await expect(
    rows(page).filter({ hasText: order }).locator('[data-slot="download-remaining"]'),
  ).toHaveText("3");
});
