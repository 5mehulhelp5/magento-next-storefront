import { readFileSync } from "node:fs";
import path from "node:path";

import type { Locator, Page } from "@playwright/test";

import { setCartCookie } from "../../e2e/support/cart";
import {
  injectCouponRefusal,
  injectData,
  injectErrors,
  removeInjection,
} from "../../e2e/support/fixture-origin";
import { CANCELLATION_INPUT } from "../../e2e/support/guest-order";
import { hydrated } from "../../e2e/support/hydration";
import { setSessionCookie } from "../../e2e/support/session";

import { ACCOUNT_STATE_TOKEN } from "./account-states";
import { DRAWERS } from "./drawers";
import { MENUS } from "./menus";

// The named steps a board's `setup` lists (spec 11, section 4): each brings the page into the
// board's state. Steps use the pointer, never the keyboard, so no focus ring is in the picture,
// and leave the pointer where it shows no hover state.

/** The cart drawer, opened by Add to cart, once Magento's answer is in it (P5-1). */
async function addToCart(page: Page) {
  await page.locator('[data-slot="add-to-cart"]:visible').click();
  const drawer = page.locator('[data-slot="cart-drawer"]');
  await drawer.waitFor({ state: "visible" });
  await drawer.locator('[data-slot="cart-announcement"]').waitFor();
  await drawer.locator('[data-slot="cart-line"][data-pending]').waitFor({ state: "detached" });
  await page.mouse.move(0, 0);
}

/**
 * The cart lines a line's editor opens in (#547): the drawer's when it is open, else the cart
 * page's.
 */
async function cartLines(page: Page): Promise<Locator> {
  const drawer = page.locator('[data-slot="cart-drawer"]');
  return (await drawer.isVisible())
    ? drawer.locator('[data-slot="cart-lines"]')
    : page.locator('main [data-slot="cart-lines"]');
}

const editor = (page: Page) => page.locator('[data-slot="cart-line-editor"]');

/** The recorded answer whose operation and variables are these (the board carts' own). */
function recorded(operation: string, file: string): Record<string, unknown> {
  // The design tests run in the storefront's folder (Playwright's config), as CommonJS.
  const recording = path.resolve("tests/fixtures/origin", operation, `${file}.json`);
  return (
    JSON.parse(readFileSync(recording, "utf8")) as { response: { data: Record<string, unknown> } }
  ).response.data;
}

/** Magento's refusal of a new choice it has no stock for (#547), as 2.4.9 words it. */
const NO_STOCK = { code: "INSUFFICIENT_STOCK", message: "The requested qty is not available" };

/** The Linen Wrap Dress's Sand and S (the demo catalogue's value UIDs). */
const SAND = "Y29uZmlndXJhYmxlLzkzLzc=";
const SIZE_S = "Y29uZmlndXJhYmxlLzEzOC8zMQ==";

/** The address the account boards draw. */
const BOARD_EMAIL = "anna.berg@example.com";

/** Magento's refusal of an address and password, as a 200 answer (the action reads it as a 401). */
const SIGN_IN_REFUSAL = [
  {
    message: "The account sign-in was incorrect or your account is disabled temporarily.",
    extensions: { category: "graphql-authentication" },
  },
];

/** The menu drawer opened, once its foot knows who is signed in (P5-2). */
async function openMenuDrawer(page: Page) {
  const drawer = DRAWERS["menu-drawer"]!;
  await drawer.trigger(page).click();
  await drawer.dialog(page).waitFor({ state: "visible" });
  await page.locator('[data-slot="drawer-foot"]:not([aria-busy])').waitFor();
  await page.mouse.move(0, 0);
}

/** The toast bench's button (#546) pressed, once its toasts are in the region. */
async function raiseToasts(page: Page, button: string, count: number) {
  await page.locator(`[data-test="${button}"]`).click();
  await page
    .locator('[data-slot="toast-region"] [data-slot="toast"]')
    .nth(count - 1)
    .waitFor();
  await page.mouse.move(0, 0);
}

/**
 * Leaves no element focused and moves the keyboard's starting point to the page's top (a click on
 * the announcement bar), as on a fresh load: a form's submit keeps the focus after the answer.
 */
async function blur(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.mouse.click(1, 1);
  await page.mouse.move(0, 0);
}

/** The guest order lookup sent with these details, and Magento finding no order with them. */
export async function lookupNotFound(
  page: Page,
  details: { number: string; email: string; lastname: string },
): Promise<void> {
  await injectErrors("GuestOrderLookup", details, [
    {
      message: "We couldn't locate an order with the information provided.",
      extensions: { category: "graphql-no-such-entity" },
    },
  ]);
  const form = page.locator('[data-slot="guest-order-lookup"]');
  const submit = form.getByRole("button", { name: "Find order" });
  await hydrated(submit);
  await form.getByLabel("Order number", { exact: true }).fill(details.number);
  await form.getByLabel("Email", { exact: true }).fill(details.email);
  await form.getByLabel("Billing last name", { exact: true }).fill(details.lastname);
  await submit.click();
  await form.getByRole("alert").waitFor();
  await blur(page);
}

export const SETUP: Record<string, (page: Page) => Promise<void>> = {
  /**
   * "Checkout · 1 contact and address" (P6-5): the guest's form filled as the boards draw it, with
   * no ZIP code, and Continue pressed: the browser's check of the country's rule refuses the ZIP
   * code and nothing is sent.
   */
  "fill-checkout-address": async (page) => {
    const form = page.locator('form[data-slot="checkout-contact"]:not([inert])');
    const address = form.locator('[data-slot="checkout-address"]');
    const field = (label: string) => address.getByLabel(label, { exact: true });
    // Typed before hydration, a select's choice is rendered over by React's state.
    await hydrated(form.getByRole("button", { name: "Continue to delivery" }));
    await field("Email").fill(BOARD_EMAIL);
    await field("First name").fill("Anna");
    await field("Last name").fill("Berg");
    await field("Country").selectOption("US");
    await field("Street address").fill("24 Harbour Street");
    await field("City").fill("Portland");
    await field("State").selectOption({ label: "Oregon" });
    await field("Phone").fill("+1 503 555 0142");
    await form.getByRole("button", { name: "Continue to delivery" }).click();
    await address.locator('[data-slot="field-error"]').waitFor();
    await blur(page);
  },
  /**
   * "Checkout · 2 delivery" (P6-6): the board cart's quote after step 1, on a cart of this state's
   * own so no other board's or state's read is answered from it: Anna Berg's address, and
   * Magento's two methods for it (the demo's free shipping and flat rate). The page opens on the
   * delivery step, and free shipping is chosen, as the board draws: Magento's answers are injections
   * built from the board cart's recording (a replay answers every read of a cart the same), the
   * quote read after the choice holding it.
   */
  "open-checkout-delivery": async (page) => {
    // One cart per state: the interaction check opens two states of a board at once.
    const cartId = `e2e-design-checkout-delivery-${crypto.randomUUID()}`;
    const free = {
      carrier_code: "freeshipping",
      method_code: "freeshipping",
      carrier_title: "Free shipping",
      method_title: "Orders over $100",
      available: true,
      amount: { value: 0, currency: "USD" },
    };
    const flat = {
      carrier_code: "flatrate",
      method_code: "flatrate",
      carrier_title: "Flat rate",
      method_title: "Fixed",
      available: true,
      amount: { value: 20, currency: "USD" },
    };
    const quoted = {
      firstname: "Anna",
      lastname: "Berg",
      company: null,
      street: ["24 Harbour Street"],
      city: "Portland",
      region: { code: "OR", label: "Oregon", region_id: 49 },
      postcode: "97204",
      country: { code: "US", label: "United States" },
      telephone: "+1 503 555 0142",
      vat_id: null,
      customer_address_uid: null,
    };
    const board = recorded("CheckoutCart", "8f4ccb9bf2047be2").cart as Record<string, unknown>;
    const quote = (selected: typeof free | null) => ({
      cart: {
        ...board,
        email: BOARD_EMAIL,
        shipping_addresses: [
          {
            ...quoted,
            available_shipping_methods: [free, flat],
            selected_shipping_method: selected,
          },
        ],
        billing_address: quoted,
      },
    });
    const answer = async (operation: string, variables: Record<string, unknown>, data: unknown) => {
      await removeInjection(operation, variables);
      await injectData(operation, variables, data, 20);
    };
    await answer("CheckoutCart", { cartId }, quote(null));
    await setCartCookie(page.context(), cartId);
    await page.goto("/checkout");
    const step = page.locator('[data-slot="checkout-step"][data-step="delivery"]');
    const choice = step.getByRole("radio", { name: /Free shipping/ });
    await hydrated(choice);
    await answer(
      "SetCheckoutShippingMethod",
      { cartId, carrierCode: "freeshipping", methodCode: "freeshipping" },
      { setShippingMethodsOnCart: { cart: { is_virtual: false } } },
    );
    await answer("CheckoutCart", { cartId }, quote(free));
    await choice.check({ force: true });
    await page
      .locator('[data-slot="checkout-summary"] [data-slot="checkout-totals"]')
      .getByText("$0.00")
      .waitFor({ state: "attached" });
    await step.getByRole("button", { name: "Continue to payment" }).waitFor();
    await page.waitForFunction(
      () =>
        !document.querySelector(
          '[data-slot="checkout-step"][data-step="delivery"] button[aria-busy="true"]',
        ),
    );
    await blur(page);
  },
  /**
   * "Checkout · 3 payment and review" (P6-7, #69): the board cart's quote with steps 1 and 2 done,
   * on a cart of this state's own: Anna Berg's address, free shipping chosen, and Magento's offline
   * methods for it (the demo's bank transfer and cash on delivery). The page opens on the payment
   * step, as the board draws, its first method chosen; the store's agreement is its recording's.
   */
  "open-checkout-payment": async (page) => {
    const cartId = `e2e-design-checkout-payment-${crypto.randomUUID()}`;
    const free = {
      carrier_code: "freeshipping",
      method_code: "freeshipping",
      carrier_title: "Free shipping",
      method_title: "Orders over $100",
      available: true,
      amount: { value: 0, currency: "USD" },
    };
    const quoted = {
      firstname: "Anna",
      lastname: "Berg",
      company: null,
      street: ["24 Harbour Street"],
      city: "Portland",
      region: { code: "OR", label: "Oregon", region_id: 49 },
      postcode: "97204",
      country: { code: "US", label: "United States" },
      telephone: "+1 503 555 0142",
      vat_id: null,
      customer_address_uid: null,
    };
    const board = recorded("CheckoutCart", "8f4ccb9bf2047be2").cart as Record<string, unknown>;
    await removeInjection("CheckoutCart", { cartId });
    await injectData(
      "CheckoutCart",
      { cartId },
      {
        cart: {
          ...board,
          email: BOARD_EMAIL,
          shipping_addresses: [
            { ...quoted, available_shipping_methods: [free], selected_shipping_method: free },
          ],
          billing_address: quoted,
          available_payment_methods: [
            { code: "banktransfer", title: "Bank transfer" },
            { code: "cashondelivery", title: "Cash on delivery" },
          ],
          selected_payment_method: { code: "" },
        },
      },
      20,
    );
    await setCartCookie(page.context(), cartId);
    await page.goto("/checkout");
    const step = page.locator('[data-slot="checkout-step"][data-step="payment"]');
    await hydrated(step.locator('[data-slot="checkout-place-order"]'));
    await blur(page);
  },
  /**
   * "Checkout · step 1 states", sign in from checkout (P6-5): the sign-in card opened in the step,
   * and the board's address with a password Magento refuses.
   */
  "open-checkout-sign-in-refused": async (page) => {
    const password = "xxxxxxxx";
    await injectErrors("GenerateCustomerToken", { email: BOARD_EMAIL, password }, SIGN_IN_REFUSAL);
    const panel = page.locator('[data-slot="states-sign-in"]');
    await hydrated(panel.getByRole("link", { name: "Sign in" }));
    await panel.getByRole("link", { name: "Sign in" }).click();
    const card = panel.locator('[data-slot="checkout-sign-in"]');
    await card.getByLabel("Email", { exact: true }).fill(BOARD_EMAIL);
    await card.getByLabel("Password", { exact: true }).fill(password);
    await card.getByRole("button", { name: "Sign in" }).click();
    await card.locator('[data-slot="field-error"]').waitFor();
    await blur(page);
  },
  /**
   * "Account · mobile · address form, error" (P6-5): the board's phone number, which the browser's
   * check refuses, and Save address pressed.
   */
  "refuse-address-phone": async (page) => {
    const form = page.locator('form[data-slot="address-form"]:visible:not([inert])');
    await hydrated(form.getByRole("button", { name: "Save address" }));
    await form.getByLabel("Phone", { exact: true }).fill("030 12a 345");
    await form.getByRole("button", { name: "Save address" }).click();
    await form.locator('[data-slot="field-error"]').waitFor();
    await blur(page);
  },
  /** "Product · desktop · downloadable": the Size M pattern chosen (no link is chosen at first). */
  "choose-size-m": async (page) => {
    const form = page.locator('[data-slot="product-options"][data-kind="downloadable"]');
    await form.getByText("Size M", { exact: true }).click();
    await form.getByRole("checkbox", { name: "Size M" }).and(page.locator(":checked")).waitFor();
    await blur(page);
  },
  /**
   * "Product · desktop · bundle": the socks item's Merino pair chosen, which shows its quantity
   * stepper at Magento's default quantity (no selection of that item is a default in Magento).
   */
  "choose-merino-socks": async (page) => {
    const form = page.locator('[data-slot="product-options"][data-kind="bundle"]');
    await form.getByText("Merino Hiking Socks", { exact: true }).click();
    await form.locator('[data-slot="quantity-stepper"]').first().waitFor();
    await blur(page);
  },
  /** "Cart drawer": the buy box's Add to cart pressed, the drawer open with Magento's answer. */
  "add-to-cart": addToCart,
  /**
   * "Cart drawer · add refused, inline" (#546): the board cart's add of the Linen Wrap Dress (Olive,
   * S) refused by Magento for stock (a refusal is never recorded), the cart as it was.
   */
  "add-to-cart-refused": async (page) => {
    const cartId = "e2e-board-drawer";
    const { cart } = recorded("Cart", "b4aaaf2f022ef7f2");
    await injectData(
      "AddToCart",
      {
        cartId,
        items: [
          {
            sku: "W-DRS-01",
            quantity: 1,
            selected_options: ["Y29uZmlndXJhYmxlLzEzOC8zMQ==", "Y29uZmlndXJhYmxlLzkzLzEw"],
          },
        ],
      },
      { addProductsToCart: { user_errors: [NO_STOCK], cart } },
    );
    await page.locator('[data-slot="add-to-cart"]:visible').click();
    const drawer = page.locator('[data-slot="cart-drawer"]');
    await drawer.locator('[data-slot="cart-line-refused"]').waitFor();
    await page.mouse.move(0, 0);
  },
  /** "Toasts · three at once" (#546): the bench's three. */
  "raise-board-toasts": (page) => raiseToasts(page, "board", 3),
  /** "Cart page · reorder partly added, toast" (#579): the toast `/cart?reorder=partial` raised. */
  "wait-cart-toast": async (page) => {
    await page.locator('[data-slot="toast-region"] [data-slot="toast"]').waitFor();
    await page.mouse.move(0, 0);
  },
  /**
   * "Cart page · an item was removed, toast" (#562): the browser's memory of the board cart's lines
   * given one more, which Magento's answer does not have, and the page loaded again.
   */
  "remember-gone-line": async (page) => {
    // The memory holds the page's own read of the cart, not only the summary's (which has none):
    // otherwise the first load's comparison could see the added line before the reload.
    await page.waitForFunction(
      (key) =>
        (JSON.parse(localStorage.getItem(key) ?? "null") as { read: string | null } | null)?.read !=
        null,
      "sf_cart_known",
    );
    await page.evaluate((key) => {
      const known = JSON.parse(localStorage.getItem(key) ?? "{}") as { lines: string[] };
      localStorage.setItem(
        key,
        JSON.stringify({ ...known, lines: [...known.lines, "MTIzNDU2Nzg="] }),
      );
    }, "sf_cart_known");
    await page.reload();
    await page.locator('[data-slot="toast-region"] [data-slot="toast"]').waitFor();
    await page.mouse.move(0, 0);
  },
  /** "Product · mobile · wishlist refused" (#546): the bench's wishlist refusal. */
  "raise-wishlist-refused": (page) => raiseToasts(page, "board-wishlist", 1),
  /**
   * "Cart drawer · mobile · updating, line error": the second line's quantity raised twice while
   * its change is on its way (the request held, never answered), so it and the totals read
   * "Updating…"; the third line is the fixture cart's line over stock, with Magento's message.
   */
  "raise-second-line-held": async (page) => {
    await page.route("**/*", (route) =>
      route.request().method() === "POST" && route.request().headers()["next-action"]
        ? new Promise(() => {})
        : route.fallback(),
    );
    const increase = page
      .locator('[data-slot="cart-drawer"] [data-slot="cart-line"]')
      .nth(1)
      .getByRole("button", { name: "Increase quantity" });
    await increase.click();
    await increase.click();
    await page.mouse.move(0, 0);
  },
  /** "Cart drawer · mobile · empty": the drawer's only line removed. */
  "remove-only-line": async (page) => {
    const drawer = page.locator('[data-slot="cart-drawer"]');
    await drawer.getByRole("button", { name: /^Remove / }).click();
    await drawer.locator('[data-slot="cart-drawer-empty"]').waitFor();
    await page.mouse.move(0, 0);
  },
  /**
   * "Cart page · mobile · coupon error": the demo's expired coupon entered and refused. The
   * fixture origin answers it with Magento's refusal (a refusal is never recorded).
   */
  "apply-expired-coupon": async (page) => {
    await injectCouponRefusal("e2e-board-cart-nocoupon", "SUMMER15");
    const form = page.locator('[data-slot="coupon-form"]');
    await form.getByRole("textbox").fill("SUMMER15");
    await form.getByRole("button").click();
    await form.getByRole("alert").waitFor();
    await page.mouse.move(0, 0);
  },
  /** "Cart drawer · edit open" and the page's: the first line's Edit pressed, its options shown. */
  "edit-first-line": async (page) => {
    const lines = await cartLines(page);
    await lines
      .locator('[data-slot="cart-line"]')
      .first()
      .getByRole("button", { name: /^Edit / })
      .click();
    await editor(page).locator("fieldset").first().waitFor();
    await page.mouse.move(0, 0);
  },
  /**
   * The dress's Sand chosen in the open editor, in the line's size S (#547): in M, Black would show
   * sold out (the demo's Black M), which the boards do not draw.
   */
  "edit-choose-sand": async (page) => {
    await editor(page)
      .getByRole("button", { name: /^Colour Sand/ })
      .click();
    await editor(page)
      .getByRole("button", { name: "Save changes" })
      .and(page.locator(":enabled"))
      .waitFor();
    await page.mouse.move(0, 0);
  },
  /** The dress's Black in size M, which is sold out (the demo catalogue's), chosen (#547). */
  "edit-choose-black-m": async (page) => {
    await editor(page)
      .getByRole("button", { name: /^Colour Black/ })
      .click();
    await editor(page)
      .getByRole("button", { name: /^Size M/ })
      .click();
    await editor(page).getByRole("alert").waitFor();
    // A click on the legend moves the browser's Tab starting point off Size M, back before the
    // editor's controls, as the board's Tab order check starts from the region's first control.
    await editor(page).locator("legend").first().click();
    await page.mouse.move(0, 0);
  },
  /** Save pressed, the change held unanswered, so the line and the totals read "Updating…" (#547). */
  "edit-save-held": async (page) => {
    await page.route("**/*", (route) =>
      route.request().method() === "POST" && route.request().headers()["next-action"]
        ? new Promise(() => {})
        : route.fallback(),
    );
    await editor(page).getByRole("button", { name: "Save changes" }).click();
    await editor(page).getByRole("button", { name: "Saving…" }).waitFor();
    await page.mouse.move(0, 0);
  },
  /**
   * Save pressed and Magento's refusal of the add answered by the fixture origin (a refusal is
   * never recorded): the editor stays open with Magento's message (#547). In the drawer the cart
   * the action reads first is the one the add made (the board cart's own recording is from before).
   */
  "edit-save-refused": async (page) => {
    const drawer = await page.locator('[data-slot="cart-drawer"]').isVisible();
    const cartId = drawer ? "e2e-board-drawer" : "e2e-board-cart";
    const cart = drawer
      ? (recorded("AddToCart", "b9118bfbf17c6471").addProductsToCart as { cart: unknown }).cart
      : recorded("Cart", "8f4ccb9bf2047be2").cart;
    if (drawer) await injectData("Cart", { cartId }, { cart });
    for (const selected of [
      [SAND, SIZE_S],
      [SIZE_S, SAND],
    ]) {
      await injectData(
        "AddToCart",
        { cartId, items: [{ sku: "W-DRS-01", quantity: 1, selected_options: selected }] },
        { addProductsToCart: { user_errors: [NO_STOCK], cart } },
      );
    }
    await editor(page).getByRole("button", { name: "Save changes" }).click();
    await editor(page).getByRole("alert").waitFor();
    await page.mouse.move(0, 0);
  },
  /** "Menu drawer · mobile · guest": the drawer open. */
  "open-menu-drawer": openMenuDrawer,
  /**
   * "Menu drawer · mobile · signed in": a session cookie, the customer's name answered by the
   * fixture origin, and the drawer open (P5-2).
   */
  "open-menu-drawer-signed-in": async (page) => {
    await setSessionCookie(page.context());
    await injectData(
      "CustomerProfile",
      {},
      { customer: { firstname: "Anna", lastname: "Berg", email: BOARD_EMAIL } },
    );
    await openMenuDrawer(page);
  },
  /**
   * "Guest order lookup · not found" (P6-9): the board's three details sent, and Magento finding no
   * order with them (`graphql-no-such-entity`, as it answers whichever detail is wrong).
   */
  "lookup-not-found": (page) =>
    lookupNotFound(page, { number: "000000042", email: BOARD_EMAIL, lastname: "Berg" }),
  /**
   * "Guest order cancellation · could not confirm" (P6-9, D-208): the button pressed, and Magento's
   * `confirmCancelOrder` failing.
   */
  "cancellation-unanswered": async (page) => {
    await injectErrors("ConfirmGuestOrderCancel", CANCELLATION_INPUT, [
      { message: "Internal server error" },
    ]);
    const view = page.locator('[data-slot="guest-cancellation"]:not([aria-busy])');
    const button = view.getByRole("button", { name: /^Cancel order/ });
    await hydrated(button);
    await button.click();
    await view.getByRole("alert").waitFor();
    await blur(page);
  },
  /** "Account · sign in or register": the board's address and a wrong password, refused (P5-2). */
  "sign-in-refused": async (page) => {
    const password = "xxxxxxxxxx";
    await injectErrors("GenerateCustomerToken", { email: BOARD_EMAIL, password }, SIGN_IN_REFUSAL);
    const card = page.locator('[data-slot="sign-in"]');
    await card.getByLabel("Email", { exact: true }).fill(BOARD_EMAIL);
    await card.getByLabel("Password", { exact: true }).fill(password);
    await card.getByRole("button", { name: "Sign in" }).click();
    await card.getByRole("alert").waitFor();
    await blur(page);
  },
  /**
   * "Account · mobile · sign in, submitting" (#555, D-195): the board's address and password sent,
   * the action held unanswered, so the button stays busy with its spinner and words.
   */
  "sign-in-sending": async (page) => {
    const card = page.locator('[data-slot="sign-in"]');
    await card.getByLabel("Email", { exact: true }).fill(BOARD_EMAIL);
    await card.getByLabel("Password", { exact: true }).fill("xxxxxxxxxx");
    await page.route("**/*", (route) =>
      route.request().method() === "POST" && route.request().headers()["next-action"]
        ? undefined
        : route.fallback(),
    );
    await card.getByRole("button", { name: "Sign in" }).click();
    await card.locator('button[aria-busy="true"]').waitFor();
    await blur(page);
  },
  /**
   * "Register · mobile · create an account, error" (#555, D-195): the board's first name, no last
   * name and an unfinished address, refused by the form's own rules before anything is sent.
   */
  "register-refused-fields": async (page) => {
    const card = page.locator('[data-slot="register"]');
    await card.getByLabel("First name", { exact: true }).fill("Anna");
    await card.getByLabel("Email", { exact: true }).fill("anna.berg@");
    await card.getByLabel("Password", { exact: true }).fill("xxxxxxxxxx");
    await card.getByRole("button", { name: "Create account" }).click();
    await card.getByText("Enter your last name.").waitFor();
    await blur(page);
  },
  /** "Password · forgot password, sent": the board's address sent (P5-2). */
  "send-reset-link": async (page) => {
    await injectData(
      "RequestPasswordReset",
      { email: BOARD_EMAIL },
      {
        requestPasswordResetEmail: true,
      },
    );
    const form = page.locator('[data-slot="forgot-password"]');
    await form.getByLabel("Email", { exact: true }).fill(BOARD_EMAIL);
    await form.getByRole("button", { name: "Send the link" }).click();
    await form.getByRole("status").waitFor();
    await blur(page);
  },
  /**
   * "Register · check your email": an account created while Magento asks for the address to be
   * confirmed, so its sign-in is refused (P5-2).
   */
  "register-check-email": async (page) => {
    const customer = { firstName: "Anna", lastName: "Berg", password: "E2e-Board-1234" };
    await injectData(
      "CreateCustomer",
      {
        input: {
          firstname: customer.firstName,
          lastname: customer.lastName,
          email: BOARD_EMAIL,
          password: customer.password,
          is_subscribed: false,
        },
      },
      { createCustomerV2: { customer: { email: BOARD_EMAIL } } },
    );
    await injectErrors(
      "GenerateCustomerToken",
      { email: BOARD_EMAIL, password: customer.password },
      SIGN_IN_REFUSAL,
    );
    const card = page.locator('[data-slot="register"]');
    await card.getByLabel("First name", { exact: true }).fill(customer.firstName);
    await card.getByLabel("Last name", { exact: true }).fill(customer.lastName);
    await card.getByLabel("Email", { exact: true }).fill(BOARD_EMAIL);
    await card.getByLabel("Password", { exact: true }).fill(customer.password);
    await card.getByRole("button", { name: "Create account" }).click();
    await page.locator('[data-slot="check-email"]').waitFor();
    await blur(page);
  },
  /**
   * "Account · profile and password" (P5-4): the details saved as they are, then the password form
   * sent with a current password Magento refuses (its new password is cleared, to be typed again).
   */
  "profile-saved-and-refused": async (page) => {
    const current = "xxxxxxxx";
    const next = "E2e-Board-5678";
    await injectErrors(
      "ChangeAccountPassword",
      { currentPassword: current, newPassword: next },
      [
        {
          message: "Invalid login or password.",
          extensions: { category: "graphql-authentication" },
        },
      ],
      1,
      ACCOUNT_STATE_TOKEN,
    );
    const password = page.locator('section[data-slot="profile-password"]:visible');
    await password.getByLabel("Current password", { exact: true }).fill(current);
    await password.getByLabel("New password", { exact: true }).fill(next);
    await password.getByRole("button", { name: "Change password" }).click();
    await password.locator('[data-slot="field-error"]').waitFor();
    // The details last: their confirmation is a toast (#546) that closes after 6 s, held here as a
    // background window holds it (focusing a field would let it run again).
    const details = page.locator('section[data-slot="profile-details"]:visible');
    await details.getByRole("button", { name: "Save details" }).click();
    await page.locator('[data-slot="toast-region"] [data-slot="toast"]').waitFor();
    await blur(page);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  },
  /**
   * "Contact · desktop": a message sent through the real form, the fixture origin answering Magento's
   * `contactUs` (P5-9), so the form is empty again and its toast stays until closed (#546).
   */
  "send-contact-message": async (page) => {
    const message = { name: "Anna Berg", email: BOARD_EMAIL, comment: "Is the linen shirt lined?" };
    await injectData(
      "ContactUs",
      { input: { ...message, telephone: null } },
      { contactUs: { status: true } },
    );
    const form = page.locator('[data-slot="contact-form"]');
    await form.getByLabel("Name", { exact: true }).fill(message.name);
    await form.getByLabel("Email", { exact: true }).fill(message.email);
    await form.getByLabel("Message", { exact: true }).fill(message.comment);
    await form.getByRole("button", { name: "Send message" }).click();
    await page.locator('[data-slot="toast-region"] [data-slot="toast"]').waitFor();
    await blur(page);
  },
  /** "Category · mobile · filter drawer open": the filter drawer open. */
  "open-filter-drawer": async (page) => {
    const drawer = DRAWERS["filter-drawer"]!;
    await drawer.trigger(page).click();
    await drawer.dialog(page).waitFor({ state: "visible" });
    await page.mouse.move(0, 0);
  },
  /** "Product · desktop · full-screen gallery": the gallery open at its first image. */
  "open-gallery": async (page) => {
    const gallery = DRAWERS["full-screen-gallery"]!;
    await gallery.trigger(page).click();
    await gallery.dialog(page).waitFor({ state: "visible" });
    await page.mouse.move(0, 0);
  },
  /**
   * "Search · command palette": the palette opened from the header's box, "linen" typed and its
   * suggestions shown (the first one active).
   */
  "open-search-palette": async (page) => {
    const palette = DRAWERS["search-palette"]!;
    await palette.trigger(page).click();
    const dialog = palette.dialog(page);
    await dialog.waitFor({ state: "visible" });
    await dialog.getByRole("combobox").fill("linen");
    await dialog.locator('[role="option"][aria-selected="true"]').first().waitFor();
    await dialog.locator('[data-slot="spinner"]').waitFor({ state: "detached" });
    await page.mouse.move(0, 0);
  },
  /** The drawer's first top category ("Women") open. */
  "expand-first-category": async (page) => {
    await DRAWERS["menu-drawer"]!.dialog(page).locator("button[aria-expanded]").first().click();
    await page.mouse.move(0, 0);
  },
  /**
   * "Header · desktop · mega menu open": the first top category's panel, opened by hovering its
   * entry; the pointer then rests on an empty part of the panel, which keeps it open.
   */
  "open-mega-menu": async (page) => {
    const menu = MENUS["mega-menu"]!;
    await menu.trigger(page).hover();
    const panel = menu.panel(page);
    await panel.waitFor({ state: "visible" });
    const box = (await panel.boundingBox())!;
    const point = { x: box.x + box.width - 8, y: box.y + box.height - 8 };
    await page.mouse.move(point.x, point.y);
    // The interaction checks rest the pointer here between hovers, so the panel stays open.
    await page.evaluate((rest) => {
      (window as unknown as { __designRest: typeof rest }).__designRest = rest;
    }, point);
  },
};
