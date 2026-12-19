import type { Locator, Page } from "@playwright/test";

import { en } from "@/messages/en";

// Step 1 of the checkout in a browser test (P6-5): the guest's form, filled as the Checkout boards
// draw it (Anna Berg in Portland, Oregon), with any field left as given.

export type AddressEntry = {
  firstName: string;
  lastName: string;
  country: string;
  street: string;
  city: string;
  /** The state's name, for a country whose regions Magento lists; null to leave it. */
  state: string | null;
  postcode: string;
  telephone: string;
};

/** The address the Checkout boards draw, with the ZIP code they leave empty. */
export const BOARD_ADDRESS: AddressEntry = {
  firstName: "Anna",
  lastName: "Berg",
  country: "US",
  street: "24 Harbour Street",
  city: "Portland",
  state: "Oregon",
  postcode: "97204",
  telephone: "+1 503 555 0142",
};

export const BOARD_EMAIL = "anna.berg@example.com";

export function contactForm(page: Page): Locator {
  return page.locator('form[data-slot="checkout-contact"]:not([inert])');
}

/** Fills an address's fields in `scope` (the step's form, or its billing fields). */
export async function fillAddress(scope: Locator, address: AddressEntry): Promise<void> {
  const field = (label: string) => scope.getByLabel(label, { exact: true });
  await field(en.address.country).selectOption(address.country);
  await field(en.address.firstName).fill(address.firstName);
  await field(en.address.lastName).fill(address.lastName);
  await field(en.address.street).fill(address.street);
  await field(en.address.city).fill(address.city);
  if (address.state !== null) {
    await field(en.address.state).selectOption({ label: address.state });
  }
  await field(address.country === "US" ? en.address.zip : en.address.postcode).fill(
    address.postcode,
  );
  await field(en.address.telephone).fill(address.telephone);
}

/** A guest's step 1: the e-mail and the address. */
export async function fillGuestStep(
  page: Page,
  email: string,
  address: AddressEntry = BOARD_ADDRESS,
): Promise<void> {
  const form = contactForm(page);
  await form.getByRole("textbox", { name: en.checkout.email }).fill(email);
  await fillAddress(form.locator('[data-slot="checkout-address"]'), address);
}
