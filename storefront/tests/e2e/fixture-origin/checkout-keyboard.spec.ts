import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";
import { BOARD_ADDRESS, BOARD_EMAIL, contactForm } from "../support/checkout";
import { injectData, removeInjection, requestCount } from "../support/fixture-origin";
import { boardOrder } from "../support/guest-order";
import { hydrated } from "../support/hydration";
import { focusShown, tabTo } from "../support/keyboard";

// Spec 07 section 10, check 3, on from the checkout (P7-8, #82; the way there is keyboard.spec.ts):
// from step 1's first field to a placed order with the keyboard alone, and where the focus is after
// each step, a refusal and Change. Magento's answers are injections for a cart of each test's own.

const method = (carrier: string, title: string, detail: string, value: number) => ({
  carrier_code: carrier,
  method_code: carrier,
  carrier_title: title,
  method_title: detail,
  available: true,
  amount: { value, currency: "USD" },
});
const FREE = method("freeshipping", "Free shipping", "Orders over $100", 0);
const FLAT = method("flatrate", "Flat rate", "Fixed", 20);

const ADDRESS = {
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

const board = (
  JSON.parse(
    readFileSync(path.resolve("tests/fixtures/origin/CheckoutCart/8f4ccb9bf2047be2.json"), "utf8"),
  ) as { response: { data: { cart: Record<string, unknown> } } }
).response.data.cart;

/** The board cart's quote: empty, or with step 1 done and the method chosen, if any. */
const quote = (selected?: typeof FREE | null) => ({
  cart:
    selected === undefined
      ? board
      : {
          ...board,
          email: BOARD_EMAIL,
          shipping_addresses: [
            {
              ...ADDRESS,
              available_shipping_methods: [FREE, FLAT],
              selected_shipping_method: selected,
            },
          ],
          billing_address: ADDRESS,
          available_payment_methods: [
            { code: "banktransfer", title: "Bank transfer" },
            { code: "cashondelivery", title: "Cash on delivery" },
          ],
          selected_payment_method: { code: "" },
        },
});

const injected: [string, Record<string, unknown>][] = [];

async function answer(operation: string, variables: Record<string, unknown>, data: unknown) {
  await removeInjection(operation, variables);
  injected.push([operation, variables]);
  await injectData(operation, variables, data, 20);
}

test.afterEach(async () => {
  for (const [operation, variables] of injected.splice(0))
    await removeInjection(operation, variables);
});

async function openCheckout(page: Page, context: BrowserContext, data: unknown): Promise<string> {
  const cartId = `e2e-checkout-keyboard-${crypto.randomUUID()}`;
  await context.route("**/*", (route) =>
    route.request().headers()["next-router-prefetch"] ? route.abort() : route.fallback(),
  );
  await answer("CheckoutCart", { cartId }, data);
  await setCartCookie(context, cartId);
  await page.goto("/checkout");
  return cartId;
}

const step = (page: Page, name: "contact" | "delivery" | "payment") =>
  page.locator(`[data-slot="checkout-step"][data-step="${name}"]`);
const heading = (page: Page, name: "contact" | "delivery" | "payment") =>
  step(page, name).getByRole("heading", { level: 2 });
const placeOrder = (page: Page) =>
  step(page, "payment").locator('[data-slot="checkout-place-order"]');

/** Magento's answers to choosing the payment method and placing the order. */
async function answerPlacement(cartId: string, placed: unknown) {
  await answer(
    "SetCheckoutPaymentMethod",
    { cartId, method: { code: "banktransfer" } },
    { setPaymentMethodOnCart: { cart: { selected_payment_method: { code: "banktransfer" } } } },
  );
  await answer(
    "OrderByCartId",
    { cartId },
    { orderByCartId: { status: "NOT_PLACED", order: null } },
  );
  await answer("PlaceCheckoutOrder", { cartId }, { placeOrder: placed });
}

/** Ticks every agreement with Space. */
async function agree(page: Page) {
  const boxes = step(page, "payment")
    .locator('[data-slot="checkout-agreements"]')
    .getByRole("checkbox");
  for (const box of await boxes.all()) {
    await tabTo(page, box);
    await page.keyboard.press("Space");
    await expect(box).toBeChecked();
  }
}

for (const [label, viewport] of [
  ["desktop", { width: 1280, height: 900 }],
  ["phone", { width: 360, height: 800 }],
] as const) {
  test(`from the first field to a placed order by keyboard alone (${label})`, async ({
    page,
    context,
  }) => {
    test.slow();
    await page.setViewportSize(viewport);
    const cartId = await openCheckout(page, context, quote());
    const form = contactForm(page);
    const address = form.locator('[data-slot="checkout-address"]');
    const next = form.getByRole("button", { name: en.checkout.continue });
    await hydrated(next);

    // Step 1: each field reached in the order it is read, filled by typing.
    const email = form.getByRole("textbox", { name: en.checkout.email });
    await tabTo(page, email);
    expect(await focusShown(page)).toBe(true);
    await page.keyboard.type(BOARD_EMAIL);
    const fields: [string, string][] = [
      [en.address.firstName, BOARD_ADDRESS.firstName],
      [en.address.lastName, BOARD_ADDRESS.lastName],
      [en.address.country, "United States"],
      [en.address.street, BOARD_ADDRESS.street],
      [en.address.city, BOARD_ADDRESS.city],
      [en.address.state, BOARD_ADDRESS.state!],
      [en.address.telephone, BOARD_ADDRESS.telephone],
    ];
    for (const [name, value] of fields) {
      await tabTo(page, address.getByLabel(name, { exact: true }), "Tab", 8);
      await page.keyboard.type(value);
    }
    // Without the ZIP code, Continue goes to the field that is refused.
    await tabTo(page, next);
    await page.keyboard.press("Enter");
    const zip = address.getByLabel(en.address.zip, { exact: true });
    await expect(zip).toHaveAttribute("aria-invalid", "true");
    await expect(zip).toBeFocused();
    await page.keyboard.type(BOARD_ADDRESS.postcode);

    const sent = { cart: { is_virtual: false, ...quote(null).cart } };
    await answer(
      "SetGuestEmail",
      { cartId, email: BOARD_EMAIL },
      {
        setGuestEmailOnCart: { cart: { email: BOARD_EMAIL } },
      },
    );
    await answer(
      "SetCheckoutShippingAddress",
      {
        cartId,
        address: {
          address: {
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
          },
        },
      },
      { setShippingAddressesOnCart: sent },
    );
    await answer(
      "SetCheckoutBillingAddress",
      { cartId, address: { same_as_shipping: true } },
      { setBillingAddressOnCart: sent },
    );
    // Magento's first method is chosen with the address.
    await answer(
      "SetCheckoutShippingMethod",
      { cartId, carrierCode: "freeshipping", methodCode: "freeshipping" },
      { setShippingMethodsOnCart: { cart: { is_virtual: false } } },
    );
    await answer("CheckoutCart", { cartId }, quote(FREE));
    await tabTo(page, next);
    await page.keyboard.press("Enter");

    // Step 2 opens with its heading focused; the methods and Continue follow it.
    await expect(heading(page, "delivery")).toBeFocused();
    await answer(
      "SetCheckoutShippingMethod",
      { cartId, carrierCode: "flatrate", methodCode: "flatrate" },
      { setShippingMethodsOnCart: { cart: { is_virtual: false } } },
    );
    await tabTo(
      page,
      step(page, "delivery").getByRole("radio", { name: /Free shipping/ }),
      "Tab",
      4,
    );
    await answer("CheckoutCart", { cartId }, quote(FLAT));
    await page.keyboard.press("ArrowDown");
    await expect(step(page, "delivery").getByRole("radio", { name: /Flat rate/ })).toBeChecked();
    const toPayment = step(page, "delivery").getByRole("button", {
      name: en.checkout.continuePayment,
    });
    await tabTo(page, toPayment, "Tab", 4);
    await page.keyboard.press("Enter");

    // Step 3, the same; placing without the terms says so and keeps the focus on the button.
    await expect(heading(page, "payment")).toBeFocused();
    await answerPlacement(cartId, {
      errors: [],
      orderV2: { number: "000000778", token: `keyboard-${cartId}` },
    });
    await answer(
      "GuestOrderByToken",
      { token: `keyboard-${cartId}` },
      { guestOrderByToken: { ...boardOrder(), number: "000000778" } },
    );
    await tabTo(page, placeOrder(page), "Tab", 10);
    await page.keyboard.press("Enter");
    await expect(step(page, "payment")).toContainText(en.checkout.agreementRequired);
    await expect(placeOrder(page)).toBeFocused();
    const box = step(page, "payment")
      .locator('[data-slot="checkout-agreements"]')
      .getByRole("checkbox")
      .first();
    await tabTo(page, box, "Shift+Tab", 6);
    await page.keyboard.press("Space");
    await tabTo(page, placeOrder(page), "Tab", 6);
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/checkout\/confirmation\/000000778$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Anna");
  });
}

test("a refused order leaves the focus on Place order", async ({ page, context }) => {
  const cartId = await openCheckout(page, context, quote(FREE));
  await hydrated(placeOrder(page));
  await answerPlacement(cartId, {
    errors: [{ code: "UNABLE_TO_PLACE_ORDER", message: "The requested qty is not available" }],
    orderV2: null,
  });
  await agree(page);
  await tabTo(page, placeOrder(page), "Tab", 6);
  await page.keyboard.press("Enter");
  await expect(
    step(page, "payment").locator('[data-slot="checkout-placement-note"]'),
  ).toHaveAttribute("data-state", "failed");
  await expect(placeOrder(page)).toBeFocused();
});

for (const outcome of ["on its way", "unknown"] as const) {
  test(`Enter again while the order is ${outcome} places nothing more`, async ({
    page,
    context,
  }) => {
    const cartId = await openCheckout(page, context, quote(FREE));
    await hydrated(placeOrder(page));
    await answerPlacement(cartId, {
      errors: [{ code: "UNABLE_TO_PLACE_ORDER", message: "The requested qty is not available" }],
      orderV2: null,
    });
    await agree(page);
    let sends = 0;
    // The first action is Place order's; the watch's later status checks are another action.
    let placing: string | undefined;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/checkout", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      const action = route.request().headers()["next-action"];
      placing ??= action;
      if (action === placing) sends += 1;
      // The answer is lost on its way back, or waits until the test lets the send through.
      if (outcome === "unknown") return route.abort();
      await held;
      return route.fallback();
    });
    await tabTo(page, placeOrder(page), "Tab", 6);
    await page.keyboard.press("Enter");
    const note = step(page, "payment").locator('[data-slot="checkout-placement-note"]');
    await expect(note).toHaveAttribute("data-state", outcome === "unknown" ? "unknown" : "placing");
    await expect(placeOrder(page)).toBeDisabled();
    for (const key of ["Enter", "Space", "Enter"]) await page.keyboard.press(key);
    expect(sends).toBe(1);
    release();
    if (outcome === "on its way") {
      await expect(note).toHaveAttribute("data-state", "failed");
      expect(await requestCount("PlaceCheckoutOrder", { cartId })).toBe(1);
      await expect(placeOrder(page)).toBeFocused();
    }
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
}

for (const name of ["contact", "delivery"] as const) {
  test(`Change on the ${name} step moves the focus to the step it opens`, async ({
    page,
    context,
  }) => {
    await openCheckout(page, context, quote(FREE));
    const change = step(page, name).getByRole("button", { name: en.checkout.change });
    await hydrated(change);
    await tabTo(page, change);
    await page.keyboard.press("Enter");
    await expect(change).toHaveCount(0);
    await expect(heading(page, name)).toBeFocused();
  });
}
