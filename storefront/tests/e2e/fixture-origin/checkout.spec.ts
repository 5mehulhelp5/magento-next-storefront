import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";
import { BOARD_ADDRESS, contactForm, fillAddress, fillGuestStep } from "../support/checkout";
import { injectData, injectErrors, removeInjection, requestCount } from "../support/fixture-origin";
import { hydrated } from "../support/hydration";
import { fixtures, recording } from "../support/magento";
import { setSessionCookie } from "../support/session";

// The checkout's shell and step 1 (P6-13, P6-5; spec 06 sections 2 and 3) against the fixture
// origin's recordings of Shubo_E2eFixtures' board carts: the steps, the order summary from Magento's
// cart, the guest's e-mail and address onto the quote, the country's rules in the browser, the
// separate billing address, a signed-in customer's saved addresses, Magento's refusal, the reload
// when a deployment no longer knows the step's action, the empty-cart state, the sign-in offer and
// the confirmation's stub. That a reload keeps the step done (it lives on the quote) runs against
// local Magento (tests/e2e/magento/checkout.spec.ts): a replay answers every read of a cart the same.

/** The guest cart the contact step writes to: the reset writes it again with no e-mail. */
const CONTACT_CART = "e2e-board-cart-nocoupon";
/** The cart the tests that send nothing to Magento (or only a refused call) open: never written. */
const READ_CART = "e2e-board-cart";

/**
 * Opens step 1's form on the contact cart, empty: when recording, the cart is written again first,
 * since an earlier test set its addresses on Magento's quote (the replay answers its reset state).
 */
async function openStep(page: Page) {
  if (recording()) await fixtures.resetCarts([CONTACT_CART]);
  await page.goto("/checkout");
  await hydrated(emailField(page));
  await expect(emailField(page)).toHaveValue("");
}

/** Answers `operation` with `data` from now on, whatever an earlier test left injected. */
async function answer(operation: string, variables: Record<string, unknown>, data: unknown) {
  await removeInjection(operation, variables);
  await injectData(operation, variables, data, 10);
}

test.beforeAll(async () => {
  if (recording()) await fixtures.resetCarts(["e2e-board-cart", CONTACT_CART]);
});

const steps = (page: Page) => page.locator('[data-slot="checkout-step"]');
// The live form: the placeholder's, inert, can stand beside it while the page streams.
const emailField = (page: Page) =>
  contactForm(page).getByRole("textbox", { name: en.checkout.email });
const continueButton = (page: Page) => page.getByRole("button", { name: en.checkout.continue });

test("the checkout shows its three steps and Magento's cart in the summary", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  await page.goto("/checkout");
  await expect(page.getByRole("heading", { level: 1, name: en.checkout.pageTitle })).toBeVisible();
  await expect(steps(page)).toHaveCount(3);
  await expect(steps(page).getByRole("heading", { level: 2 })).toHaveText([
    en.checkout.stepContact,
    en.checkout.stepDelivery,
    en.checkout.stepPayment,
  ]);
  await expect(page.locator('[data-slot="checkout-sign-in-offer"]')).toContainText(
    en.checkout.haveAccount,
  );
  await expect(emailField(page)).toHaveValue("");

  const summary = page.locator('[data-slot="checkout-summary"]');
  await expect(summary.getByRole("heading", { name: en.checkout.summary })).toBeVisible();
  await expect(summary.locator('[data-slot="checkout-line"]')).toHaveCount(3);
  await expect(summary.locator('[data-slot="checkout-line"]').first()).toContainText(
    "Linen Wrap Dress",
  );
  await expect(summary.locator('[data-slot="checkout-line"]').first()).toContainText("Olive · S");
  const totals = summary.locator('[data-slot="checkout-totals"]');
  await expect(totals).toContainText("$244.00");
  await expect(totals).toContainText(en.cart.discount.replace("{label}", "WELCOME10"));
  await expect(totals).toContainText(en.checkout.shippingLater);
  await expect(summary.locator('[data-slot="checkout-total"]')).toHaveText("$219.60");

  // The reduced header: the shop's name and Back to cart; no menu, search, badge or footer.
  const header = page.locator('header[data-slot="header"]');
  await expect(header.getByRole("link", { name: en.checkout.backToCart })).toHaveAttribute(
    "href",
    "/cart",
  );
  await expect(page.locator('[data-slot="cart-link"]')).toHaveCount(0);
  await expect(page.locator('footer[data-slot="footer"]')).toHaveCount(0);
});

test("on a phone the summary is a bar that opens on the lines and totals", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setCartCookie(context, "e2e-board-cart");
  await page.goto("/checkout");
  await expect(page.locator('[data-slot="checkout-summary"]:visible')).toHaveCount(0);
  // While the page streams, React's copy can sit hidden beside the shown one: only the shown one.
  const bar = page.locator('[data-slot="checkout-summary-bar"]:visible');
  const trigger = bar.locator("summary");
  await expect(trigger).toContainText(
    en.checkout.summaryBar.replace("{count}", en.cart.countOther.replace("{count}", "4")),
  );
  await expect(trigger).toContainText("$219.60");
  await expect(bar.locator('[data-slot="checkout-line"]').first()).toBeHidden();
  await trigger.click();
  await expect(bar.locator('[data-slot="checkout-line"]')).toHaveCount(3);
  await expect(bar.locator('[data-slot="checkout-line"]').first()).toBeVisible();
  await expect(bar.locator('[data-slot="checkout-total"]')).toHaveText("$219.60");
});

/** The address the action sends for `BOARD_ADDRESS` (Oregon is region 49 in Magento's directory). */
const SENT_ADDRESS = {
  firstname: "Anna",
  lastname: "Berg",
  company: "",
  street: ["24 Harbour Street"],
  city: "Portland",
  postcode: "97204",
  country_code: "US",
  region_id: 49,
  telephone: "+1 503 555 0142",
  vat_id: "",
  save_in_address_book: false,
};

test("a guest's e-mail and address go onto the quote, billing the same as shipping", async ({
  page,
  context,
}) => {
  const email = "e2e-checkout-guest@example.com";
  await setCartCookie(context, CONTACT_CART);
  await openStep(page);
  const shipping = { cartId: CONTACT_CART, address: { address: SENT_ADDRESS } };
  const billing = { cartId: CONTACT_CART, address: { same_as_shipping: true } };
  const before = await Promise.all([
    requestCount("SetGuestEmail", { cartId: CONTACT_CART, email }),
    requestCount("SetCheckoutShippingAddress", shipping),
    requestCount("SetCheckoutBillingAddress", billing),
  ]);
  await expect(contactForm(page).getByLabel(en.checkout.billingSame)).toBeChecked();
  await fillGuestStep(page, email);
  await continueButton(page).click();
  await expect
    .poll(() =>
      Promise.all([
        requestCount("SetGuestEmail", { cartId: CONTACT_CART, email }),
        requestCount("SetCheckoutShippingAddress", shipping),
        requestCount("SetCheckoutBillingAddress", billing),
      ]),
    )
    .toEqual(before.map((count) => count + 1));
  await expect(page.locator('[data-slot="checkout-contact"] [role="alert"]')).toHaveCount(0);
});

test("the country's rules show in the browser and nothing is sent: a ZIP code for the United States", async ({
  page,
  context,
}) => {
  const email = "e2e-checkout-rules@example.com";
  await setCartCookie(context, READ_CART);
  await page.goto("/checkout");
  await hydrated(emailField(page));
  const form = contactForm(page);
  const address = form.locator('[data-slot="checkout-address"]');
  // The store's default country, with its states and Magento's two street lines.
  await expect(address.getByLabel(en.address.country, { exact: true })).toHaveValue("US");
  await expect(address.getByLabel(en.address.state, { exact: true })).toBeVisible();
  await expect(address.getByLabel(en.address.streetLine2, { exact: true })).toBeVisible();
  await expect(address.getByLabel(en.address.company, { exact: true })).toHaveCount(0);
  const before = await requestCount("SetGuestEmail", { cartId: READ_CART, email });
  await fillGuestStep(page, email, { ...BOARD_ADDRESS, postcode: "" });
  await continueButton(page).click();
  const zip = address.getByLabel(en.address.zip, { exact: true });
  await expect(zip).toHaveAttribute("aria-invalid", "true");
  await expect(zip).toHaveAccessibleDescription(en.address.zipRequired);
  expect(await requestCount("SetGuestEmail", { cartId: READ_CART, email })).toBe(before);

  // The United Kingdom: no regions in Magento, and its postcode is optional.
  await address.getByLabel(en.address.country, { exact: true }).selectOption("GB");
  await expect(address.getByLabel(en.address.state, { exact: true })).toHaveCount(0);
  await expect(address.getByLabel(en.address.region, { exact: true })).toHaveCount(0);
  await expect(address.getByLabel(en.address.postcodeOptional, { exact: true })).toBeVisible();
});

test("unticking the billing checkbox asks for the billing address, which is sent on its own", async ({
  page,
  context,
}) => {
  const email = "e2e-checkout-billing@example.com";
  await setCartCookie(context, CONTACT_CART);
  await openStep(page);
  const form = contactForm(page);
  await fillGuestStep(page, email);
  await expect(form.locator('[data-slot="checkout-billing"]')).toHaveCount(0);
  await form.getByLabel(en.checkout.billingSame).uncheck({ force: true });
  const billingFields = form.locator('[data-slot="checkout-billing"]');
  await expect(billingFields.getByLabel(en.address.firstName, { exact: true })).toBeVisible();
  await continueButton(page).click();
  // The billing address's own rules: every required field of it is refused, the shipping's not.
  await expect(billingFields.getByLabel(en.address.street, { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(
    form.locator('[data-slot="checkout-address"]').locator('[aria-invalid="true"]'),
  ).toHaveCount(0);
  const berlin = {
    firstName: "Anna",
    lastName: "Berg",
    country: "DE",
    street: "Lindenstraße 12",
    city: "Berlin",
    state: null,
    postcode: "10969",
    telephone: "030 123 456",
  };
  await fillAddress(billingFields, berlin);
  const billing = {
    cartId: CONTACT_CART,
    address: {
      address: {
        firstname: "Anna",
        lastname: "Berg",
        company: "",
        street: ["Lindenstraße 12"],
        city: "Berlin",
        postcode: "10969",
        country_code: "DE",
        region: "",
        telephone: "030 123 456",
        vat_id: "",
        save_in_address_book: false,
      },
    },
  };
  const before = await requestCount("SetCheckoutBillingAddress", billing);
  await continueButton(page).click();
  await expect.poll(() => requestCount("SetCheckoutBillingAddress", billing)).toBe(before + 1);
});

test("an address the browser's rule refuses is not sent; Magento's refusal shows on the field", async ({
  page,
  context,
}) => {
  await setCartCookie(context, READ_CART);
  await page.goto("/checkout");
  await hydrated(emailField(page));
  await fillGuestStep(page, "not-an-address");
  await continueButton(page).click();
  const field = page.locator('[data-slot="checkout-email"]');
  await expect(field.getByRole("alert")).toHaveText(en.checkout.emailInvalid);
  await expect(emailField(page)).toHaveAttribute("aria-invalid", "true");

  const refused = "e2e-refused@example.com";
  const message = '"e2e-refused@example.com" is not a valid email address.';
  await injectErrors("SetGuestEmail", { cartId: READ_CART, email: refused }, [
    { message, extensions: { category: "graphql-input" } },
  ]);
  await emailField(page).fill(refused);
  await continueButton(page).click();
  await expect(field.getByRole("alert")).toHaveText(message);
});

/** A quote address as Magento answers it, for the done step. */
const QUOTE_ADDRESS = {
  firstname: "Anna",
  lastname: "Berg",
  company: null,
  street: ["24 Harbour Street"],
  city: "Portland",
  region: { code: "OR", label: "Oregon", region_id: 49 },
  postcode: "97204",
  country: { code: "US", label: "United States" },
  telephone: "+1 503 555 0142",
  customer_address_uid: null,
};

test("a quote that holds step 1 shows it done; Change opens the form with its address", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-done";
  const board = await recordedQuote();
  await answer(
    "CheckoutCart",
    { cartId },
    {
      cart: {
        ...board,
        email: "anna.berg@example.com",
        shipping_addresses: [{ ...QUOTE_ADDRESS, selected_shipping_method: null }],
        billing_address: QUOTE_ADDRESS,
      },
    },
  );
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const done = page.locator('[data-slot="checkout-contact-done"]');
  await expect(done).toHaveText(
    "anna.berg@example.comAnna Berg, 24 Harbour Street, Portland, OR 97204, United States",
  );
  const step = page.locator('[data-slot="checkout-step"][data-step="contact"]');
  await expect(step.getByText(en.checkout.stepDone)).toHaveCount(1);
  // Steps 2 and 3 stay as they are until the delivery step is built (P6-6).
  await expect(page.locator('[data-slot="checkout-step"][data-step="delivery"] h2')).toHaveText(
    en.checkout.stepDelivery,
  );
  const change = step.getByRole("button", { name: en.checkout.change });
  await hydrated(change);
  await change.click();
  await expect(emailField(page)).toHaveValue("anna.berg@example.com");
  const address = contactForm(page).locator('[data-slot="checkout-address"]');
  await expect(address.getByLabel(en.address.street, { exact: true })).toHaveValue(
    "24 Harbour Street",
  );
  await expect(address.getByLabel(en.address.state, { exact: true })).toHaveValue("49");
  await expect(contactForm(page).getByLabel(en.checkout.billingSame)).toBeChecked();
});

test("Magento's refusal of the shipping address after the e-mail was set shows above Continue", async ({
  page,
  context,
}) => {
  const email = "e2e-checkout-partial@example.com";
  await setCartCookie(context, READ_CART);
  await page.goto("/checkout");
  await hydrated(emailField(page));
  const message = "The address failed validation.";
  await answer(
    "SetGuestEmail",
    { cartId: READ_CART, email },
    { setGuestEmailOnCart: { cart: { email } } },
  );
  await injectErrors(
    "SetCheckoutShippingAddress",
    { cartId: READ_CART, address: { address: SENT_ADDRESS } },
    [{ message, extensions: { category: "graphql-input" } }],
  );
  const billing = { cartId: READ_CART, address: { same_as_shipping: true } };
  const billed = await requestCount("SetCheckoutBillingAddress", billing);
  await fillGuestStep(page, email);
  await continueButton(page).click();
  await expect(page.locator('[data-slot="checkout-contact-error"]')).toHaveText(message);
  // The action stops at the refusal: no billing address is sent after it.
  expect(await requestCount("SetCheckoutBillingAddress", billing)).toBe(billed);
  // The step stays open with what the shopper typed.
  await expect(emailField(page)).toHaveValue(email);
});

/** A signed-in customer's cart, answered from injections: Magento's customer reads are not recorded. */
const CUSTOMER_CART = "e2e-checkout-customer";

const SAVED = [
  {
    id: 1,
    uid: "MQ==",
    firstname: "Anna",
    lastname: "Berg",
    company: null,
    street: ["24 Harbour Street"],
    city: "Portland",
    region: { region_code: "OR", region: "Oregon", region_id: 49 },
    postcode: "97204",
    country_code: "US",
    telephone: "5035550100",
    default_shipping: true,
    default_billing: false,
  },
  {
    id: 2,
    uid: "Mg==",
    firstname: "Anna",
    lastname: "Berg",
    company: null,
    street: ["Lindenstraße 12"],
    city: "Berlin",
    region: null,
    postcode: "10969",
    country_code: "DE",
    telephone: "030123456",
    default_shipping: false,
    default_billing: false,
  },
];

test("a signed-in customer chooses a saved address, or a new one in the same form", async ({
  page,
  context,
  baseURL,
}) => {
  await answer(
    "AccountCustomer",
    {},
    {
      customer: {
        firstname: "Anna",
        lastname: "Berg",
        email: "anna.berg@example.com",
        is_subscribed: false,
        addresses: SAVED,
      },
    },
  );
  // The board cart's lines and totals, as the customer's quote.
  const board = await recordedQuote();
  await answer(
    "CheckoutCart",
    { cartId: CUSTOMER_CART },
    { cart: { ...board, email: "anna.berg@example.com" } },
  );
  // The session's own check (the shop's session repair) asks Magento for the customer's profile.
  await answer(
    "CustomerProfile",
    {},
    { customer: { firstname: "Anna", lastname: "Berg", email: "anna.berg@example.com" } },
  );
  await setSessionCookie(context, baseURL);
  await setCartCookie(context, CUSTOMER_CART, baseURL, "customer");
  await page.goto("/checkout");
  const form = contactForm(page);
  const saved = form.locator('[data-slot="checkout-saved-addresses"]');
  await expect(saved.getByRole("heading", { name: en.checkout.shipTo })).toBeVisible();
  const choices = saved.getByRole("radio");
  await expect(choices).toHaveCount(2);
  // The default shipping address is chosen; no e-mail field and no sign-in offer.
  await expect(choices.first()).toBeChecked();
  await expect(saved.locator("label").first()).toContainText("Portland, OR 97204, United States");
  await expect(form.getByRole("textbox", { name: en.checkout.email })).toHaveCount(0);
  await expect(page.locator('[data-slot="checkout-sign-in-offer"]')).toHaveCount(0);

  // "Use a new address" opens the form in place of a choice; choosing a saved one closes it.
  await hydrated(continueButton(page));
  await saved.getByRole("button", { name: en.checkout.newAddress }).click();
  await expect(choices.first()).not.toBeChecked();
  const address = form.locator('[data-slot="checkout-address"]');
  await expect(address.getByLabel(en.address.firstName, { exact: true })).toBeVisible();
  await expect(form.getByLabel(en.checkout.saveAddress)).toBeChecked();
  await choices.nth(1).check({ force: true });
  await expect(address).toHaveCount(0);
  await choices.first().check({ force: true });

  const shipping = { cartId: CUSTOMER_CART, address: { customer_address_uid: "MQ==" } };
  const billing = { cartId: CUSTOMER_CART, address: { same_as_shipping: true } };
  const before = await Promise.all([
    requestCount("SetCheckoutShippingAddress", shipping),
    requestCount("SetCheckoutBillingAddress", billing),
  ]);
  await answer("SetCheckoutShippingAddress", shipping, {
    setShippingAddressesOnCart: { cart: { is_virtual: false } },
  });
  await answer("SetCheckoutBillingAddress", billing, {
    setBillingAddressOnCart: { cart: { is_virtual: false } },
  });
  await continueButton(page).click();
  await expect
    .poll(() =>
      Promise.all([
        requestCount("SetCheckoutShippingAddress", shipping),
        requestCount("SetCheckoutBillingAddress", billing),
      ]),
    )
    .toEqual(before.map((count) => count + 1));
});

/** The board cart's quote as the fixture origin recorded it. */
async function recordedQuote(): Promise<Record<string, unknown>> {
  const { readFile, readdir } = await import("node:fs/promises");
  const path = await import("node:path");
  const folder = path.resolve("tests/fixtures/origin/CheckoutCart");
  for (const file of await readdir(folder)) {
    const recording = JSON.parse(await readFile(path.join(folder, file), "utf8")) as {
      variables?: { cartId?: string };
      response: { data: { cart: Record<string, unknown> } };
    };
    if (recording.variables?.cartId === "e2e-board-cart") return recording.response.data.cart;
  }
  throw new Error("no recording of the board cart's CheckoutCart");
}

test("a step whose action the deployment no longer knows reloads the page, which continues from the quote", async ({
  page,
  context,
}) => {
  // A cart no test writes an address to: the action never reaches Magento here.
  await setCartCookie(context, "e2e-board-cart");
  await page.goto("/checkout");
  await hydrated(emailField(page));
  // What a newer deployment answers an action ID it does not know (no Skew Protection on Hobby).
  await page.route("**/checkout", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await route.fulfill({
      status: 404,
      headers: { "x-nextjs-action-not-found": "1", "content-type": "text/plain" },
      body: "Server action not found.",
    });
  });
  await fillGuestStep(page, "e2e-skew@example.com");
  const reload = page.waitForRequest(
    (request) => request.method() === "GET" && request.isNavigationRequest(),
  );
  await continueButton(page).click();
  await reload;
  await page.unroute("**/checkout");
  await expect(page.getByRole("heading", { level: 1, name: en.checkout.pageTitle })).toBeVisible();
  await expect(emailField(page)).toHaveValue("");
});

test("a cart Magento no longer has goes to the cart, which shows it empty and clears the cookie", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-gone";
  const gone = [
    {
      message: `Could not find a cart with ID "${cartId}"`,
      extensions: { category: "graphql-no-such-entity" },
    },
  ];
  await injectErrors("CheckoutCart", { cartId }, gone);
  // The cart page's reads of it (its hole and the provider's summary) and the repair's check.
  await injectErrors("Cart", { cartId }, gone, 5);
  await injectErrors("CartQuantity", { cartId }, gone, 5);
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.locator('[data-slot="cart-empty"]:visible')).toContainText(en.cart.empty);
  await expect
    .poll(async () => (await context.cookies()).some((cookie) => cookie.name === "sf_cart"))
    .toBe(false);
});

test("the checkout with a cart is private and never stored", async ({ context }) => {
  await setCartCookie(context, "e2e-board-cart");
  const response = await context.request.get("/checkout", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  const cache = response.headers()["cache-control"] ?? "";
  expect(cache).toMatch(/(^|, )private(,|$)/);
  expect(cache).toMatch(/(^|, )no-store(,|$)/);
  expect(cache).not.toMatch(/public|s-maxage/);
});

test("the sign-in offer opens the form in the step; a wrong password shows under it", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  await page.goto("/checkout");
  const offer = page.locator('[data-slot="checkout-sign-in-offer"]');
  const link = offer.getByRole("link", { name: en.checkout.signIn });
  await expect(link).toHaveAttribute("href", "/sign-in?next=%2Fcheckout");
  await hydrated(link);
  await link.click();
  const form = page.locator('[data-slot="checkout-sign-in"]');
  await expect(form.getByRole("textbox", { name: en.checkout.email })).toBeFocused();
  // The card stands in for the offer and the guest's form: one e-mail field, one submit.
  await expect(offer).toHaveCount(0);
  await expect(page.locator('[data-slot="checkout-contact"]')).toHaveCount(0);

  const email = "e2e-customer-1@example.com";
  const password = "not-the-password";
  await injectErrors("GenerateCustomerToken", { email, password }, [
    {
      message: "The account sign-in was incorrect or your account is disabled temporarily.",
      extensions: { category: "graphql-authentication" },
    },
  ]);
  await form.getByRole("textbox", { name: en.checkout.email }).fill(email);
  await form.getByLabel(en.checkout.password).fill(password);
  await form.getByRole("button", { name: en.checkout.signIn }).click();
  await expect(form.getByRole("alert")).toHaveText(en.checkout.credentials);

  await form.getByRole("button", { name: en.checkout.continueAsGuest }).click();
  await expect(form).toHaveCount(0);
  await expect(offer).toBeVisible();
  await expect(link).toBeFocused();
  await expect(page.locator('[data-slot="checkout-contact"]')).toBeVisible();
  await expect(page).toHaveURL(/\/checkout$/);
});

test("without a cart cookie the checkout sends the visitor to the cart", async ({ page }) => {
  await page.goto("/checkout");
  await expect(page).toHaveURL(/\/cart$/);
});

test("the confirmation's stub shows the order number from the address", async ({ page }) => {
  await page.goto("/checkout/confirmation/000000123");
  await expect(
    page.getByRole("heading", { level: 1, name: en.checkout.confirmationTitle }),
  ).toBeVisible();
  await expect(page.locator('main[data-template="confirmation"]')).toContainText(
    en.checkout.confirmationNumber.replace("{number}", "000000123"),
  );
});
