import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { failOnCspViolations } from "../support/csp";
import { injectData, injectErrors } from "../support/fixture-origin";
import { toasts } from "../support/toasts";

failOnCspViolations(test);

// Sending the contact form (P5-9, spec 05 section 7) against the fixture origin, which answers
// Magento's `contactUs` as told (a mutation is never recorded, D-057): the sent state (a toast, #546), and Magento's
// refusal shown as the form's error with what was typed kept.

const MESSAGE = {
  name: "Anna Berg",
  email: "anna.berg@example.com",
  telephone: "+1 555 0100",
  message: "Does the linen shirt come in XL?",
};

function variables(telephone: string | null = MESSAGE.telephone) {
  return {
    input: {
      name: MESSAGE.name,
      email: MESSAGE.email,
      telephone,
      comment: MESSAGE.message,
    },
  };
}

async function fill(page: Page, telephone = MESSAGE.telephone) {
  const form = page.locator('[data-slot="contact-form"]');
  await form.getByRole("textbox", { name: en.contact.name }).fill(` ${MESSAGE.name} `);
  await form.getByRole("textbox", { name: en.contact.email }).fill(MESSAGE.email);
  await form.getByRole("textbox", { name: en.contact.telephone }).fill(telephone);
  await form.getByRole("textbox", { name: en.contact.message }).fill(`${MESSAGE.message}\n`);
  return form;
}

test("a sent message empties the form and says it was received", async ({ page }) => {
  await injectData("ContactUs", variables(), { contactUs: { status: true } });
  await page.goto("/contact");
  const form = await fill(page);
  await form.getByRole("button", { name: en.contact.send }).click();
  await expect(toasts(page)).toHaveText(en.contact.sent);
  for (const label of [en.contact.name, en.contact.email, en.contact.telephone]) {
    await expect(form.getByRole("textbox", { name: label, exact: true })).toHaveValue("");
  }
  await expect(form.getByRole("textbox", { name: en.contact.message })).toHaveValue("");
});

test("an empty phone is sent as none", async ({ page }) => {
  await injectData("ContactUs", variables(null), { contactUs: { status: true } });
  await page.goto("/contact");
  const form = await fill(page, "");
  await form.getByRole("button", { name: en.contact.send }).click();
  await expect(toasts(page)).toHaveText(en.contact.sent);
});

test("Magento's refusal is the form's error, and what was typed stays", async ({ page }) => {
  await injectErrors("ContactUs", variables(), [
    { message: "The contact form is unavailable.", extensions: { category: "graphql-input" } },
  ]);
  await page.goto("/contact");
  const form = await fill(page);
  await form.getByRole("button", { name: en.contact.send }).click();
  await expect(form.getByRole("alert")).toHaveText("The contact form is unavailable.");
  await expect(toasts(page)).toHaveCount(0);
  await expect(form.getByRole("textbox", { name: en.contact.message })).toHaveValue(
    `${MESSAGE.message}\n`,
  );
});
