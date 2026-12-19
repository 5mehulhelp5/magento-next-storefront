import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";
import { injectErrors, requestCount } from "../support/fixture-origin";
import { hydrated } from "../support/hydration";
import { fixtures, recording } from "../support/magento";

// The checkout's shell and contact step (P6-13, spec 06 section 2) against the fixture origin's
// recordings of Shubo_E2eFixtures' board carts: the steps, the order summary from Magento's cart,
// the guest's e-mail onto the quote, Magento's refusal, the reload when a deployment no longer knows
// the step's action, the empty-cart state, the sign-in offer and the confirmation's stub. That a
// reload keeps the e-mail (it lives on the quote) runs against local Magento
// (tests/e2e/magento/checkout.spec.ts): a replay answers every read of a cart the same.

/** The guest cart the contact step writes to: the reset writes it again with no e-mail. */
const CONTACT_CART = "e2e-board-cart-nocoupon";

test.beforeAll(async () => {
  if (recording()) await fixtures.resetCarts(["e2e-board-cart", CONTACT_CART]);
});

const steps = (page: Page) => page.locator('[data-slot="checkout-step"]');
const emailField = (page: Page) =>
  page.locator('[data-slot="checkout-contact"]').getByRole("textbox", { name: en.checkout.email });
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

test("a guest's e-mail address goes onto the quote with setGuestEmailOnCart", async ({
  page,
  context,
}) => {
  const email = "e2e-checkout-guest@example.com";
  await setCartCookie(context, CONTACT_CART);
  await page.goto("/checkout");
  await hydrated(emailField(page));
  const before = await requestCount("SetGuestEmail", { cartId: CONTACT_CART, email });
  await emailField(page).fill(email);
  await continueButton(page).click();
  await expect
    .poll(() => requestCount("SetGuestEmail", { cartId: CONTACT_CART, email }))
    .toBe(before + 1);
  await expect(continueButton(page)).toBeEnabled();
  await expect(page.locator('[data-slot="checkout-contact"] [role="alert"]')).toHaveCount(0);
  await expect(emailField(page)).toHaveValue(email);
});

test("an address the browser's rule refuses is not sent; Magento's refusal shows on the field", async ({
  page,
  context,
}) => {
  await setCartCookie(context, CONTACT_CART);
  await page.goto("/checkout");
  await hydrated(emailField(page));
  await emailField(page).fill("not-an-address");
  await continueButton(page).click();
  const field = page.locator('[data-slot="checkout-email"]');
  await expect(field.getByRole("alert")).toHaveText(en.checkout.emailInvalid);
  await expect(emailField(page)).toHaveAttribute("aria-invalid", "true");

  const refused = "e2e-refused@example.com";
  const message = '"e2e-refused@example.com" is not a valid email address.';
  await injectErrors("SetGuestEmail", { cartId: CONTACT_CART, email: refused }, [
    { message, extensions: { category: "graphql-input" } },
  ]);
  await emailField(page).fill(refused);
  await continueButton(page).click();
  await expect(field.getByRole("alert")).toHaveText(message);
});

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
  await emailField(page).fill("e2e-skew@example.com");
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
