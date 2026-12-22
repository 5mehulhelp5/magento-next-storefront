import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { PASSWORD, register, uniqueEmail } from "../support/account";
import { readCartCookieOf } from "../support/cart";
import { fixtures, graphqlPost } from "../support/magento";
import { hydrated } from "../support/hydration";
import {
  checkoutWithAProduct,
  choose,
  confirmed,
  paymentStep,
  placeButton,
  toPayment,
} from "../support/placement";

// Step 3 and order placement against Magento (P6-7, #69; spec 06 sections 5.1–5.3 and 8): the
// demo's offline methods (bank transfer and cash on delivery, `Shubo_DemoContent`), its terms ticked,
// and one order in Magento however the shopper presses, reloads or loses the answer. Each test has
// its own cart; the lost answer is Magento's slow answer for that cart alone (`slow-placement`).

test.beforeAll(async () => {
  await fixtures.reset();
});

const note = (page: Page) => page.locator('[data-slot="checkout-placement-note"]');

type Found = {
  orderByCartId: {
    status: "PLACED" | "NOT_PLACED";
    order: { number: string; token: string | null } | null;
  };
};

/** Magento's order for the cart (`orderByCartId`), with the customer's token for theirs. */
function orderOf(cartId: string, token?: string) {
  return graphqlPost<Found>(
    `query Placed($cartId: String!) {
      orderByCartId(cart_id: $cartId) { status order { number token } }
    }`,
    { cartId },
    token ? { Authorization: `Bearer ${token}` } : {},
  );
}

/** A guest's order's payment methods, by its token (`guestOrderByToken`). */
async function paymentOf(orderToken: string): Promise<string[]> {
  const data = await graphqlPost<{ guestOrderByToken: { payment_methods: { type: string }[] } }>(
    `query Paid($token: String!) {
      guestOrderByToken(input: { token: $token }) { payment_methods { type } }
    }`,
    { token: orderToken },
  );
  return data.guestOrderByToken.payment_methods.map((method) => method.type);
}

async function customerToken(email: string): Promise<string> {
  const data = await graphqlPost<{ generateCustomerToken: { token: string } }>(
    `mutation Token($email: String!, $password: String!) {
      generateCustomerToken(email: $email, password: $password) { token }
    }`,
    { email, password: PASSWORD },
  );
  return data.generateCustomerToken.token;
}

async function orderCount(token: string): Promise<number> {
  const data = await graphqlPost<{ customer: { orders: { total_count: number } } }>(
    `{ customer { orders(pageSize: 20) { total_count } } }`,
    {},
    { Authorization: `Bearer ${token}` },
  );
  return data.customer.orders.total_count;
}

async function cartIdOf(context: BrowserContext): Promise<string> {
  const cookie = await readCartCookieOf(context);
  expect(cookie, "the cart cookie").not.toBeNull();
  return cookie!.cartId;
}

test("a guest places an order with bank transfer: one order in Magento, with that method", async ({
  page,
  context,
}) => {
  await toPayment(page, uniqueEmail("place-bank"));
  const step = paymentStep(page);
  await expect(step.getByRole("radio", { name: /Bank transfer/ })).toBeVisible();
  await expect(step).toContainText(en.checkout.paymentNoteBanktransfer);
  await expect(step.locator('[data-slot="checkout-you-pay"]')).toContainText("$");
  const cartId = await cartIdOf(context);

  // Without the terms ticked, the order is not sent.
  await step.getByRole("radio", { name: /Bank transfer/ }).check({ force: true });
  if ((await step.locator('[data-slot="checkout-agreements"]').count()) > 0) {
    await placeButton(page).click();
    await expect(step).toContainText(en.checkout.agreementRequired);
    expect((await orderOf(cartId)).orderByCartId.status).toBe("NOT_PLACED");
  }
  await choose(page, "Bank transfer");
  await placeButton(page).click();
  const number = await confirmed(page);
  const found = await orderOf(cartId);
  expect(found.orderByCartId.status).toBe("PLACED");
  expect(found.orderByCartId.order?.number).toBe(number);
  expect(await paymentOf(found.orderByCartId.order!.token!)).toEqual(["banktransfer"]);
  // The cart is closed: back to the checkout, the visitor goes to the cart.
  await page.goto("/checkout");
  await expect(page).toHaveURL(/\/cart$/);
});

test("a signed-in customer double-clicks Place order with cash on delivery: one order", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = uniqueEmail("place-cod");
  await register(page, email);
  await toPayment(page, null);
  await choose(page, "Cash on delivery");
  await placeButton(page).dblclick();
  const number = await confirmed(page);
  const token = await customerToken(email);
  expect(await orderCount(token)).toBe(1);
  const cartId = await cartIdOf(context).catch(() => null);
  expect(cartId, "the cart cookie is gone once the order is placed").toBeNull();
  expect(number).toBeTruthy();
  await context.close();
});

test("a reload during placement waits for the order and shows its confirmation, placed once", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await toPayment(page, uniqueEmail("place-reload"));
  await choose(page, "Bank transfer");
  const cartId = await cartIdOf(context);
  // Magento answers this cart's order 10 s late: the reload comes while it is being placed.
  await fixtures.slowPlacement(cartId, 10);
  await placeButton(page).click();
  await expect(note(page)).toHaveAttribute("data-state", "placing");
  await page.reload();
  await expect(note(page)).toBeVisible();
  await expect(placeButton(page)).toBeDisabled();
  const number = await confirmed(page, 60_000);
  const found = await orderOf(cartId);
  expect(found.orderByCartId.order?.number).toBe(number);
});

test("a lost answer is never placed again: the page confirms the order Magento has", async ({
  page,
  context,
}) => {
  // The placement's own limit is 40 s; Magento answers after 50.
  test.setTimeout(180_000);
  await toPayment(page, uniqueEmail("place-lost"));
  await choose(page, "Cash on delivery");
  const cartId = await cartIdOf(context);
  await fixtures.slowPlacement(cartId, 50);
  await placeButton(page).click();
  await expect(note(page)).toHaveAttribute("data-state", "unknown", { timeout: 60_000 });
  await expect(note(page)).toContainText(en.checkout.confirming);
  await expect(placeButton(page)).toBeDisabled();
  const number = await confirmed(page, 90_000);
  const found = await orderOf(cartId);
  expect(found.orderByCartId.order?.number).toBe(number);
});

test("two tabs that both press Place order make one order", async ({ browser }) => {
  test.setTimeout(150_000);
  const context = await browser.newContext();
  const first = await context.newPage();
  const email = uniqueEmail("place-tabs");
  await register(first, email);
  await toPayment(first, null);
  const second = await context.newPage();
  await second.goto("/checkout");
  await expect(paymentStep(second)).toHaveAttribute("data-state", "open");
  await hydrated(placeButton(second));
  await choose(first, "Bank transfer");
  await choose(second, "Bank transfer");
  await Promise.all([placeButton(first).click(), placeButton(second).click()]);
  // Both show the one order's confirmation (the owner, #71 point 6).
  const [one, other] = await Promise.all([confirmed(first, 60_000), confirmed(second, 60_000)]);
  expect(other).toBe(one);
  expect(await orderCount(await customerToken(email))).toBe(1);
  await context.close();
});

test("a guest's second tab, pressed after the order, shows its confirmation and leaves a new cart alone", async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await toPayment(page, uniqueEmail("place-late-tab"));
  const cartId = await cartIdOf(context);
  const second = await context.newPage();
  await second.goto("/checkout");
  await expect(paymentStep(second)).toHaveAttribute("data-state", "open");
  await hydrated(placeButton(second));
  await choose(second, "Bank transfer");
  await choose(page, "Bank transfer");
  await placeButton(page).click();
  const number = await confirmed(page);
  // The shopper starts another cart before turning to the second tab.
  await checkoutWithAProduct(page);
  const next = await cartIdOf(context);
  expect(next).not.toBe(cartId);
  await placeButton(second).click();
  expect(await confirmed(second)).toBe(number);
  await expect(
    second.locator('main[data-template="confirmation"] [data-slot="confirmation-line"]'),
  ).toHaveCount(1);
  expect(await cartIdOf(context)).toBe(next);
  expect((await orderOf(next)).orderByCartId.status).toBe("NOT_PLACED");
});
