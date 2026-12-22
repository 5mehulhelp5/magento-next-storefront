import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";
import { BOARD_ADDRESS, contactForm, fillGuestStep } from "../support/checkout";
import { failOnCspViolations } from "../support/csp";
import { hydrated } from "../support/hydration";

failOnCspViolations(test);

// After a send that fails, every field still shows what the form holds and sends again (#667):
// React resets a form after its action, which would put a checkbox and a select back to their
// starting choice on the screen only. A radio is in order-cancel.spec.ts.

const EMAIL = "anna.kept@example.com";

/** The bodies of the Server Actions that carry `EMAIL`; each gets no answer. */
async function failSends(page: Page): Promise<string[]> {
  const sent: string[] = [];
  await page.route("**/*", (route) => {
    const body = route.request().headers()["next-action"] ? route.request().postData() : null;
    if (!body?.includes(EMAIL)) return route.fallback();
    sent.push(body);
    return route.abort("internetdisconnected");
  });
  return sent;
}

test("registration's newsletter box shows what is sent", async ({ page }) => {
  const sent = await failSends(page);
  await page.goto("/register");
  const form = page.locator('[data-slot="register"]');
  const box = form.getByLabel(en.account.newsletter);
  await hydrated(box);
  await form.getByLabel(en.account.firstName, { exact: true }).fill("Anna");
  await form.getByLabel(en.account.lastName, { exact: true }).fill("Berg");
  await form.getByLabel(en.account.email, { exact: true }).fill(EMAIL);
  await form.getByLabel(en.account.password, { exact: true }).fill("Kept-typed-1");
  await box.check({ force: true });
  const press = form.getByRole("button", { name: en.account.createAccount });
  await press.click();
  await expect(form.getByRole("alert")).toHaveText(en.account.unavailable);
  await expect(press).toBeEnabled();
  await expect(box).toBeChecked();
  await box.uncheck({ force: true });
  await press.click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[0]).toContain('"newsletter":true');
  expect(sent[1]).toContain('"newsletter":false');
  await expect(press).toBeEnabled();
  await expect(box).not.toBeChecked();
});

test("the checkout's country, state and billing box show what is sent", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  const sent = await failSends(page);
  await page.goto("/checkout");
  const form = contactForm(page);
  const field = (label: string) =>
    form.locator('[data-slot="checkout-address"]').getByLabel(label, { exact: true });
  const same = form.getByLabel(en.checkout.billingSame);
  const press = page.getByRole("button", { name: en.checkout.continue });
  const failed = async (count: number) => {
    await press.click();
    await expect.poll(() => sent.length).toBe(count);
    await expect(form.locator('[data-slot="checkout-contact-error"]')).toBeVisible();
    await expect(press).toBeEnabled();
  };
  await hydrated(same);
  await fillGuestStep(page, EMAIL, BOARD_ADDRESS);
  await failed(1);
  expect(sent[0]).toContain('"regionId":49');
  await expect(field(en.address.state)).toHaveValue("49");

  await field(en.address.country).selectOption("GB");
  await failed(2);
  expect(sent[1]).toContain('"countryCode":"GB"');
  await expect(field(en.address.country)).toHaveValue("GB");

  // Unticked, the billing address is asked for; its empty fields are refused in the browser.
  await same.uncheck({ force: true });
  await press.click();
  await expect(
    form.locator('[data-slot="checkout-billing"] [aria-invalid="true"]'),
  ).not.toHaveCount(0);
  await expect(same).not.toBeChecked();
});
