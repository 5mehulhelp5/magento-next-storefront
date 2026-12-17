"use server";

import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { isCartGone, isCartRefusal } from "@/lib/cart/errors";
import { emailSchema } from "@/lib/customer/input";
import { browserContext, requestStore } from "@/lib/session/context";
import { readCartCookie, readSession } from "@/lib/session/cookies";

import { fetchSetGuestEmail } from "./operations";
import type { ContactResult } from "./types";

// The checkout's Server Actions (spec 06, section 2). Each parses its input with a strict schema,
// reads the session and the cart cookie itself and acts only on the cookie's cart: no action takes
// a cart ID. State lives on the quote; nothing here is cached or tagged (spec 00 rule 3).

const ContactInput = z.strictObject({ email: emailSchema });

/**
 * The contact step: sets a guest quote's e-mail address (`setGuestEmailOnCart`). A signed-in
 * customer's quote carries the account's address, so the step is refused for one.
 */
export async function setCheckoutEmail(input: unknown): Promise<ContactResult> {
  const parsed = ContactInput.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const [store, session, cookie, browser] = await Promise.all([
    requestStore(),
    readSession(),
    readCartCookie(),
    browserContext(),
  ]);
  if (session) return { ok: false, reason: "customer" };
  if (!cookie || cookie.store !== store.code || cookie.owner !== "guest") {
    return { ok: false, reason: "gone" };
  }
  try {
    const email = await fetchSetGuestEmail({ store, browser }, cookie.cartId, parsed.data.email);
    return email ? { ok: true, email } : { ok: false, reason: "unavailable" };
  } catch (error) {
    unstable_rethrow(error);
    if (isCartGone(error)) return { ok: false, reason: "gone" };
    if (isCartRefusal(error)) {
      return { ok: false, reason: "refused", message: error.errors[0]?.message ?? "" };
    }
    console.error("checkout: the e-mail address could not be set", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}
