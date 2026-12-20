import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { register, uniqueEmail } from "../support/account";
import { BOARD_ADDRESS, contactForm, fillAddress, fillGuestStep } from "../support/checkout";
import { hydrated } from "../support/hydration";
import { fixtures, NO_DELIVERY_TTL_MS, withNoDelivery } from "../support/magento";

// Step 1 against local Magento (P6-13's and P6-5's done-when, spec 06 sections 2 and 3): a guest
// enters an e-mail address and an address and goes on; the step shows done, and a reload keeps it,
// because it lives on the Magento quote, not in the page. Each test starts with no cookie, so each
// has its own guest cart.

test.beforeAll(async () => {
  await fixtures.reset();
});

const emailField = (page: Page) =>
  contactForm(page).getByRole("textbox", { name: en.checkout.email });

async function checkoutWithAProduct(page: Page) {
  await page.goto("/e2e-simple");
  const add = page.locator('[data-slot="add-to-cart"]:visible');
  await expect(add).toBeEnabled();
  await add.click();
  await expect(
    page.locator('[data-slot="cart-drawer"] [data-slot="cart-announcement"]'),
  ).toBeVisible();
  await page.goto("/checkout");
  await expect(page.locator('[data-slot="checkout-step"]')).toHaveCount(3);
  await expect(page.locator('[data-slot="checkout-line"]:visible')).toContainText(["E2E Simple"]);
}

test("a guest's e-mail and address are kept on the quote across a reload", async ({ page }) => {
  await checkoutWithAProduct(page);
  await hydrated(emailField(page));
  await expect(emailField(page)).toHaveValue("");

  const email = `e2e-checkout-${Date.now()}@example.com`;
  await fillGuestStep(page, email);
  await page.getByRole("button", { name: en.checkout.continue }).click();
  const done = page.locator('[data-slot="checkout-contact-done"]');
  await expect(done).toContainText(email);
  await expect(done).toContainText(
    "Anna Berg, 24 Harbour Street, Portland, OR 97204, United States",
  );

  await page.reload();
  await expect(done).toContainText(email);
  const step = page.locator('[data-slot="checkout-step"][data-step="contact"]');
  await hydrated(step.getByRole("button", { name: en.checkout.change }));
  await step.getByRole("button", { name: en.checkout.change }).click();
  await expect(emailField(page)).toHaveValue(email);
  const address = contactForm(page).locator('[data-slot="checkout-address"]');
  await expect(address.getByLabel(en.address.street, { exact: true })).toHaveValue(
    BOARD_ADDRESS.street,
  );
  await expect(address.getByLabel(en.address.state, { exact: true })).toHaveValue("49");
  await expect(contactForm(page).getByLabel(en.checkout.billingSame)).toBeChecked();
});

test("with Magento's own directory data, a US address with no state is refused before it is sent", async ({
  page,
}) => {
  await checkoutWithAProduct(page);
  await hydrated(emailField(page));
  await fillGuestStep(page, `e2e-checkout-state-${Date.now()}@example.com`, {
    ...BOARD_ADDRESS,
    state: null,
  });
  const sent = page.waitForRequest(
    (request) => request.method() === "POST" && request.url().endsWith("/checkout"),
    { timeout: 2_000 },
  );
  await page.getByRole("button", { name: en.checkout.continue }).click();
  await expect(contactForm(page).getByText(en.address.stateRequired)).toBeVisible();
  await expect(sent).rejects.toThrow();
});

/** Adds a US address to the signed-in visitor's address book; answers its `uid` (base64 of its ID). */
async function addAddress(page: Page, street: string): Promise<string> {
  await page.goto("/account/addresses/new");
  const form = page.locator('form[data-slot="address-form"]:visible:not([inert])');
  await form.getByLabel(en.address.country, { exact: true }).selectOption("US");
  await form.getByLabel(en.address.firstName, { exact: true }).fill("Anna");
  await form.getByLabel(en.address.lastName, { exact: true }).fill("Berg");
  await form.getByLabel(en.address.street, { exact: true }).fill(street);
  await form.getByLabel(en.address.city, { exact: true }).fill("Portland");
  await form.getByLabel(en.address.state, { exact: true }).selectOption({ label: "Oregon" });
  await form.getByLabel(en.address.zip, { exact: true }).fill("97204");
  await form.getByLabel(en.address.telephone, { exact: true }).fill("503 555 0100");
  await form.getByLabel(en.account.defaultShippingCheck).check({ force: true });
  await form.getByRole("button", { name: en.account.saveAddress }).click();
  await expect(page).toHaveURL(/\/account\/addresses$/);
  const card = page
    .locator('[data-slot="addresses"]:visible [data-slot="address-card"]')
    .filter({ hasText: street });
  const href = await card.getByRole("link", { name: /^Edit / }).getAttribute("href");
  const id = /\/account\/addresses\/(\d+)$/.exec(href ?? "")?.[1];
  expect(id, "the address's ID").toBeTruthy();
  return Buffer.from(id!).toString("base64");
}

test("a signed-in customer's quote opens on the saved addresses, and another customer's is refused", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  // Another customer's address, whose uid the visitor's request names below.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await register(otherPage, uniqueEmail("checkout-other"));
  const foreign = await addAddress(otherPage, `${Date.now()} Other Street`);
  await other.close();

  const context = await browser.newContext();
  const page = await context.newPage();
  await register(page, uniqueEmail("checkout-saved"));
  const own = await addAddress(page, `${Date.now()} Harbour Street`);
  await checkoutWithAProduct(page);
  // Magento puts no default address on the customer's quote: the step opens on the choice, not done.
  const saved = contactForm(page).locator('[data-slot="checkout-saved-addresses"]');
  await expect(saved.getByRole("radio")).toHaveCount(1);
  await expect(saved.getByRole("radio")).toBeChecked();
  await expect(page.locator('[data-slot="checkout-contact-done"]')).toHaveCount(0);

  // The request names the other customer's address: the action refuses it, and Magento is not asked.
  await page.route("**/checkout", async (route) => {
    const body = route.request().postData();
    if (route.request().method() !== "POST" || !body?.includes(own)) return route.fallback();
    await route.continue({ postData: body.replaceAll(own, foreign) });
  });
  const continueButton = page.getByRole("button", { name: en.checkout.continue });
  await hydrated(continueButton);
  await continueButton.click();
  await expect(page.locator('[data-slot="checkout-contact-error"]')).toHaveText(
    en.checkout.unavailable,
  );
  await page.unroute("**/checkout");
  await page.reload();
  await expect(page.locator('[data-slot="checkout-contact-done"]')).toHaveCount(0);

  // The visitor's own address goes onto the quote.
  await hydrated(continueButton);
  await continueButton.click();
  await expect(page.locator('[data-slot="checkout-contact-done"]')).toContainText("Harbour Street");
  await context.close();
});

test("a new address saved in the address book is stored once, however often the step is sent", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext();
  const page = await context.newPage();
  await register(page, uniqueEmail("checkout-save"));
  await checkoutWithAProduct(page);
  // An empty address book: the form, with "Save in address book" ticked.
  const form = contactForm(page);
  await expect(form.getByLabel(en.checkout.saveAddress)).toBeChecked();
  const street = `${Date.now()} Saved Street`;
  const continueButton = page.getByRole("button", { name: en.checkout.continue });
  await hydrated(continueButton);
  await fillAddress(form.locator('[data-slot="checkout-address"]'), { ...BOARD_ADDRESS, street });
  await continueButton.click();
  const done = page.locator('[data-slot="checkout-contact-done"]');
  await expect(done).toContainText(street);
  // Change, and Continue again with the same address and the box still ticked.
  const step = page.locator('[data-slot="checkout-step"][data-step="contact"]');
  await step.getByRole("button", { name: en.checkout.change }).click();
  await hydrated(continueButton);
  await continueButton.click();
  await expect(done).toContainText(street);

  await page.goto("/account/addresses");
  const cards = page
    .locator('[data-slot="addresses"]:visible [data-slot="address-card"]')
    .filter({ hasText: street });
  expect(await cards.count()).toBeLessThanOrEqual(1);
  await context.close();
});

// ---- The delivery step (P6-6, #68; spec 06 sections 2 and 4) ------------------------------------
// The demo shop's carriers (magento/cli/setup): free shipping above $100, then flat rate ($5 per
// item). E2E Simple costs less than $100, so Magento offers flat rate alone for its cart.

const deliveryStep = (page: Page) =>
  page.locator('[data-slot="checkout-step"][data-step="delivery"]');

test("Continue opens the delivery step on Magento's methods, the first chosen; a reload shows it done", async ({
  page,
}) => {
  await checkoutWithAProduct(page);
  await hydrated(emailField(page));
  await fillGuestStep(page, `e2e-checkout-delivery-${Date.now()}@example.com`);
  await page.getByRole("button", { name: en.checkout.continue }).click();
  const step = deliveryStep(page);
  const methods = step.getByRole("group", { name: en.checkout.shippingMethod });
  await expect(methods.getByRole("radio")).toHaveCount(1);
  await expect(methods.locator('[data-slot="checkout-method"]')).toContainText("Flat rate");
  await expect(methods.getByRole("radio", { name: /Flat rate/ })).toBeChecked();
  // The summary's shipping and total are Magento's, with the chosen method.
  const totals = page.locator('[data-slot="checkout-summary"] [data-slot="checkout-totals"]');
  await expect(totals).toContainText("$5.00");
  await expect(totals).not.toContainText(en.checkout.shippingLater);
  const continuePayment = step.getByRole("button", { name: en.checkout.continuePayment });
  await expect(continuePayment).toBeEnabled();
  await continuePayment.click();
  await expect(page.locator('[data-slot="checkout-delivery-done"]')).toHaveText(
    "Flat rate · $5.00",
  );
  await page.reload();
  await expect(page.locator('[data-slot="checkout-delivery-done"]')).toHaveText(
    "Flat rate · $5.00",
  );
});

test("an address Magento finds no delivery method for shows the message, and the address can be changed", async ({
  page,
}) => {
  test.setTimeout(NO_DELIVERY_TTL_MS + 120_000);
  await checkoutWithAProduct(page);
  await hydrated(emailField(page));
  const email = `e2e-checkout-nodelivery-${Date.now()}@example.com`;
  await fillGuestStep(page, email);
  await withNoDelivery(async () => {
    await page.getByRole("button", { name: en.checkout.continue }).click();
    const notice = deliveryStep(page).locator('[data-slot="checkout-no-delivery"]');
    await expect(notice).toContainText(en.checkout.noDelivery);
    await expect(deliveryStep(page).getByRole("radio")).toHaveCount(0);
    await expect(
      deliveryStep(page).getByRole("button", { name: en.checkout.continuePayment }),
    ).toHaveCount(0);
    await expect(notice.getByRole("link", { name: en.checkout.contactUs })).toHaveAttribute(
      "href",
      "/contact",
    );
    // No dead end: the address opens again from step 1's Change, as the shopper left it.
    const contact = page.locator('[data-slot="checkout-step"][data-step="contact"]');
    await contact.getByRole("button", { name: en.checkout.change }).click();
    await expect(emailField(page)).toHaveValue(email);
  });
  // With the carriers back, the same address goes on to Magento's methods.
  await page.getByRole("button", { name: en.checkout.continue }).click();
  await expect(deliveryStep(page).getByRole("radio", { name: /Flat rate/ })).toBeChecked();
});

test("a cart with only a virtual product goes from the billing address to payment, with no delivery step", async ({
  page,
}) => {
  await page.goto("/e2e-virtual");
  const add = page.locator('[data-slot="add-to-cart"]:visible');
  await expect(add).toBeEnabled();
  await add.click();
  await expect(
    page.locator('[data-slot="cart-drawer"] [data-slot="cart-announcement"]'),
  ).toBeVisible();
  await page.goto("/checkout");
  const steps = page.locator('[data-slot="checkout-step"]');
  await expect(steps).toHaveCount(2);
  await expect(steps.getByRole("heading", { level: 2 })).toHaveText([
    en.checkout.stepContactVirtual,
    en.checkout.stepPayment,
  ]);
  await hydrated(emailField(page));
  const email = `e2e-checkout-virtual-${Date.now()}@example.com`;
  await fillGuestStep(page, email);
  await contactForm(page).getByRole("button", { name: en.checkout.continuePayment }).click();
  const done = page.locator('[data-slot="checkout-contact-done"]');
  await expect(done).toContainText(email);
  await expect(done).toContainText(
    "Anna Berg, 24 Harbour Street, Portland, OR 97204, United States",
  );
  await expect(deliveryStep(page)).toHaveCount(0);
  // The payment step is the next one (its content is P6-7's): the billing address is on the quote.
  await page.reload();
  await expect(done).toContainText(email);
  await expect(steps).toHaveCount(2);
  await expect(steps.nth(1).getByRole("heading", { level: 2 })).toHaveText(en.checkout.stepPayment);
});

test("a changed address keeps the chosen method Magento still offers, and the step opens on it", async ({
  page,
}) => {
  await checkoutWithAProduct(page);
  await hydrated(emailField(page));
  await fillGuestStep(page, `e2e-checkout-readdress-${Date.now()}@example.com`);
  await page.getByRole("button", { name: en.checkout.continue }).click();
  const step = deliveryStep(page);
  await expect(step.getByRole("radio", { name: /Flat rate/ })).toBeChecked();
  await expect(step.getByRole("heading", { level: 2 })).toBeFocused();

  const contact = page.locator('[data-slot="checkout-step"][data-step="contact"]');
  await contact.getByRole("button", { name: en.checkout.change }).click();
  const street = `${Date.now()} Harbour Street`;
  await contactForm(page)
    .locator('[data-slot="checkout-address"]')
    .getByLabel(en.address.street, { exact: true })
    .fill(street);
  await page.getByRole("button", { name: en.checkout.continue }).click();
  await expect(page.locator('[data-slot="checkout-contact-done"]')).toContainText(street);
  await expect(step).toHaveAttribute("data-state", "open");
  await expect(step.getByRole("radio", { name: /Flat rate/ })).toBeChecked();
  await expect(
    page.locator('[data-slot="checkout-summary"] [data-slot="checkout-totals"]'),
  ).toContainText("$5.00");
});
