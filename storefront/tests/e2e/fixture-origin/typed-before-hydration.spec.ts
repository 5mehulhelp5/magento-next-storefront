import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";
import { BOARD_ADDRESS, contactForm, fillAddress, fillGuestStep } from "../support/checkout";
import { failOnCspViolations } from "../support/csp";
import { holdScripts, hydrated } from "../support/hydration";
import { setSessionCookie } from "../support/session";
import { loadStaticShell } from "../support/static-shell";

failOnCspViolations(test);

// What a shopper types, chooses or ticks before the page has hydrated stays in the field and is what
// the form sends (#664, D-218): every kind of form on `useServerForm` and `useFieldForm`, its scripts
// held back while it is filled. The send is stopped in the browser and its body read, so no test
// needs Magento's answer.

const EMAIL = "anna.early@example.com";
const PASSWORD = "Early-typed-1";

/** The bodies of the Server Actions that carry `EMAIL` or `mark`; each is answered by no network. */
async function catchSends(page: Page, mark = EMAIL): Promise<string[]> {
  const sent: string[] = [];
  await page.route("**/*", (route) => {
    const body = route.request().headers()["next-action"] ? route.request().postData() : null;
    if (!body?.includes(mark)) return route.fallback();
    sent.push(body);
    return route.abort("internetdisconnected");
  });
  return sent;
}

type Entry = readonly [field: Locator, value: string];

async function fillEarly(page: Page, path: string, entries: readonly Entry[]) {
  const release = await holdScripts(page);
  await page.goto(path, { waitUntil: "commit" });
  for (const [field, value] of entries) await field.fill(value);
  return release;
}

/** Lets the scripts through, and checks that every field still holds what was typed. */
async function hydrate(release: () => void, entries: readonly Entry[]) {
  release();
  for (const [field] of entries) await hydrated(field);
  for (const [field, value] of entries) await expect(field).toHaveValue(value);
}

async function expectSent(sent: readonly string[], values: readonly string[]) {
  await expect.poll(() => sent.length).toBe(1);
  for (const value of values) expect(sent[0]).toContain(value);
}

const FORMS = [
  {
    name: "registration",
    path: "/register",
    slot: "register",
    button: en.account.createAccount,
    fields: [
      [en.account.firstName, "Anna"],
      [en.account.lastName, "Early"],
      [en.account.email, EMAIL],
      [en.account.password, PASSWORD],
    ],
  },
  {
    name: "sign-in",
    path: "/sign-in",
    slot: "sign-in",
    button: en.account.signIn,
    fields: [
      [en.account.email, EMAIL],
      [en.account.password, PASSWORD],
    ],
  },
  {
    name: "the reset link",
    path: "/forgot-password",
    slot: "forgot-password",
    button: en.account.sendLink,
    fields: [[en.account.email, EMAIL]],
  },
  {
    name: "a new password",
    path: "/customer/account/createPassword?token=e2e-early-token&email=link%40example.com",
    slot: "new-password",
    button: en.account.saveAndSignIn,
    fields: [
      [en.account.email, EMAIL],
      [en.account.newPassword, PASSWORD],
    ],
  },
  {
    name: "the guest order lookup",
    path: "/sales/guest/view",
    slot: "guest-order-lookup",
    button: en.account.lookupSubmit,
    fields: [
      [en.account.lookupNumber, "000000042"],
      [en.account.email, EMAIL],
      [en.account.lookupLastName, "Early"],
    ],
  },
  {
    name: "contact",
    path: "/contact",
    slot: "contact-form",
    button: en.contact.send,
    fields: [
      [en.contact.name, "Anna Early"],
      [en.contact.email, EMAIL],
      [en.contact.telephone, "+1 555 0100"],
      [en.contact.message, "Does the linen shirt come in XL?"],
    ],
  },
] as const;

for (const { name, path, slot, button, fields } of FORMS) {
  test(`${name}: what was typed before hydration stays and is sent`, async ({ page }) => {
    const sent = await catchSends(page);
    // Not a placeholder's form, which is inert until the hole's own arrives.
    const form = page.locator(`[data-slot="${slot}"]:not(:has(form[inert]))`);
    const entries = fields.map(
      ([label, value]) => [form.getByLabel(label, { exact: true }), value] as const,
    );
    await hydrate(await fillEarly(page, path, entries), entries);
    await form.getByRole("button", { name: button, exact: true }).click();
    await expectSent(
      sent,
      entries.map(([, value]) => value),
    );
  });
}

test("a shopper who is still typing keeps their place", async ({ page, context }) => {
  await setCartCookie(context, "e2e-board-cart-nocoupon");
  // A field whose value is written again, even with the same text in the end, loses the caret.
  const place = (field: Locator) =>
    field.evaluate((input: HTMLInputElement) => input.selectionStart);
  const cases = [
    ["/register", page.getByLabel(en.account.firstName, { exact: true })],
    ["/cart", page.locator('[data-slot="coupon-form"]').getByRole("textbox")],
  ] as const;
  for (const [path, field] of cases) {
    const entries = [[field, "EARLY15"]] as const;
    const release = await fillEarly(page, path, entries);
    await field.evaluate((input: HTMLInputElement) => input.setSelectionRange(2, 2));
    await hydrate(release, entries);
    expect(await place(field)).toBe(2);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
});

test("a press before hydration sends what was typed", async ({ page }) => {
  const sent = await catchSends(page);
  const form = page.locator('[data-slot="register"]');
  const entries = [
    [form.getByLabel(en.account.firstName, { exact: true }), "Anna"],
    [form.getByLabel(en.account.lastName, { exact: true }), "Early"],
    [form.getByLabel(en.account.email, { exact: true }), EMAIL],
    [form.getByLabel(en.account.password, { exact: true }), PASSWORD],
  ] as const;
  const release = await fillEarly(page, "/register", entries);
  await form.getByLabel(en.account.newsletter).check({ force: true });
  await form.getByRole("button", { name: en.account.createAccount }).click();
  release();
  // React sends it once hydrated; the browser itself never submits, which would put it in the URL.
  await expectSent(sent, ["Anna", "Early", EMAIL, PASSWORD, '"newsletter":true']);
  for (const [field, value] of entries) await expect(field).toHaveValue(value);
  expect(new URL(page.url()).search).toBe("");
});

for (const presses of [2, 3]) {
  for (const { name, path, slot, button, fields } of FORMS.filter(({ path }) =>
    ["/contact", "/register", "/forgot-password"].includes(path),
  )) {
    test(`${name}: ${presses} presses before hydration send once`, async ({ page }) => {
      const sent: string[] = [];
      // Answered late, as Magento does: every replayed press comes while the first send waits.
      await page.route("**/*", async (route) => {
        const body = route.request().headers()["next-action"] ? route.request().postData() : null;
        if (!body?.includes(EMAIL)) return route.fallback();
        sent.push(body);
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return route.abort("internetdisconnected");
      });
      const form = page.locator(`[data-slot="${slot}"]`);
      const send = form.getByRole("button", { name: button, exact: true });
      const release = await fillEarly(
        page,
        path,
        fields.map(([label, value]) => [form.getByLabel(label, { exact: true }), value] as const),
      );
      for (let press = 0; press < presses; press++) await send.click();
      release();
      // The failed send's notice, then the form can be sent again.
      await expect(form.getByRole("alert")).toBeVisible();
      await expect(send).toBeEnabled();
      expect(sent).toHaveLength(1);
      await send.click();
      await expect.poll(() => sent.length).toBe(2);
    });
  }
}

test("a hole's placeholder takes no text: every form in it is inert", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  await setSessionCookie(context);
  const page = await context.newPage();
  for (const path of ["/account/profile", "/account/addresses/new", "/sales/guest/view"]) {
    await loadStaticShell(page, context.request, path, { warm: true });
    await expect(page.locator("main form")).not.toHaveCount(0);
    await expect(page.locator("main form:not([inert], [inert] *)")).toHaveCount(0);
  }
  await context.close();
});

test("a press before hydration sends a one-field form too", async ({ page }) => {
  const sent = await catchSends(page);
  const form = page.locator('[data-slot="forgot-password"]');
  const email = form.getByLabel(en.account.email, { exact: true });
  const release = await fillEarly(page, "/forgot-password", [[email, EMAIL]]);
  await form.getByRole("button", { name: en.account.sendLink }).click();
  release();
  await expectSent(sent, [EMAIL]);
  await expect(email).toHaveValue(EMAIL);
});

test("the cart's coupon code typed before hydration stays and is sent", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart-nocoupon");
  const sent = await catchSends(page, "EARLY15");
  const form = page.locator('[data-slot="coupon-form"]');
  const entries = [[form.getByRole("textbox"), "EARLY15"]] as const;
  await hydrate(await fillEarly(page, "/cart", entries), entries);
  await form.getByRole("button", { name: en.cart.apply }).click();
  await expectSent(sent, ["EARLY15"]);
});

test.describe("the checkout's contact and address", () => {
  test.beforeEach(({ context }) => setCartCookie(context, "e2e-board-cart"));

  const address = (page: Page) => contactForm(page).locator('[data-slot="checkout-address"]');
  const field = (scope: Locator, label: string) => scope.getByLabel(label, { exact: true });

  test("the fields, the state and the billing checkbox stay, and are sent", async ({ page }) => {
    const sent = await catchSends(page);
    const release = await holdScripts(page);
    await page.goto("/checkout", { waitUntil: "commit" });
    await fillGuestStep(page, EMAIL);
    const same = contactForm(page).getByLabel(en.checkout.billingSame);
    await same.uncheck({ force: true });
    release();
    // The unticked box shows the billing address, which the server's page does not have.
    const billing = contactForm(page).locator('[data-slot="checkout-billing"]');
    await expect(field(billing, en.address.firstName)).toBeVisible();
    await expect(same).not.toBeChecked();
    await expect(field(address(page), en.checkout.email)).toHaveValue(EMAIL);
    await expect(field(address(page), en.address.street)).toHaveValue(BOARD_ADDRESS.street);
    await expect(field(address(page), en.address.state)).toHaveValue("49");
    await fillAddress(billing, { ...BOARD_ADDRESS, firstName: "Billing" });
    await page.getByRole("button", { name: en.checkout.continue }).click();
    await expectSent(sent, [
      '"firstName":"Anna"',
      '"lastName":"Berg"',
      '"street":"24 Harbour Street"',
      '"city":"Portland"',
      '"postcode":"97204"',
      '"regionId":49',
      '"telephone":"+1 503 555 0142"',
      '"firstName":"Billing"',
    ]);
  });

  test("another country chosen before hydration shows its own fields, without the old state", async ({
    page,
  }) => {
    const sent = await catchSends(page);
    const release = await holdScripts(page);
    await page.goto("/checkout", { waitUntil: "commit" });
    // The server's page has the store's country's fields: a state chosen, then another country.
    await fillGuestStep(page, EMAIL);
    await field(address(page), en.address.country).selectOption("GB");
    release();
    await expect(field(address(page), en.address.postcodeOptional)).toHaveValue("97204");
    await expect(field(address(page), en.address.country)).toHaveValue("GB");
    await expect(field(address(page), en.address.state)).toHaveCount(0);
    // Back to the first country: no state is chosen, as after any change of country.
    await field(address(page), en.address.country).selectOption("US");
    await expect(field(address(page), en.address.state)).toHaveValue("");
    await field(address(page), en.address.country).selectOption("GB");
    await page.getByRole("button", { name: en.checkout.continue }).click();
    await expectSent(sent, ['"countryCode":"GB"', '"regionId":null', '"city":"Portland"']);
  });
});
