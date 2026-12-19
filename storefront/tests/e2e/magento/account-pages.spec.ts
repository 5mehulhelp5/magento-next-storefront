import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import {
  PASSWORD,
  expectHardNavigation,
  register,
  sessionCookie,
  signIn,
  signOut,
  signedInAs,
  uniqueEmail,
} from "../support/account";
import { fixtures } from "../support/magento";
import { toasts } from "../support/toasts";

// The account pages (P5-4, spec 05 section 5) against local Magento: each test registers its own
// customer, and the orders come from Shubo_E2eFixtures' control route, which places, invoices and
// ships one (spec 10 section 1). Spec 05 check 4 is the last test; spec 02 check 10 is in
// `routing.spec.ts`.

const pages = en.accountPages;
const account = en.account;
const TRACKING = "1Z999AA10123456784";

// Next.js keeps pages visited earlier mounted but hidden (React's Activity), so every locator that
// a page visited before could also match is narrowed to what is visible.
const main = (page: Page) => page.locator('main[data-template="account"]:visible');

test("the overview, the order list and an order's detail show a placed order; Reorder fills the cart", async ({
  page,
}) => {
  const email = uniqueEmail("orders");
  await register(page, email);
  const number = await fixtures.placeOrder(email);

  await page.goto("/account");
  await expect(signedInAs(page)).toBeVisible();
  const recent = page.locator('[data-slot="recent-orders"]:visible');
  await expect(recent.getByRole("link", { name: number, exact: true })).toBeVisible();
  await expect(recent).toContainText(pages.tracking.replace("{number}", TRACKING));

  await page.goto("/account/orders");
  await expect(main(page).getByRole("heading", { level: 1, name: pages.orders })).toBeVisible();
  const row = main(page).locator('[data-slot="order-row"]').filter({ hasText: number });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Anna Berg");
  await expect(row.locator('[data-slot="order-status"]')).toHaveText("Complete");

  await row.getByRole("link", { name: number, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/account/orders/${number}$`));
  const order = page.locator('[data-slot="order"]');
  await expect(order.getByRole("heading", { level: 1 })).toHaveText(
    `${pages.orderTitle} ${number}`,
  );
  await expect(order.locator('[data-slot="order-shipment"]')).toContainText(TRACKING);
  const lines = order.locator('[data-slot="order-line"]');
  await expect(lines).toHaveCount(2);
  await expect(lines.filter({ hasText: "E2E Simple" })).toContainText("SKU E2E-SIMPLE");
  await expect(lines.filter({ hasText: "E2E Part A" })).toContainText("Qty 2");
  await expect(order.locator('[data-slot="order-address"]')).toContainText("24 Harbour Street");
  await expect(order.locator('[data-slot="order-totals"]')).toContainText("$60.00");

  await expectHardNavigation(
    page,
    () =>
      order.getByRole("button", { name: account.reorderLabel.replace("{number}", number) }).click(),
    /\/cart$/,
  );
  await expect(
    page.locator('[data-slot="cart-line"]').filter({ hasText: "E2E Simple" }),
  ).toBeVisible();
});

test("another customer's order number finds nothing", async ({ page }) => {
  const owner = uniqueEmail("owner");
  await register(page, owner);
  const number = await fixtures.placeOrder(owner);
  await signOut(page);
  await register(page, uniqueEmail("foreign"));
  await page.goto(`/account/orders/${number}`);
  await expect(page.getByRole("heading", { name: pages.orderMissingTitle })).toBeVisible();
  await expect(page.getByText(owner)).toHaveCount(0);
  await page.goto("/account/orders");
  await expect(page.locator('[data-slot="orders-empty"]')).toContainText(pages.ordersEmptyTitle);
});

test("the address book: add, edit, set the defaults, and delete an address", async ({ page }) => {
  test.setTimeout(90_000);
  await register(page, uniqueEmail("addresses"));
  await page.goto("/account/addresses");
  await expect(page.locator('[data-slot="addresses-empty"]')).toBeVisible();

  await page.getByRole("link", { name: pages.addAddress }).click();
  await expect(page).toHaveURL(/\/account\/addresses\/new$/);
  const form = page.locator('form[data-slot="address-form"]:visible:not([inert])');
  await form.getByLabel(en.address.country, { exact: true }).selectOption("US");
  await form.getByLabel(en.address.firstName, { exact: true }).fill("Anna");
  await form.getByLabel(en.address.lastName, { exact: true }).fill("Berg");
  await form.getByLabel(en.address.street, { exact: true }).fill("24 Harbour Street");
  await form.getByLabel(en.address.city, { exact: true }).fill("Portland");
  await form.getByLabel(en.address.zip, { exact: true }).fill("97204");
  await form.getByLabel(en.address.telephone, { exact: true }).fill("030 12a 345");
  await form.getByRole("button", { name: account.saveAddress }).click();
  // The browser's checks: the phone number, and the state Magento requires for the United States.
  await expect(form.getByText(en.address.telephoneInvalid)).toBeVisible();
  await form.getByLabel(en.address.telephone, { exact: true }).fill("503 555 0100");
  await form.getByRole("button", { name: account.saveAddress }).click();
  await expect(
    form.getByText(en.address.stateRequired.replace("{country}", "United States")),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/account\/addresses\/new$/);
  await form.getByLabel(en.address.state, { exact: true }).selectOption({ label: "Oregon" });
  await form.getByLabel(account.defaultShippingCheck).check({ force: true });
  await form.getByLabel(account.defaultBillingCheck).check({ force: true });
  await form.getByRole("button", { name: account.saveAddress }).click();

  await expect(page).toHaveURL(/\/account\/addresses$/);
  const cards = page.locator('[data-slot="addresses"]:visible [data-slot="address-card"]');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Portland, OR 97204");
  await expect(cards.first()).toContainText(pages.defaultShippingBadge);
  // A default address cannot be deleted (Magento's rule): no Delete on it.
  await expect(cards.first().locator('[data-slot="delete-address"]')).toHaveCount(0);

  await cards
    .first()
    .getByRole("link", { name: /^Edit / })
    .click();
  await expect(form.getByLabel(en.address.city, { exact: true })).toHaveValue("Portland");
  await form.getByLabel(en.address.city, { exact: true }).fill("Salem");
  await form.getByLabel(en.address.zip, { exact: true }).fill("97301");
  await form.getByRole("button", { name: account.saveAddress }).click();
  await expect(page).toHaveURL(/\/account\/addresses$/);
  await expect(cards.first()).toContainText("Salem, OR 97301");

  await page.getByRole("link", { name: pages.addAddress }).click();
  // A new address starts in the customer's shipping country; Magento's two street lines. Germany's
  // regions are optional, so the form asks for none.
  await expect(form.getByLabel(en.address.country, { exact: true })).toHaveValue("US");
  await expect(form.getByLabel(en.address.streetLine2, { exact: true })).toBeVisible();
  await form.getByLabel(en.address.country, { exact: true }).selectOption("DE");
  await form.getByLabel(en.address.firstName, { exact: true }).fill("Anna");
  await form.getByLabel(en.address.lastName, { exact: true }).fill("Berg");
  await form.getByLabel(en.address.street, { exact: true }).fill("Lindenstraße 12");
  await form.getByLabel(en.address.city, { exact: true }).fill("Berlin");
  await expect(form.getByLabel(en.address.regionOptional, { exact: true })).toHaveCount(0);
  await form.getByLabel(en.address.postcode, { exact: true }).fill("10969");
  await form.getByLabel(en.address.telephone, { exact: true }).fill("030 123 456");
  await form.getByRole("button", { name: account.saveAddress }).click();
  await expect(cards).toHaveCount(2);
  const berlin = cards.filter({ hasText: "10969 Berlin" });
  await expect(berlin).toContainText("Germany");

  await page.goto("/account");
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="default-addresses"]:visible')).toContainText(
    pages.defaultBoth,
  );

  await page.goto("/account/addresses");
  await berlin.locator('[data-slot="delete-address"]').click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Salem");
});

test("the profile: names, the address with the password, and a new password", async ({ page }) => {
  test.setTimeout(60_000);
  const email = uniqueEmail("profile");
  await register(page, email);
  await page.goto("/account/profile");
  const details = page.locator('section[data-slot="profile-details"]:visible');
  await details.getByLabel(account.firstName, { exact: true }).fill("Annika");
  await details.getByRole("button", { name: account.saveDetails }).click();
  await expect(toasts(page).filter({ hasText: account.detailsSaved })).toHaveCount(1);

  const changed = email.replace("e2e-profile", "e2e-profile-new");
  await details.getByLabel(account.email, { exact: true }).fill(changed);
  await details.getByLabel(account.currentPassword, { exact: true }).fill("Wrong-Pass-1234");
  await details.getByRole("button", { name: account.saveDetails }).click();
  await expect(details.getByText(account.currentPasswordWrong)).toBeVisible();
  await details.getByLabel(account.currentPassword, { exact: true }).fill(PASSWORD);
  await details.getByRole("button", { name: account.saveDetails }).click();
  await expect(toasts(page).filter({ hasText: account.detailsSaved })).toHaveCount(1);
  // The saved address is the form's new baseline: a names-only save needs no password (#404).
  await expect(details.getByLabel(account.currentPassword, { exact: true })).toHaveCount(0);
  await details.getByLabel(account.lastName, { exact: true }).fill("Bergström");
  await details.getByRole("button", { name: account.saveDetails }).click();
  await expect(toasts(page).filter({ hasText: account.detailsSaved })).toHaveCount(1);

  const password = page.locator('section[data-slot="profile-password"]:visible');
  await password.getByLabel(account.currentPassword, { exact: true }).fill("Wrong-Pass-1234");
  await password.getByLabel(account.newPassword, { exact: true }).fill("E2e-Newer-5678");
  await password.getByRole("button", { name: account.changePassword }).click();
  await expect(password.getByText(account.currentPasswordWrong)).toBeVisible();
  // A refused change clears the new password, to be typed again.
  await expect(password.getByLabel(account.newPassword, { exact: true })).toHaveValue("");
  await password.getByLabel(account.currentPassword, { exact: true }).fill(PASSWORD);
  await password.getByLabel(account.newPassword, { exact: true }).fill("E2e-Newer-5678");
  await password.getByRole("button", { name: account.changePassword }).click();
  await expect(toasts(page).filter({ hasText: account.passwordChanged })).toHaveCount(1);

  // This device stays signed in; the new name, address and password are Magento's.
  await page.goto("/account");
  await expect(
    page.getByRole("heading", { level: 1, name: pages.hello.replace("{name}", "Annika") }),
  ).toBeVisible();
  await expect(page.locator('[data-slot="profile-card"]:visible')).toContainText(changed);
  await signOut(page);
  await page.goto("/sign-in");
  await signIn(page, changed, "E2e-Newer-5678");
  await expect(page).toHaveURL(/\/account$/);
});

test("the newsletter choice is saved as the switch is pressed", async ({ page }) => {
  await register(page, uniqueEmail("newsletter"));
  await page.goto("/account/newsletter");
  const choice = page.getByRole("switch", { name: account.newsletter });
  await expect(choice).not.toBeChecked();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" && response.url().includes("/account/newsletter"),
  );
  await choice.click();
  await saved;
  await expect(choice).toBeChecked();
  await page.reload();
  await expect(page.getByRole("switch", { name: account.newsletter })).toBeChecked();
  await page.goto("/account");
  await expect(
    page
      .locator('[data-slot="newsletter-card"]:visible')
      .getByRole("switch", { name: account.newsletter }),
  ).toBeChecked();
});

test("each account page shows the menu with its own entry current", async ({ page }) => {
  await register(page, uniqueEmail("menu"));
  for (const [path, name] of [
    ["/account", pages.overview],
    ["/account/orders", pages.orders],
    ["/account/addresses", pages.addresses],
    ["/account/profile", pages.profile],
    ["/account/newsletter", pages.newsletter],
  ] as const) {
    await page.goto(path);
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
    const menu = page.locator('[data-slot="account-menu"]:visible');
    await expect(menu.locator('[aria-current="page"]')).toHaveText(name);
  }
});

test("spec 05 check 4: sign out, press Back: no customer data", async ({ page }) => {
  const email = uniqueEmail("back");
  await register(page, email);
  await page.goto("/account/profile");
  await expect(
    page.locator('section[data-slot="profile-details"]').getByLabel(account.email, { exact: true }),
  ).toHaveValue(email);
  await page.goto("/account");
  await expect(signedInAs(page)).toBeVisible();
  await signOut(page);
  expect(await sessionCookie(page)).toBeUndefined();

  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Faccount$/);
  await expect(page.getByText(email)).toHaveCount(0);
  await expect(signedInAs(page)).toHaveCount(0);
  await page.goBack();
  await expect(page.getByText(email)).toHaveCount(0);
  await expect(page.locator('input[value="' + email + '"]')).toHaveCount(0);
});
