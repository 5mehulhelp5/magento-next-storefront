import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";
import {
  BOARD_ADDRESS,
  BOARD_EMAIL,
  contactForm,
  fillAddress,
  fillGuestStep,
} from "../support/checkout";
import { failOnCspViolations } from "../support/csp";
import { injectData, injectErrors, removeInjection, requestCount } from "../support/fixture-origin";
import { boardOrder } from "../support/guest-order";
import { hydrated } from "../support/hydration";
import { fixtures, recording } from "../support/magento";
import { setSessionCookie } from "../support/session";

failOnCspViolations(test);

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

/** Magento's methods for the board's address (the demo's carriers, free shipping first). */
const FREE = {
  carrier_code: "freeshipping",
  method_code: "freeshipping",
  carrier_title: "Free shipping",
  method_title: "Orders over $100",
  available: true,
  amount: { value: 0, currency: "USD" },
};
const FLAT = {
  carrier_code: "flatrate",
  method_code: "flatrate",
  carrier_title: "Flat rate",
  method_title: "Fixed",
  available: true,
  amount: { value: 20, currency: "USD" },
};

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
        shipping_addresses: [
          {
            ...QUOTE_ADDRESS,
            available_shipping_methods: [FREE, FLAT],
            selected_shipping_method: FREE,
          },
        ],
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
  // The quote holds a delivery method too: step 2 is done as well.
  await expect(page.locator('[data-slot="checkout-delivery-done"]')).toHaveText(
    "Free shipping · $0.00",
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
    setShippingAddressesOnCart: { cart: { is_virtual: false, shipping_addresses: [] } },
  });
  await answer("SetCheckoutBillingAddress", billing, {
    setBillingAddressOnCart: { cart: { is_virtual: false, shipping_addresses: [] } },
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

test("without the order's cookie the confirmation shows only the number and the way to the lookup", async ({
  page,
}) => {
  await page.goto("/checkout/confirmation/000000123");
  const main = page.locator('main[data-template="confirmation"]');
  await expect(
    main.getByRole("heading", { level: 1, name: en.checkout.confirmationTitle }),
  ).toBeVisible();
  await expect(main).toContainText(en.checkout.confirmationNumber.replace("{number}", "000000123"));
  await expect(main.getByRole("link", { name: en.account.findGuestOrder })).toHaveAttribute(
    "href",
    "/sales/guest/view",
  );
  await expect(main.locator('[data-slot="confirmation-line"]')).toHaveCount(0);
});

// ---- The delivery step (P6-6, #68; spec 06 sections 2 and 4) ------------------------------------
// Each quote below is an injected answer for a cart of its own (a replay answers every read of a
// cart the same, so a quote's states are injected): the board cart's lines and totals, Anna Berg's
// address, and Magento's methods for it. That Magento finds the methods, that the first is chosen
// when the address is set, and the no-method and virtual flows end to end run against local Magento
// (tests/e2e/magento/checkout.spec.ts).

/** The board cart's quote with step 1 done, Magento's `methods` and the `selected` one. */
async function deliveryQuote(
  methods: readonly (typeof FREE)[],
  selected: typeof FREE | null,
  extra: Record<string, unknown> = {},
) {
  const board = await recordedQuote();
  return {
    cart: {
      ...board,
      email: "anna.berg@example.com",
      shipping_addresses: [
        {
          ...QUOTE_ADDRESS,
          available_shipping_methods: methods,
          selected_shipping_method: selected,
        },
      ],
      billing_address: QUOTE_ADDRESS,
      ...extra,
    },
  };
}

const deliveryStep = (page: Page) =>
  page.locator('[data-slot="checkout-step"][data-step="delivery"]');

test("a quote with its address and no method chosen opens the delivery step on Magento's methods", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-delivery";
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE, FLAT], null));
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const step = deliveryStep(page);
  await expect(step.getByRole("heading", { level: 2 })).toHaveText(en.checkout.stepDelivery);
  const methods = step.getByRole("group", { name: en.checkout.shippingMethod });
  await expect(methods.getByRole("radio")).toHaveCount(2);
  await expect(methods.locator('[data-slot="checkout-method"]')).toHaveText([
    "Free shippingOrders over $100$0.00",
    "Flat rateFixed$20.00",
  ]);
  // Nothing is chosen on the quote, so nothing is checked; Continue asks for a choice, inline.
  await expect(methods.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.locator('[data-slot="checkout-no-delivery"]')).toHaveCount(0);
  const continuePayment = step.getByRole("button", { name: en.checkout.continuePayment });
  await hydrated(continuePayment);
  await continuePayment.click();
  await expect(step.locator('[data-slot="checkout-delivery-error"]')).toHaveText(
    en.checkout.methodRequired,
  );
  await expect(page.locator('[data-slot="checkout-delivery-done"]')).toHaveCount(0);
  // The summary's shipping waits for Magento's: no amount is computed in the browser.
  await expect(
    page.locator('[data-slot="checkout-summary"] [data-slot="checkout-totals"]'),
  ).toContainText(en.checkout.shippingLater);
});

test("choosing a method sets it on the quote, and Continue to payment closes the step as done", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-delivery-choose";
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE, FLAT], null));
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const step = deliveryStep(page);
  const flat = step.getByRole("radio", { name: /Flat rate/ });
  await hydrated(flat);
  const variables = { cartId, carrierCode: "flatrate", methodCode: "flatrate" };
  await answer("SetCheckoutShippingMethod", variables, {
    setShippingMethodsOnCart: { cart: { is_virtual: false } },
  });
  // Magento's quote after the choice: flat rate chosen, its amount in the totals.
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE, FLAT], FLAT));
  const before = await requestCount("SetCheckoutShippingMethod", variables);
  await flat.check({ force: true });
  await expect.poll(() => requestCount("SetCheckoutShippingMethod", variables)).toBe(before + 1);
  await expect(
    page.locator('[data-slot="checkout-summary"] [data-slot="checkout-totals"]'),
  ).toContainText("$20.00");
  await expect(flat).toBeChecked();
  const continuePayment = step.getByRole("button", { name: en.checkout.continuePayment });
  await expect(continuePayment).toBeEnabled();
  await continuePayment.click();
  await expect(page.locator('[data-slot="checkout-delivery-done"]')).toHaveText(
    "Flat rate · $20.00",
  );
  // Change opens it again, on the chosen method.
  await step.getByRole("button", { name: en.checkout.change }).click();
  await expect(step.getByRole("radio", { name: /Flat rate/ })).toBeChecked();
});

test("Magento's refusal of a method shows under the methods, and the step stays open", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-delivery-refused";
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE, FLAT], FREE));
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const step = deliveryStep(page);
  await step.getByRole("button", { name: en.checkout.change }).click();
  const message = "Carrier with such method not found: flatrate, flatrate";
  await removeInjection("SetCheckoutShippingMethod", {
    cartId,
    carrierCode: "flatrate",
    methodCode: "flatrate",
  });
  await injectErrors(
    "SetCheckoutShippingMethod",
    { cartId, carrierCode: "flatrate", methodCode: "flatrate" },
    [{ message, extensions: { category: "graphql-input" } }],
  );
  await step.getByRole("radio", { name: /Flat rate/ }).check({ force: true });
  await expect(step.locator('[data-slot="checkout-delivery-error"]')).toHaveText(message);
  // The quote's choice is back: Magento kept free shipping.
  await expect(step.getByRole("radio", { name: /Free shipping/ })).toBeChecked();
});

test("an address Magento finds no method for says so, with Change and the contact page: no dead end", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-no-delivery";
  await answer("CheckoutCart", { cartId }, await deliveryQuote([], null));
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const step = deliveryStep(page);
  const notice = step.locator('[data-slot="checkout-no-delivery"]');
  await expect(notice).toHaveText(
    `${en.checkout.noDelivery} ${en.checkout.noDeliveryHelp.replace("{contact}", en.checkout.contactUs)}`,
  );
  await expect(notice.getByRole("link", { name: en.checkout.contactUs })).toHaveAttribute(
    "href",
    "/contact",
  );
  await expect(step.getByRole("radio")).toHaveCount(0);
  await expect(step.getByRole("button", { name: en.checkout.continuePayment })).toHaveCount(0);
  // Step 1's Change opens the address form again.
  const contact = page.locator('[data-slot="checkout-step"][data-step="contact"]');
  const change = contact.getByRole("button", { name: en.checkout.change });
  await hydrated(change);
  await change.click();
  await expect(emailField(page)).toHaveValue("anna.berg@example.com");
  await expect(deliveryStep(page).getByRole("heading", { level: 2 })).toHaveText(
    en.checkout.stepDelivery,
  );
  await expect(notice).toHaveCount(0);
});

test("a cart with only virtual items has two steps: contact and billing address, then payment", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-virtual";
  const board = await recordedQuote();
  await answer("CheckoutCart", { cartId }, { cart: { ...board, is_virtual: true } });
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  await expect(steps(page)).toHaveCount(2);
  await expect(steps(page).getByRole("heading", { level: 2 })).toHaveText([
    en.checkout.stepContactVirtual,
    en.checkout.stepPayment,
  ]);
  await expect(steps(page).nth(1).locator("span.figure")).toHaveText("2");
  const form = contactForm(page);
  await hydrated(emailField(page));
  // No billing checkbox and no phone hint about delivery (the owner, #67 point 5).
  await expect(form.getByLabel(en.checkout.billingSame)).toHaveCount(0);
  await expect(form.getByText(en.checkout.telephoneHelp)).toHaveCount(0);
  await expect(form.getByRole("button", { name: en.checkout.continuePayment })).toBeVisible();
});

test("a virtual quote with its billing address shows step 1 done and no delivery step", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-virtual-done";
  const board = await recordedQuote();
  await answer(
    "CheckoutCart",
    { cartId },
    {
      cart: {
        ...board,
        is_virtual: true,
        email: "anna.berg@example.com",
        shipping_addresses: [],
        billing_address: QUOTE_ADDRESS,
      },
    },
  );
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  await expect(page.locator('[data-slot="checkout-contact-done"]')).toContainText(
    "Anna Berg, 24 Harbour Street, Portland, OR 97204, United States",
  );
  await expect(deliveryStep(page)).toHaveCount(0);
  await expect(steps(page).nth(1).getByRole("heading", { level: 2 })).toHaveText(
    en.checkout.stepPayment,
  );
});

test("a method Magento no longer offers for the quote is refused, said so, and the list read again", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-delivery-gone";
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE, FLAT], FREE));
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const step = deliveryStep(page);
  const change = step.getByRole("button", { name: en.checkout.change });
  await hydrated(change);
  await change.click();
  const flat = step.getByRole("radio", { name: /Flat rate/ });
  await expect(flat).toBeVisible();
  // Magento now offers free shipping alone for the quote (the action reads it before it sets).
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE], FREE));
  const variables = { cartId, carrierCode: "flatrate", methodCode: "flatrate" };
  const before = await requestCount("SetCheckoutShippingMethod", variables);
  await flat.check({ force: true });
  await expect(step.locator('[data-slot="checkout-delivery-error"]')).toHaveText(
    en.checkout.methodGone,
  );
  await expect(step.getByRole("radio")).toHaveCount(1);
  await expect(step.getByRole("radio", { name: /Free shipping/ })).toBeChecked();
  expect(await requestCount("SetCheckoutShippingMethod", variables)).toBe(before);
});

test("the arrow keys move the choice at once and set the method the keys rest on, once", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-delivery-keys";
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE, FLAT], FREE));
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const step = deliveryStep(page);
  const change = step.getByRole("button", { name: en.checkout.change });
  await hydrated(change);
  await change.click();
  const free = step.getByRole("radio", { name: /Free shipping/ });
  const flat = step.getByRole("radio", { name: /Flat rate/ });
  const toFlat = { cartId, carrierCode: "flatrate", methodCode: "flatrate" };
  const toFree = { cartId, carrierCode: "freeshipping", methodCode: "freeshipping" };
  await answer("SetCheckoutShippingMethod", toFlat, {
    setShippingMethodsOnCart: { cart: { is_virtual: false } },
  });
  const before = await Promise.all([
    requestCount("SetCheckoutShippingMethod", toFlat),
    requestCount("SetCheckoutShippingMethod", toFree),
  ]);
  await free.focus();
  // Down and back up before the keys rest: the quote's own choice, so nothing is sent.
  await page.keyboard.press("ArrowDown");
  await expect(flat).toBeChecked();
  await page.keyboard.press("ArrowUp");
  await expect(free).toBeChecked();
  await page.waitForTimeout(1_000);
  // Down, and the keys rest: flat rate is sent once.
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE, FLAT], FLAT));
  await page.keyboard.press("ArrowDown");
  await expect(flat).toBeChecked();
  await expect
    .poll(() =>
      Promise.all([
        requestCount("SetCheckoutShippingMethod", toFlat),
        requestCount("SetCheckoutShippingMethod", toFree),
      ]),
    )
    .toEqual([before[0]! + 1, before[1]]);
  await expect(
    page.locator('[data-slot="checkout-summary"] [data-slot="checkout-totals"]'),
  ).toContainText("$20.00");
});

/**
 * Step 1 sent through Continue on a cart of the test's own, every Magento answer injected: the
 * board cart's quote before the step, then `after` once the page reads it again. The page's read
 * after the step is held back `hold` ms, so the loading state can be seen.
 */
async function continueStep1(
  page: Page,
  context: BrowserContext,
  cartId: string,
  after: unknown,
  methods: readonly (typeof FREE)[],
  hold = 0,
) {
  const board = await recordedQuote();
  await answer("CheckoutCart", { cartId }, { cart: board });
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  await hydrated(emailField(page));
  const email = BOARD_EMAIL;
  const answered = {
    shipping_addresses: [{ available_shipping_methods: methods, selected_shipping_method: null }],
  };
  await answer("SetGuestEmail", { cartId, email }, { setGuestEmailOnCart: { cart: { email } } });
  await answer(
    "SetCheckoutShippingAddress",
    { cartId, address: { address: SENT_ADDRESS } },
    { setShippingAddressesOnCart: { cart: { is_virtual: false, ...answered } } },
  );
  await answer(
    "SetCheckoutBillingAddress",
    { cartId, address: { same_as_shipping: true } },
    { setBillingAddressOnCart: { cart: { is_virtual: false, ...answered } } },
  );
  if (methods.length > 0) {
    await answer(
      "SetCheckoutShippingMethod",
      { cartId, carrierCode: methods[0]!.carrier_code, methodCode: methods[0]!.method_code },
      { setShippingMethodsOnCart: { cart: { is_virtual: false } } },
    );
  }
  await answer("CheckoutCart", { cartId }, after);
  if (hold > 0) {
    // The page's read after the step: a GET of the page for the router (its RSC payload).
    await page.route("**/checkout**", async (route) => {
      if (route.request().method() === "GET" && route.request().headers()["rsc"]) {
        await new Promise((resolve) => setTimeout(resolve, hold));
      }
      await route.fallback();
    });
  }
  await fillGuestStep(page, email);
  await continueButton(page).click();
}

test("Continue shows the delivery step loading while the page reads the quote, then its methods, focused", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-delivery-continue";
  await continueStep1(
    page,
    context,
    cartId,
    await deliveryQuote([FREE, FLAT], FREE),
    [FREE, FLAT],
    2_000,
  );
  const step = deliveryStep(page);
  await expect(step).toHaveAttribute("data-state", "loading");
  await expect(step.locator('[data-slot="checkout-delivery-loading"]')).toContainText(
    en.checkout.deliveryFinding,
  );
  await expect(page.locator('[data-slot="checkout-status"]')).toHaveText(
    en.checkout.deliveryFinding,
  );
  // Read once: the live region says the sentence; the spinner's own status says only "Loading".
  await expect(
    page.locator('[role="status"]').filter({ hasText: en.checkout.deliveryFinding }),
  ).toHaveCount(1);
  // Step 1 waits with its form, Continue busy: no second send.
  await expect(continueButton(page)).toBeDisabled();
  await expect(step).toHaveAttribute("data-state", "open", { timeout: 10_000 });
  await expect(step.getByRole("radio", { name: /Free shipping/ })).toBeChecked();
  await expect(page.locator('[data-slot="checkout-contact-done"]')).toContainText(BOARD_EMAIL);
  await expect(step.getByRole("heading", { level: 2 })).toBeFocused();
  await page.unrouteAll({ behavior: "wait" });
});

test("Continue to an address Magento finds no method for shows the message in the delivery step", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-no-delivery-continue";
  await continueStep1(page, context, cartId, await deliveryQuote([], null), []);
  const notice = deliveryStep(page).locator('[data-slot="checkout-no-delivery"]');
  await expect(notice).toContainText(en.checkout.noDelivery);
  await expect(deliveryStep(page).getByRole("radio")).toHaveCount(0);
  // No method was chosen: Magento offered none.
  expect(
    await requestCount("SetCheckoutShippingMethod", {
      cartId,
      carrierCode: "freeshipping",
      methodCode: "freeshipping",
    }),
  ).toBe(0);
});

test("a keyboard choice followed at once by Continue sets it first, and the done line names it", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-delivery-keys-continue";
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE, FLAT], FREE));
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const step = deliveryStep(page);
  const change = step.getByRole("button", { name: en.checkout.change });
  await hydrated(change);
  await change.click();
  const toFlat = { cartId, carrierCode: "flatrate", methodCode: "flatrate" };
  await answer("SetCheckoutShippingMethod", toFlat, {
    setShippingMethodsOnCart: { cart: { is_virtual: false } },
  });
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE, FLAT], FLAT));
  const before = await requestCount("SetCheckoutShippingMethod", toFlat);
  await step.getByRole("radio", { name: /Free shipping/ }).focus();
  await page.keyboard.press("ArrowDown");
  await step.getByRole("button", { name: en.checkout.continuePayment }).click();
  await expect(page.locator('[data-slot="checkout-delivery-done"]')).toHaveText(
    "Flat rate · $20.00",
  );
  expect(await requestCount("SetCheckoutShippingMethod", toFlat)).toBe(before + 1);
});

test("a changed address keeps the previous methods dimmed and out of reach while its own load", async ({
  page,
  context,
}) => {
  const cartId = "e2e-checkout-delivery-readdress";
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE, FLAT], FREE));
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const contact = page.locator('[data-slot="checkout-step"][data-step="contact"]');
  const change = contact.getByRole("button", { name: en.checkout.change });
  await hydrated(change);
  await change.click();
  const email = BOARD_EMAIL;
  const answered = {
    shipping_addresses: [
      { available_shipping_methods: [FREE, FLAT], selected_shipping_method: FREE },
    ],
  };
  await answer("SetGuestEmail", { cartId, email }, { setGuestEmailOnCart: { cart: { email } } });
  await answer(
    "SetCheckoutShippingAddress",
    { cartId, address: { address: SENT_ADDRESS } },
    { setShippingAddressesOnCart: { cart: { is_virtual: false, ...answered } } },
  );
  await answer(
    "SetCheckoutBillingAddress",
    { cartId, address: { same_as_shipping: true } },
    { setBillingAddressOnCart: { cart: { is_virtual: false, ...answered } } },
  );
  await page.route("**/checkout**", async (route) => {
    if (route.request().method() === "GET" && route.request().headers()["rsc"]) {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
    await route.fallback();
  });
  await fillGuestStep(page, email);
  await continueButton(page).click();
  const step = deliveryStep(page);
  await expect(step).toHaveAttribute("data-state", "loading");
  const old = step.locator('[data-slot="checkout-delivery-loading"] [inert]');
  await expect(old.locator("label")).toHaveCount(2);
  await expect(old).toHaveCSS("opacity", "0.5");
  await expect(step).toHaveAttribute("data-state", "open", { timeout: 10_000 });
  await expect(step.getByRole("radio", { name: /Free shipping/ })).toBeChecked();
  await page.unrouteAll({ behavior: "wait" });
});

// ---- The payment step and placement (P6-7, #69; spec 06 sections 5 and 5.2) ---------------------
// The board cart's quote with steps 1 and 2 done and Magento's offline methods, for a cart of each
// test's own; the store's agreement is its recording's (`Shubo_DemoContent`'s). The order itself is
// an injected answer: that one order arrives in Magento, whatever the shopper does, runs against
// Magento (tests/e2e/magento/placement.spec.ts).

const OFFLINE = {
  available_payment_methods: [
    { code: "banktransfer", title: "Bank transfer" },
    { code: "cashondelivery", title: "Cash on delivery" },
  ],
  selected_payment_method: { code: "" },
};

const paymentStep = (page: Page) =>
  page.locator('[data-slot="checkout-step"][data-step="payment"]');

test("the payment step lists Magento's methods, asks for the terms inline, and places the order once", async ({
  page,
  context,
}) => {
  // A cart of this run's own: the placement it leaves in Redis would answer a later run.
  const cartId = `e2e-checkout-payment-${crypto.randomUUID()}`;
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE], FREE, OFFLINE));
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const step = paymentStep(page);
  await expect(step).toHaveAttribute("data-state", "open");
  const methods = step.getByRole("group", { name: en.checkout.paymentMethod });
  await expect(methods.locator('[data-slot="checkout-payment-method"]')).toHaveText([
    `Bank transfer${en.checkout.paymentNoteBanktransfer}`,
    `Cash on delivery${en.checkout.paymentNoteCashondelivery}`,
  ]);
  await expect(methods.getByRole("radio", { name: /Bank transfer/ })).toBeChecked();
  const place = step.locator('[data-slot="checkout-place-order"]');
  await hydrated(place);
  const agreements = step.locator('[data-slot="checkout-agreements"]').getByRole("checkbox");
  const variables = { cartId };
  await answer(
    "SetCheckoutPaymentMethod",
    { cartId, method: { code: "cashondelivery" } },
    {
      setPaymentMethodOnCart: { cart: { selected_payment_method: { code: "cashondelivery" } } },
    },
  );
  await answer("PlaceCheckoutOrder", variables, {
    placeOrder: { errors: [], orderV2: { number: "000000777", token: "guest-token" } },
  });
  await methods.getByRole("radio", { name: /Cash on delivery/ }).check({ force: true });
  if ((await agreements.count()) > 0) {
    // The agreement's name links to the shop's page of that name (the owner, #69 point 2).
    await expect(
      step.locator('[data-slot="checkout-agreements"]').getByRole("link", {
        name: "Terms and conditions",
      }),
    ).toHaveAttribute("href", "/terms-and-conditions");
    await place.click();
    await expect(step).toContainText(en.checkout.agreementRequired);
    expect(await requestCount("PlaceCheckoutOrder", variables)).toBe(0);
    for (const agreement of await agreements.all()) await agreement.check({ force: true });
  }
  // The confirmation reads the guest's order with the token the placement kept (P6-9).
  await answer(
    "GuestOrderByToken",
    { token: "guest-token" },
    { guestOrderByToken: { ...boardOrder(), number: "000000777" } },
  );
  await place.dblclick();
  await page.waitForURL(/\/checkout\/confirmation\/000000777$/);
  expect(await requestCount("PlaceCheckoutOrder", variables)).toBe(1);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: en.checkout.confirmationThanks.replace("{name}", "Anna"),
    }),
  ).toBeVisible();
});

// The owner, #71 point 6 (D-207).
test("a second tab that presses Place order after the first shows the same confirmation", async ({
  page,
  context,
}) => {
  const cartId = `e2e-checkout-payment-tabs-${crypto.randomUUID()}`;
  const token = `tabs-token-${cartId}`;
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE], FREE, OFFLINE));
  await answer(
    "SetCheckoutPaymentMethod",
    { cartId, method: { code: "banktransfer" } },
    {
      setPaymentMethodOnCart: { cart: { selected_payment_method: { code: "banktransfer" } } },
    },
  );
  await answer(
    "PlaceCheckoutOrder",
    { cartId },
    { placeOrder: { errors: [], orderV2: { number: "000000778", token } } },
  );
  await answer(
    "GuestOrderByToken",
    { token },
    { guestOrderByToken: { ...boardOrder(), number: "000000778" } },
  );
  await setCartCookie(context, cartId);
  const second = await context.newPage();
  for (const tab of [page, second]) {
    await tab.goto("/checkout");
    await hydrated(paymentStep(tab).locator('[data-slot="checkout-place-order"]'));
    const agreements = paymentStep(tab)
      .locator('[data-slot="checkout-agreements"]')
      .getByRole("checkbox");
    for (const agreement of await agreements.all()) await agreement.check({ force: true });
  }
  for (const tab of [page, second]) {
    await paymentStep(tab).locator('[data-slot="checkout-place-order"]').click();
    await tab.waitForURL(/\/checkout\/confirmation\/000000778$/);
    await expect(
      tab.getByRole("heading", {
        level: 1,
        name: en.checkout.confirmationThanks.replace("{name}", "Anna"),
      }),
    ).toBeVisible();
  }
  expect(await requestCount("PlaceCheckoutOrder", { cartId })).toBe(1);
});

test("Magento's refusal of the order is shown, and Place order can be pressed again", async ({
  page,
  context,
}) => {
  const cartId = `e2e-checkout-payment-refused-${crypto.randomUUID()}`;
  await answer("CheckoutCart", { cartId }, await deliveryQuote([FREE], FREE, OFFLINE));
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  const step = paymentStep(page);
  const place = step.locator('[data-slot="checkout-place-order"]');
  await hydrated(place);
  await answer(
    "SetCheckoutPaymentMethod",
    { cartId, method: { code: "banktransfer" } },
    {
      setPaymentMethodOnCart: { cart: { selected_payment_method: { code: "banktransfer" } } },
    },
  );
  const message = "The requested qty is not available";
  // Before a refusal is recorded, Magento is asked whether the cart has an order (D-205): it has none.
  await answer(
    "OrderByCartId",
    { cartId },
    { orderByCartId: { status: "NOT_PLACED", order: null } },
  );
  await answer(
    "PlaceCheckoutOrder",
    { cartId },
    {
      placeOrder: { errors: [{ code: "UNABLE_TO_PLACE_ORDER", message }], orderV2: null },
    },
  );
  const agreements = step.locator('[data-slot="checkout-agreements"]').getByRole("checkbox");
  for (const agreement of await agreements.all()) await agreement.check({ force: true });
  await place.click();
  const note = step.locator('[data-slot="checkout-placement-note"]');
  await expect(note).toHaveAttribute("data-state", "failed");
  await expect(note).toContainText(en.checkout.placeFailed);
  await expect(note).toContainText(message);
  await expect(place).toBeEnabled();
  await expect(place).toHaveText(en.checkout.placeOrder);
});
