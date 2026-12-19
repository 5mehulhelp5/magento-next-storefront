import { randomBytes } from "node:crypto";

import { expect, test } from "@playwright/test";

import { en } from "@/messages/en";

import { waitForMail } from "../support/mailpit";
import { toasts } from "../support/toasts";

// The contact form against local Magento (P5-9, spec 05 section 7; D-138): the visitor's message goes
// through the Server Action to Magento's `contactUs`, and Magento's e-mail with it reaches the shop's
// contact address (`contact/email/recipient_email`, local Magento's default `hello@example.com`) in
// Mailpit, the visitor's address as its Reply-To.

test("a sent message arrives in the shop's mailbox, from the visitor", async ({ page }) => {
  const token = randomBytes(6).toString("hex");
  const visitor = `e2e-contact-${token}@example.com`;
  const message = `Does the linen shirt come in XL? Reference ${token}.`;

  await page.goto("/contact");
  const form = page.locator('[data-slot="contact-form"]');
  await form.getByRole("textbox", { name: en.contact.name }).fill("E2E Visitor");
  await form.getByRole("textbox", { name: en.contact.email }).fill(visitor);
  await form.getByRole("textbox", { name: en.contact.telephone }).fill("+1 555 0100");
  await form.getByRole("textbox", { name: en.contact.message }).fill(message);
  await form.getByRole("button", { name: en.contact.send }).click();
  await expect(toasts(page)).toHaveText(en.contact.sent);

  const mail = await waitForMail(`"Reference ${token}"`);
  expect(mail.To.map((to) => to.Address)).toEqual(["hello@example.com"]);
  expect(mail.ReplyTo.map((to) => to.Address)).toEqual([visitor]);
  for (const text of ["E2E Visitor", visitor, "+1 555 0100", message]) {
    expect(mail.Text).toContain(text);
  }
});
