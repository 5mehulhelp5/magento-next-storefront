"use server";

import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { addressFieldsSchema } from "@/lib/address/input";
import { addressProblems } from "@/lib/address/rules";
import { isCartGone, isCartRefusal } from "@/lib/cart/errors";
import { emailSchema } from "@/lib/customer/input";
import { fetchAccountCustomer } from "@/lib/customer/operations";
import { MagentoUnauthenticated } from "@/lib/magento/magento";
import { browserContext, requestStore } from "@/lib/session/context";
import { readCartCookie, readSession } from "@/lib/session/cookies";
import { getAddressForm } from "@/lib/store/server";

import { fetchSetBillingAddress, fetchSetGuestEmail, fetchSetShippingAddress } from "./operations";
import type { QuoteAddress } from "./operations";
import type { AddressResult } from "./types";

// The checkout's Server Actions (spec 06, section 2). Each parses its input with a strict schema,
// reads the session and the cart cookie itself and acts only on the cookie's cart: no action takes
// a cart ID. State lives on the quote; nothing here is cached or tagged (spec 00 rule 3).

/** Magento's address `uid` (base64 of its ID): one of the signed-in customer's saved addresses. */
const ADDRESS_UID = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9+/=]+$/);

const QuoteAddressInput = z.union([
  z.strictObject({ kind: z.literal("new"), address: addressFieldsSchema, save: z.boolean() }),
  z.strictObject({ kind: z.literal("saved"), uid: ADDRESS_UID }),
]);

const AddressStepInput = z.strictObject({
  /** A guest's e-mail address; null for a signed-in customer, whose quote carries the account's. */
  email: emailSchema.nullable(),
  /** Null for a cart with only virtual or downloadable items, which has no shipping address. */
  shipping: QuoteAddressInput.nullable(),
  billing: z.union([z.literal("shipping"), QuoteAddressInput]),
});

type AddressStep = z.infer<typeof AddressStepInput>;

/**
 * The refused fields of step 1: the addresses against the country's rules and Magento's directory
 * data (spec 06 section 3), and what only a signed-in customer may send. Empty when none.
 */
async function refusedFields(input: AddressStep, signedIn: boolean): Promise<string[]> {
  const fields: string[] = [];
  if (!signedIn && input.email === null) fields.push("email");
  const config = await getAddressForm(await requestStore());
  const check = (prefix: string, address: AddressStep["shipping"]) => {
    if (address === null) return;
    if (address.kind === "saved" || address.save) {
      if (!signedIn) fields.push(prefix);
      if (address.kind === "saved") return;
    }
    for (const field of Object.keys(addressProblems(address.address, config))) {
      fields.push(`${prefix}.${field}`);
    }
  };
  check("shipping", input.shipping);
  if (input.billing === "shipping") {
    if (input.shipping === null) fields.push("billing");
  } else {
    check("billing", input.billing);
  }
  return fields;
}

/**
 * Step 1, "Continue" (spec 06 sections 2 and 3): a guest's e-mail address (`setGuestEmailOnCart`),
 * the shipping address (`setShippingAddressesOnCart`, which runs the carriers) and the billing
 * address (`setBillingAddressOnCart`, the shipping address by default), each a new address or one
 * of a signed-in customer's saved addresses. An address the country's rules refuse is refused here,
 * whatever the browser checked.
 */
export async function setCheckoutAddress(input: unknown): Promise<AddressResult> {
  const parsed = AddressStepInput.safeParse(input);
  if (!parsed.success) {
    // A new address's field is named as the rules name it (`shipping.firstName`), a union's own
    // refusal by its address (`shipping`).
    const fields = parsed.error.issues.map((issue) =>
      issue.path.filter((segment) => segment !== "address").join("."),
    );
    return { ok: false, reason: "invalid", fields: [...new Set(fields)] };
  }
  const step = parsed.data;
  const [store, session, cookie, browser] = await Promise.all([
    requestStore(),
    readSession(),
    readCartCookie(),
    browserContext(),
  ]);
  if (!cookie || cookie.store !== store.code) return { ok: false, reason: "gone" };
  if ((cookie.owner === "customer") !== (session !== null)) return { ok: false, reason: "gone" };
  try {
    const fields = await refusedFields(step, session !== null);
    if (fields.length > 0) return { ok: false, reason: "invalid", fields };
    const access = { store, browser, ...(session && { token: session.token }) };
    const saved = [step.shipping, step.billing].flatMap((address) =>
      address !== null && address !== "shipping" && address.kind === "saved"
        ? [{ uid: address.uid, prefix: address === step.shipping ? "shipping" : "billing" }]
        : [],
    );
    if (session && saved.length > 0) {
      // A saved address is one of this customer's own, read with the session, not Magento's word.
      const customer = await fetchAccountCustomer({ store, browser }, session.token);
      const own = new Set(customer.addresses.map((address) => address.uid));
      const foreign = saved.filter((address) => !own.has(address.uid));
      if (foreign.length > 0) {
        return { ok: false, reason: "invalid", fields: foreign.map((address) => address.prefix) };
      }
    }
    if (!session && step.email !== null) {
      let email;
      try {
        email = await fetchSetGuestEmail(access, cookie.cartId, step.email);
      } catch (error) {
        unstable_rethrow(error);
        if (isCartGone(error) || !isCartRefusal(error)) throw error;
        return {
          ok: false,
          reason: "refused",
          message: error.errors[0]?.message ?? "",
          field: "email",
        };
      }
      if (!email) return { ok: false, reason: "unavailable" };
    }
    const toQuote = (address: NonNullable<AddressStep["shipping"]>): QuoteAddress =>
      address.kind === "saved" ? address : { ...address, save: address.save && session !== null };
    if (step.shipping !== null) {
      await fetchSetShippingAddress(access, cookie.cartId, toQuote(step.shipping));
    }
    await fetchSetBillingAddress(
      access,
      cookie.cartId,
      step.billing === "shipping" ? "shipping" : toQuote(step.billing),
    );
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    if (isCartGone(error) || error instanceof MagentoUnauthenticated) {
      return { ok: false, reason: "gone" };
    }
    if (isCartRefusal(error)) {
      return { ok: false, reason: "refused", message: error.errors[0]?.message ?? "" };
    }
    console.error("checkout: the address could not be set", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}
