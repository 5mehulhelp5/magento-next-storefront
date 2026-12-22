import { randomBytes } from "node:crypto";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import {
  expectHardNavigation,
  PASSWORD,
  register,
  registerCard,
  sessionCookie,
  signedInAs,
  signIn,
  signInCard,
  signOut,
  uniqueEmail,
} from "../support/account";
import { ACCOUNT_CONFIRMATION_TTL_MS, withAccountConfirmation } from "../support/magento";
import { MAGENTO_EMAILS, withStoreSettings } from "../support/emails";
import { links, waitForMail } from "../support/mailpit";

// Sign-in, registration and the password reset (P5-2, spec 05 section 3) against local Magento:
// each flow from its form, through Magento's e-mail in Mailpit where it has one, to the signed-in
// state, and every sign-in and sign-out ends with a hard navigation (spec 00 rule 18). Each test
// registers its own customer with an @example.com address (`support/account.ts`).

const NEW_PASSWORD = "E2e-New-5678";

/** An address of its own for one test's visitor (a private range, never routed). */
function visitorIp(): string {
  const [a, b, c] = randomBytes(3);
  return `10.${a}.${b}.${Math.max(1, c!)}`;
}

/** A link in Magento's e-mail, on the storefront under test (Magento's base URL is shop.test:3000). */
function onThisServer(page: Page, href: string): string {
  const url = new URL(href);
  const base = new URL(page.url());
  return `${base.origin}${url.pathname}${url.search}`;
}

test("registration signs in, and sign-out signs out, each with a hard navigation", async ({
  page,
}) => {
  const email = uniqueEmail("register");
  await register(page, email);
  await expect(signedInAs(page)).toBeVisible();

  // The cookie lives as long as Magento's token: 30 days (the owner's session length).
  const cookie = await sessionCookie(page);
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
  const days = (cookie!.expires - Date.now() / 1000) / 86_400;
  expect(days).toBeGreaterThan(29.9);
  // Magento's clock and this machine's may differ by a moment.
  expect(days).toBeLessThan(30.01);

  // Magento's welcome e-mail reaches Mailpit with links to the storefront.
  const welcome = await waitForMail(`to:${email}`);
  expect(links(welcome).some((href) => new URL(href).pathname === "/sign-in")).toBe(true);

  await signOut(page);
  // Without a session the account goes to sign-in, keeping where it was going.
  await page.goto("/account");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Faccount$/);
});

test("sign-in refuses a wrong password, then goes to `next` with a hard navigation", async ({
  page,
}) => {
  const email = uniqueEmail("sign-in");
  await register(page, email);
  await signOut(page);

  await page.goto("/sign-in?next=%2Fcart");
  await signIn(page, email, "Not-the-password-1");
  await expect(signInCard(page).getByRole("alert")).toHaveText(en.account.credentials);
  expect(await sessionCookie(page)).toBeUndefined();

  await expectHardNavigation(page, () => signIn(page, email, PASSWORD), /\/cart$/);
  expect(await sessionCookie(page)).toBeDefined();

  // A `next` that leaves the site becomes the account.
  await page.context().clearCookies();
  await page.goto(`/sign-in?next=${encodeURIComponent("//evil.example/")}`);
  await expectHardNavigation(page, () => signIn(page, email, PASSWORD), /\/account$/);
  await expect(signedInAs(page)).toBeVisible();
});

test("a forgotten password: the link from Magento's e-mail sets a new one and signs in", async ({
  page,
}) => {
  // Magento takes one reset request per 10 minutes from an IP or for an address, and answers a
  // refused one like an unknown address. The storefront forwards each visitor's IP; this test is
  // a visitor of its own, so another run's request from this machine does not hold its e-mail back.
  await page.setExtraHTTPHeaders({ "X-Forwarded-For": visitorIp() });
  const email = uniqueEmail("reset");
  await register(page, email);
  await signOut(page);

  await page.goto("/forgot-password");
  const form = page.locator('[data-slot="forgot-password"]');
  await form.getByLabel(en.account.email, { exact: true }).fill(email);
  await form.getByRole("button", { name: en.account.sendLink }).click();
  await expect(form.getByRole("status")).toHaveText(en.account.linkSent.replace("{email}", email));

  // The same answer for an address without an account.
  const nobody = uniqueEmail("nobody");
  await form.getByLabel(en.account.email, { exact: true }).fill(nobody);
  await form.getByRole("button", { name: en.account.sendLink }).click();
  await expect(form.getByRole("status")).toHaveText(en.account.linkSent.replace("{email}", nobody));

  const mail = await waitForMail(`to:${email} subject:"Reset your"`);
  const href = links(mail).find((link) => link.includes("/customer/account/createPassword"));
  expect(href, "the reset e-mail's link").toBeDefined();
  await page.goto(onThisServer(page, href!));
  const view = page.locator('[data-slot="new-password"]');
  // The reset e-mail's link carries the address; the form fills it in.
  await expect(view.getByLabel(en.account.email, { exact: true })).toHaveValue(email);
  await view.getByLabel(en.account.newPassword, { exact: true }).fill(NEW_PASSWORD);
  await expectHardNavigation(
    page,
    () => view.getByRole("button", { name: en.account.saveAndSignIn }).click(),
    /\/account$/,
  );
  await expect(signedInAs(page)).toBeVisible();

  // The link works once; the old password no longer does, the new one does.
  await page.goto(onThisServer(page, href!));
  await view.getByLabel(en.account.newPassword, { exact: true }).fill("E2e-Again-9012");
  await view.getByRole("button", { name: en.account.saveAndSignIn }).click();
  await expect(view.getByRole("alert")).toContainText(en.account.linkExpired);

  await page.context().clearCookies();
  await page.goto("/sign-in");
  await signIn(page, email, PASSWORD);
  await expect(signInCard(page).getByRole("alert")).toHaveText(en.account.credentials);
  await expectHardNavigation(page, () => signIn(page, email, NEW_PASSWORD), /\/account$/);
});

// Magento's own welcome e-mail has a link that sets a password; the demo's theme has none (D-214).
test("the welcome e-mail's link asks for the address, then sets the password and signs in", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("welcome");
  await withStoreSettings(MAGENTO_EMAILS, () => register(page, email));
  await signOut(page);

  const mail = await waitForMail(`to:${email} subject:"Welcome"`);
  const href = links(mail).find((link) => link.includes("/customer/account/createPassword"));
  expect(href, "the welcome e-mail's link").toBeDefined();
  expect(new URL(href!).searchParams.has("email")).toBe(false);
  await page.goto(onThisServer(page, href!));
  const view = page.locator('[data-slot="new-password"]');
  await expect(view.getByLabel(en.account.email, { exact: true })).toHaveValue("");
  await view.getByLabel(en.account.email, { exact: true }).fill(email);
  await view.getByLabel(en.account.newPassword, { exact: true }).fill(NEW_PASSWORD);
  await expectHardNavigation(
    page,
    () => view.getByRole("button", { name: en.account.saveAndSignIn }).click(),
    /\/account$/,
  );
  await expect(signedInAs(page)).toBeVisible();
});

test("a reset link without a usable token says it has expired", async ({ page }) => {
  await page.goto("/customer/account/createPassword/?id=1&token=");
  const view = page.locator('[data-slot="new-password"]');
  await expect(view.getByRole("alert")).toContainText(en.account.linkExpired);
  await expect(view.getByRole("link", { name: en.account.sendNewLink })).toHaveAttribute(
    "href",
    "/forgot-password",
  );
});

test("a confirmation link Magento does not take goes to sign-in, which says so", async ({
  page,
}) => {
  await page.goto("/customer/account/confirm/?id=1&key=nosuchkey&email=nobody%40example.com");
  await expect(page).toHaveURL(/\/sign-in\?confirmed=0$/);
  await expect(signInCard(page).getByRole("alert")).toHaveText(en.account.confirmFailed);
});

test("the menu drawer's foot: Sign in for a guest, the name and Sign out once signed in", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator('[data-slot="mobile-nav-trigger"]').click();
  const foot = page.locator('[data-slot="drawer-foot"]');
  await expect(foot.getByRole("link", { name: en.account.signIn })).toHaveAttribute(
    "href",
    "/sign-in",
  );
  await expect(foot.getByRole("link", { name: en.account.createAccount })).toHaveAttribute(
    "href",
    "/register",
  );

  await register(page, uniqueEmail("drawer"));
  await page.goto("/");
  await page.locator('[data-slot="mobile-nav-trigger"]').click();
  await expect(foot.getByText("Anna Berg")).toBeVisible();
  await expectHardNavigation(
    page,
    () => foot.getByRole("button", { name: en.account.signOut }).click(),
    /\/signed-out$/,
  );
  expect(await sessionCookie(page)).toBeUndefined();
});

test("with confirmation on: check your email, the e-mail's link confirms, then sign-in", async ({
  page,
}) => {
  // Magento asks for confirmation only while the account is registered: the control route switches
  // it on for those few seconds (#360; `withAccountConfirmation` switches it off, also on a failure,
  // and it lapses on its own after ten minutes). Confirming the key does not read it.
  // Room to wait out a switch another run left on (it lapses after ten minutes).
  test.setTimeout(ACCOUNT_CONFIRMATION_TTL_MS + 120_000);
  const email = uniqueEmail("confirm");
  await page.goto("/register");
  const card = registerCard(page);
  await card.getByLabel(en.account.firstName, { exact: true }).fill("Anna");
  await card.getByLabel(en.account.lastName, { exact: true }).fill("Berg");
  await card.getByLabel(en.account.email, { exact: true }).fill(email);
  await card.getByLabel(en.account.password, { exact: true }).fill(PASSWORD);
  const check = page.locator('[data-slot="check-email"]');
  await withAccountConfirmation(async () => {
    await card.getByRole("button", { name: en.account.createAccount }).click();
    await expect(check.getByRole("heading", { name: en.account.checkEmailTitle })).toBeVisible();
  });
  expect(await sessionCookie(page)).toBeUndefined();

  const mail = await waitForMail(`to:${email} subject:"Confirm your email"`);
  const href = links(mail).find((link) => link.includes("/customer/account/confirm"));
  expect(href, "the confirmation e-mail's link").toBeDefined();
  await page.goto(onThisServer(page, href!));
  await expect(page).toHaveURL(/\/sign-in\?confirmed=1$/);
  await expect(signInCard(page).getByRole("status")).toHaveText(en.account.confirmed);
  await expectHardNavigation(page, () => signIn(page, email, PASSWORD), /\/account$/);
  await expect(signedInAs(page)).toBeVisible();

  // The link opened again (a second click, or a mail scanner that opened it first): still confirmed.
  await page.goto(onThisServer(page, href!));
  await expect(page).toHaveURL(/\/sign-in\?confirmed=1$/);
});
// Temporary: selects this spec for one Magento check (#662).
