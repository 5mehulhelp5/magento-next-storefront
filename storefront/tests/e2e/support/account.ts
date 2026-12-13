import { randomBytes } from "node:crypto";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

// Sign-in and registration through the storefront's own forms (P5-2), for the browser tests that
// need a customer of their own against local Magento. Each test registers its own customer with an
// `e2e-…@example.com` address, which Shubo_E2eFixtures' control routes count as a test customer.

export const PASSWORD = "E2e-Pass-1234";

export function uniqueEmail(flow: string): string {
  return `e2e-${flow}-${Date.now()}-${randomBytes(3).toString("hex")}@example.com`;
}

/**
 * Marks the current document, then runs `act`, which must end in a full page load: the mark is gone
 * in the new document, where a client navigation would keep it.
 */
export async function expectHardNavigation(
  page: Page,
  act: () => Promise<void>,
  path: string | RegExp,
) {
  await page.evaluate(() => {
    (window as unknown as { __softMark?: boolean }).__softMark = true;
  });
  await act();
  await expect(page).toHaveURL(path);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __softMark?: boolean }).__softMark))
    .toBeUndefined();
}

export async function sessionCookie(page: Page) {
  return (await page.context().cookies()).find((cookie) => cookie.name === "sf_session");
}

export const signInCard = (page: Page) => page.locator('[data-slot="sign-in"]');
export const registerCard = (page: Page) => page.locator('[data-slot="register"]');

/** Registers Anna Berg (or `names`) with `email` and lands, signed in, on `/account`. */
export async function register(
  page: Page,
  email: string,
  password = PASSWORD,
  names = { first: "Anna", last: "Berg" },
) {
  await page.goto("/register");
  const card = registerCard(page);
  await card.getByLabel(en.account.firstName, { exact: true }).fill(names.first);
  await card.getByLabel(en.account.lastName, { exact: true }).fill(names.last);
  await card.getByLabel(en.account.email, { exact: true }).fill(email);
  await card.getByLabel(en.account.password, { exact: true }).fill(password);
  await expectHardNavigation(
    page,
    () => card.getByRole("button", { name: en.account.createAccount }).click(),
    /\/account$/,
  );
}

/** Fills the sign-in card and submits it; the caller waits for where it goes. */
export async function signIn(page: Page, email: string, password: string) {
  const card = signInCard(page);
  await card.getByLabel(en.account.email, { exact: true }).fill(email);
  await card.getByLabel(en.account.password, { exact: true }).fill(password);
  await card.getByRole("button", { name: en.account.signIn }).click();
}

/** The overview's greeting for the customer `register` creates (P5-4). */
export const signedInAs = (page: Page) =>
  page.getByRole("heading", { level: 1, name: en.accountPages.hello.replace("{name}", "Anna") });

/** Signs out from `/account` and lands on `/signed-out` without a session cookie. */
export async function signOut(page: Page) {
  await expectHardNavigation(
    page,
    () =>
      page
        .locator('[data-slot="account-overview"]')
        .getByRole("button", { name: en.account.signOut })
        .click(),
    /\/signed-out$/,
  );
  await expect(page.getByRole("heading", { name: en.account.signedOutTitle })).toBeVisible();
  expect(await sessionCookie(page)).toBeUndefined();
}
