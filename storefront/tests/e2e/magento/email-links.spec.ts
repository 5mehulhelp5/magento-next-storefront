import { randomBytes } from "node:crypto";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { PASSWORD, uniqueEmail } from "../support/account";
import { MAGENTO_EMAILS, setStoreSettings } from "../support/emails";
import type { StoreSettings } from "../support/emails";
import { testEnv } from "../support/env";
import {
  ACCOUNT_CONFIRMATION_TTL_MS,
  fixtures,
  graphqlPost,
  withAccountConfirmation,
} from "../support/magento";
import { links, searchMail, waitForMail } from "../support/mailpit";
import type { Mail } from "../support/mailpit";

// Spec 05 check 10 (P5-5): every link in the account and newsletter e-mails opens a working
// storefront page. Each e-mail comes from Magento itself, in Mailpit: the account e-mails from the
// GraphQL operations the storefront calls, the newsletter e-mails from Shubo_E2eFixtures' control
// routes (a guest subscription that has to confirm, and one newsletter with Magento's unsubscribe
// link), then the e-mails those links' own actions send. Every link is on the storefront's host and
// opens with a 200 and a page; the ones that act (confirm, unsubscribe) do so as they open. Order
// and shipment e-mails, and the theme's own, are emails.spec.ts's: these are Magento's own e-mails,
// which a real shop sends, so their theme is selected for this file (D-214).

const NEW_PASSWORD = "E2e-New-5678";

const CREATE = `mutation E2eCreateCustomer($input: CustomerCreateInput!) {
  createCustomerV2(input: $input) { customer { email } }
}`;
const TOKEN = `mutation E2eToken($email: String!, $password: String!) {
  generateCustomerToken(email: $email, password: $password) { token }
}`;
const RESET = `mutation E2eReset($email: String!) { requestPasswordResetEmail(email: $email) }`;
const CHANGE_PASSWORD = `mutation E2eChangePassword($current: String!, $next: String!) {
  changeCustomerPassword(currentPassword: $current, newPassword: $next) { email }
}`;
const CHANGE_EMAIL = `mutation E2eChangeEmail($email: String!, $password: String!) {
  updateCustomerEmail(email: $email, password: $password) { customer { email } }
}`;

/** An address of its own for one test's requests (a private range, never routed). */
function visitorIp(): string {
  const [a, b, c] = randomBytes(3);
  return `10.${a}.${b}.${Math.max(1, c!)}`;
}

async function createCustomer(email: string): Promise<void> {
  await graphqlPost(CREATE, {
    input: { email, firstname: "Anna", lastname: "Berg", password: PASSWORD },
  });
}

async function tokenFor(email: string, password: string): Promise<string> {
  const data = await graphqlPost<{ generateCustomerToken: { token: string } }>(TOKEN, {
    email,
    password,
  });
  return data.generateCustomerToken.token;
}

/** The e-mail's links on the storefront (Magento's link base URL), each once. */
function storefrontLinks(mail: Mail): string[] {
  const storefront = new URL(testEnv("STOREFRONT_ORIGIN", "http://shop.test:3000")).host;
  const pages = [...new Set(links(mail).filter((href) => /^https?:/.test(href)))];
  expect(pages.length, `"${mail.Subject}" has links`).toBeGreaterThan(0);
  for (const href of pages) expect(new URL(href).host, `${mail.Subject}: ${href}`).toBe(storefront);
  return pages;
}

/** The link on the storefront under test (its port differs from Magento's base URL's). */
function onThisServer(page: Page, href: string): string {
  const url = new URL(href);
  return `${new URL(page.url()).origin}${url.pathname}${url.search}`;
}

/** Opens every storefront link of the e-mail in turn: each answers 200 with a page. */
async function openEveryLink(page: Page, mail: Mail): Promise<void> {
  if (page.url() === "about:blank") await page.goto("/");
  for (const href of storefrontLinks(mail)) {
    const response = await page.goto(onThisServer(page, href));
    expect(response?.status(), `${mail.Subject}: ${href}`).toBe(200);
    await expect(page.locator("main[data-template]"), `${mail.Subject}: ${href}`).toBeVisible();
    await expect(page.locator('main[data-template="not-found"]')).toHaveCount(0);
  }
}

test.describe.configure({ mode: "serial" });

let before: StoreSettings = {};
test.beforeAll(async () => {
  test.setTimeout(120_000);
  before = await setStoreSettings(MAGENTO_EMAILS);
});
test.afterAll(async () => {
  test.setTimeout(120_000);
  await setStoreSettings(before);
});

test("the welcome, password and address e-mails' links open storefront pages", async ({ page }) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("links");
  await createCustomer(email);
  await openEveryLink(page, await waitForMail(`to:${email} subject:"Welcome"`));

  // Magento takes one reset request per 10 minutes from an IP: this test is a visitor of its own.
  await graphqlPost(RESET, { email }, { "X-Forwarded-For": visitorIp() });
  await openEveryLink(page, await waitForMail(`to:${email} subject:"Reset your"`));

  const token = await tokenFor(email, PASSWORD);
  await graphqlPost(
    CHANGE_PASSWORD,
    { current: PASSWORD, next: NEW_PASSWORD },
    { Authorization: `Bearer ${token}` },
  );
  await openEveryLink(page, await waitForMail(`to:${email} subject:"password has been changed"`));

  const moved = uniqueEmail("links-moved");
  await graphqlPost(
    CHANGE_EMAIL,
    { email: moved, password: NEW_PASSWORD },
    { Authorization: `Bearer ${await tokenFor(email, NEW_PASSWORD)}` },
  );
  await openEveryLink(page, await waitForMail(`to:${email} subject:"email has been changed"`));
});

test("the confirmation e-mail's links confirm the account, and the welcome that follows opens too", async ({
  page,
}) => {
  // Room to wait out a confirmation switch another run left on (it lapses after ten minutes).
  test.setTimeout(ACCOUNT_CONFIRMATION_TTL_MS + 180_000);
  const email = uniqueEmail("links-confirm");
  await withAccountConfirmation(() => createCustomer(email));
  await openEveryLink(page, await waitForMail(`to:${email} subject:"Please confirm"`));
  await expect(page).toHaveURL(/\/sign-in\?confirmed=1$/);
  await openEveryLink(page, await waitForMail(`to:${email} subject:"Welcome"`));
  await tokenFor(email, PASSWORD);
});

test("the newsletter e-mails' links confirm and unsubscribe, and the e-mails that follow open too", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const email = uniqueEmail("newsletter");
  await fixtures.newsletterConfirmationRequest(email);
  const mailRequest = await waitForMail(`to:${email} subject:"subscription confirmation"`);
  const confirm = storefrontLinks(mailRequest).find((href) =>
    href.includes("/newsletter/subscriber/confirm/"),
  );
  expect(confirm, "the confirmation request's link").toBeDefined();
  // A link checker's HEAD changes nothing: the confirmation is still waiting, so the next GET
  // confirms (D-136).
  const head = await request.head(new URL(confirm!).pathname, { maxRedirects: 0 });
  expect(head.status()).toBe(303);
  expect(head.headers()["location"]).toBe("/newsletter/confirmed");
  // Magento sends the success e-mail within the confirming request; none came.
  await new Promise((resolve) => setTimeout(resolve, 1_000));
  expect(await searchMail(`to:${email} subject:"subscription success"`)).toEqual([]);
  await openEveryLink(page, mailRequest);
  await expect(page).toHaveURL(/\/newsletter\/confirmed$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.newsletter.confirmedTitle);
  await openEveryLink(page, await waitForMail(`to:${email} subject:"subscription success"`));

  await fixtures.newsletterIssue(email);
  const issue = await waitForMail(`to:${email} subject:"E2E newsletter"`);
  const unsubscribe = storefrontLinks(issue).find((href) =>
    href.includes("/newsletter/subscriber/unsubscribe/"),
  );
  expect(unsubscribe, "the newsletter's unsubscribe link").toBeDefined();
  await openEveryLink(page, issue);
  await expect(page).toHaveURL(/\/newsletter\/unsubscribed$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.newsletter.unsubscribedTitle);
  await openEveryLink(page, await waitForMail(`to:${email} subject:"unsubscription success"`));

  // Opened again (a second click, or a mail scanner first): still unsubscribed. The old
  // confirmation link does not subscribe again, and a link with another code works for no one.
  await page.goto(onThisServer(page, unsubscribe!));
  await expect(page).toHaveURL(/\/newsletter\/unsubscribed$/);
  await page.goto(onThisServer(page, confirm!));
  await expect(page).toHaveURL(/\/newsletter\/link-invalid$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.newsletter.invalidTitle);
  const forged = unsubscribe!.replace(/\/code\/[^/]+/, `/code/${"0".repeat(32)}`);
  await page.goto(onThisServer(page, forged));
  await expect(page).toHaveURL(/\/newsletter\/link-invalid$/);
});
// Temporary: selects this spec for one Magento check (#662).
