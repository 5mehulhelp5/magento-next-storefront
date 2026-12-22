"use server";

import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";

import { addressProblems } from "@/lib/address/rules";
import { takeCartAtSignIn } from "@/lib/cart/sign-in";
import { MagentoGraphQLError, MagentoUnauthenticated } from "@/lib/magento/magento";
import { sendCancellationOnce } from "@/lib/order/cancellation";
import { isHuman } from "@/lib/platform/bot-check";
import { salesPaused } from "@/lib/platform/maintenance";
import { browserContext, requestStore } from "@/lib/session/context";
import { getAddressForm } from "@/lib/store/server";
import {
  clearCartCookie,
  clearSession,
  readCartCookie,
  readSession,
  writeCartCookie,
  writeSession,
} from "@/lib/session/cookies";
import type { CustomerSession } from "@/lib/session/cookies";

import {
  addressSchema,
  cancelOrderSchema,
  changePasswordSchema,
  createAddressSchema,
  deleteAddressSchema,
  newPasswordSchema,
  newsletterSchema,
  orderNumberSchema,
  profileSchema,
  registerSchema,
  safeNext,
  sendLinkSchema,
  signInSchema,
  updateAddressSchema,
} from "./input";
import {
  fetchCancelOrder,
  fetchChangePassword,
  fetchCreateAddress,
  fetchCreateCustomer,
  fetchCustomerProfile,
  fetchDeleteAddress,
  fetchOrderCancellation,
  fetchReorder,
  fetchUpdateAddress,
  fetchUpdateCustomer,
  fetchUpdateEmail,
  fetchCustomerToken,
  fetchRequestPasswordReset,
  fetchResendConfirmation,
  fetchResetPassword,
  fetchRevokeCustomerToken,
} from "./operations";
import type { AddressInput, CustomerAccess } from "./operations";
import { sessionFromToken } from "./token";
import type {
  AccountSaveResult,
  CancelOrderResult,
  ProfileSaveResult,
  AccountSummary,
  Failure,
  NewPasswordResult,
  RegisterResult,
  SendLinkResult,
  SignInResult,
  SignOutResult,
  ReorderResult,
} from "./types";

// The customer's Server Actions (spec 05, section 3). Each parses its input with a strict schema,
// runs the bot check where spec 05 asks for it, and reads or writes the session cookie itself.
// Sign-in, registration, the new password and sign-out answer `{ ok, next }` for a hard navigation
// (`location.assign`), never `redirect()` (spec 00 rule 18). Nothing here is cached (rule 1).

const SIGNED_OUT = "/signed-out";
/** The cart, saying some of the order's items could not be added (`reorderPartial`). */
const REORDER_PARTIAL = "/cart?reorder=partial";
const ACCOUNT = "/account";
/** Sign-in, saying the account was created (it could not sign in at once). */
const SIGN_IN_CREATED = "/sign-in?created=1";
/** Sign-in, saying the new password is set (it could not sign in with it at once). */
const SIGN_IN_PASSWORD_SET = "/sign-in?password=1";

/**
 * The schema refused the input: the fields it refused, for the form to highlight, each by its own
 * name (an address's `street`, not `address`).
 */
function invalid(error: z.ZodError): Failure {
  const names = error.issues.map((issue) =>
    String(issue.path.findLast((segment) => typeof segment === "string") ?? ""),
  );
  return { ok: false, reason: "invalid", fields: [...new Set(names)].filter(Boolean) };
}

async function access(): Promise<CustomerAccess> {
  const [store, browser] = await Promise.all([requestStore(), browserContext()]);
  return { store, browser };
}

/** Long enough to leave a revocation's second, with room for the two clocks to differ. */
const REVOCATION_SECOND_MS = 1500;

/**
 * Signs in with the address and password: a token from Magento, the cart (a guest cart merged into
 * the customer's, `sf_cart` pointed at it; spec 05 section 4.3, D-128), then `sf_session` for exactly
 * the token's life. Magento counts a token as revoked when it was issued in the same second as a
 * revocation (its `RevokedValidator` compares whole seconds), so a sign-in right after a sign-out, a
 * password reset or an ended session can get a token Magento refuses at once. The cart's first read
 * finds that out; past that second, another token is issued, once. False when Magento's token is not
 * usable; throws what `generateCustomerToken` throws (a refused address or password). Answers the new
 * session.
 */
async function signInWith(
  magento: CustomerAccess,
  email: string,
  password: string,
): Promise<CustomerSession | null> {
  for (let attempt = 1; ; attempt += 1) {
    const session = sessionFromToken(await fetchCustomerToken(magento, email, password));
    if (!session) {
      console.error("customer: Magento's token carries no usable expiry or customer ID");
      return null;
    }
    if (await takeCartAtSignIn(session, magento.store, magento.browser)) {
      await writeSession(session);
      return session;
    }
    if (attempt === 2) {
      console.error("customer: Magento refused the token it had just issued, twice");
      return null;
    }
    await new Promise((resolve) => setTimeout(resolve, REVOCATION_SECOND_MS));
  }
}

/** The messages Magento gave with a refusal, joined; empty when it gave none. */
function magentoMessage(error: MagentoGraphQLError): string {
  return error.errors.flatMap((entry) => (entry.message ? [entry.message] : [])).join(" ");
}

/**
 * Magento refused the address and password (or the token): local Magento 2.4.9 answers HTTP 401;
 * the same category in a 200 answer counts too.
 */
function isAuthenticationRefusal(error: unknown): boolean {
  return (
    error instanceof MagentoUnauthenticated ||
    (error instanceof MagentoGraphQLError &&
      error.categories.length > 0 &&
      error.categories.every((category) => category === "graphql-authentication"))
  );
}

function isInputRefusal(error: unknown): error is MagentoGraphQLError {
  return (
    error instanceof MagentoGraphQLError &&
    error.categories.length > 0 &&
    error.categories.every((category) => category === "graphql-input")
  );
}

export async function signIn(input: unknown): Promise<SignInResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { email, password, next } = parsed.data;
  if (!(await isHuman("signIn"))) return { ok: false, reason: "bot" };
  try {
    if (!(await signInWith(await access(), email, password))) {
      return { ok: false, reason: "unavailable" };
    }
    return { ok: true, next: safeNext(next) };
  } catch (error) {
    unstable_rethrow(error);
    // Magento answers 401 for a wrong address or password, a locked or an unconfirmed account.
    if (isAuthenticationRefusal(error)) return { ok: false, reason: "credentials" };
    console.error("customer: sign-in failed", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * Creates the account and signs in. When Magento wants the address confirmed first, it refuses
 * the sign-in, and the answer is "check your e-mail" (spec 05, section 3).
 */
export async function register(input: unknown): Promise<RegisterResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { next, ...customer } = parsed.data;
  if (!(await isHuman("register"))) return { ok: false, reason: "bot" };
  let magento: CustomerAccess;
  try {
    magento = await access();
    await fetchCreateCustomer(magento, customer);
  } catch (error) {
    unstable_rethrow(error);
    if (isInputRefusal(error)) {
      const message = magentoMessage(error);
      if (message) return { ok: false, reason: "refused", message };
    }
    console.error("customer: registration failed", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
  // The account exists from here on: a failure to sign in must not read as a failed registration,
  // whose retry Magento would refuse because the address is taken.
  try {
    if (await signInWith(magento, customer.email, customer.password)) {
      return { ok: true, next: safeNext(next), checkEmail: false };
    }
  } catch (error) {
    unstable_rethrow(error);
    if (isAuthenticationRefusal(error)) return { ok: true, next: null, checkEmail: true };
    console.error("customer: the sign-in after registration failed", { error: String(error) });
  }
  return { ok: true, next: SIGN_IN_CREATED, checkEmail: false };
}

/**
 * Asks Magento to send the reset link. The answer is the same whether or not an account has the
 * address: Magento's refusal of an unknown one is not passed on.
 */
export async function requestPasswordReset(input: unknown): Promise<SendLinkResult> {
  const parsed = sendLinkSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { email } = parsed.data;
  if (!(await isHuman("requestPasswordReset"))) return { ok: false, reason: "bot" };
  try {
    await fetchRequestPasswordReset(await access(), email);
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    if (isInputRefusal(error)) return { ok: true };
    console.error("customer: the reset link could not be requested", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}

/** Sends the confirmation link again; the same answer whether or not it was sent. */
export async function resendConfirmation(input: unknown): Promise<SendLinkResult> {
  const parsed = sendLinkSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { email } = parsed.data;
  if (!(await isHuman("resendConfirmation"))) return { ok: false, reason: "bot" };
  try {
    await fetchResendConfirmation(await access(), email);
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    if (isInputRefusal(error)) return { ok: true };
    console.error("customer: the confirmation link could not be sent", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}

// Magento's messages for a reset token it will not take (2.4.9's `AccountManagement`): "The
// password token is mismatched", "… is expired", "Reset password token mismatch".
const TOKEN_REFUSAL = /token/i;

/**
 * Sets the new password from the e-mail link, then signs in with it ("Save and sign in"). The reset
 * revokes the customer's tokens, so the sign-in right after it is the case `signInWith` retries.
 */
export async function setNewPassword(input: unknown): Promise<NewPasswordResult> {
  const parsed = newPasswordSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { email, token, password } = parsed.data;
  if (!(await isHuman("setNewPassword"))) return { ok: false, reason: "bot" };
  try {
    const magento = await access();
    try {
      await fetchResetPassword(magento, email, token, password);
    } catch (error) {
      unstable_rethrow(error);
      if (!isInputRefusal(error)) throw error;
      const message = magentoMessage(error);
      // Magento answers an unknown address like a bad token, so either reads "expired".
      if (!message || TOKEN_REFUSAL.test(message) || /cannot set/i.test(message)) {
        return { ok: false, reason: "expired" };
      }
      return { ok: false, reason: "refused", message };
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error("customer: the new password could not be set", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
  // Magento has taken the password: a sign-in it refuses (an unconfirmed or locked account) or
  // cannot answer goes to sign-in, which says the password is set.
  try {
    if (await signInWith(await access(), email, password)) return { ok: true, next: ACCOUNT };
  } catch (error) {
    unstable_rethrow(error);
    if (!isAuthenticationRefusal(error)) {
      console.error("customer: the sign-in after the new password failed", {
        error: String(error),
      });
    }
  }
  return { ok: true, next: SIGN_IN_PASSWORD_SET };
}

/**
 * Signs out on every device (`revokeCustomerToken`), then deletes the session and cart cookies;
 * the customer's cart stays in Magento. The cookies go even when Magento cannot be reached.
 */
export async function signOut(): Promise<SignOutResult> {
  try {
    const session = await readSession();
    if (session) await fetchRevokeCustomerToken(await access(), session.token);
  } catch (error) {
    unstable_rethrow(error);
    if (!(error instanceof MagentoUnauthenticated)) {
      console.error("customer: the token could not be revoked", { error: String(error) });
    }
  }
  await Promise.all([clearSession(), clearCartCookie()]);
  return { ok: true, next: SIGNED_OUT };
}

/**
 * Clears a session cookie that no longer works (spec 05, section 3, Expiry): a page found it
 * unreadable or Magento refused its token, and a Server Component cannot clear a cookie. It checks
 * again itself, so a request cannot sign out a session that still works.
 */
export async function repairSession(): Promise<void> {
  try {
    const session = await readSession();
    if (session) {
      try {
        await fetchCustomerProfile(await access(), session.token);
        return;
      } catch (error) {
        unstable_rethrow(error);
        if (!(error instanceof MagentoUnauthenticated)) throw error;
      }
    }
    await Promise.all([clearSession(), clearCartCookie()]);
  } catch (error) {
    unstable_rethrow(error);
    console.error("customer: the session repair failed", { error: String(error) });
  }
}

/**
 * The menu drawer's foot: the customer's name when signed in (read by the browser when the menu
 * is opened, so every shop page stays static, D-112). Without a session cookie Magento is not
 * called; a token Magento refuses reads as signed out.
 */
export async function loadAccountSummary(): Promise<AccountSummary> {
  try {
    const session = await readSession();
    if (!session) return { signedIn: false };
    const profile = await fetchCustomerProfile(await access(), session.token);
    const name = `${profile.firstName} ${profile.lastName}`.trim();
    return { signedIn: true, name };
  } catch (error) {
    unstable_rethrow(error);
    if (!(error instanceof MagentoUnauthenticated)) {
      console.error("customer: the account summary failed", { error: String(error) });
    }
    return { signedIn: false };
  }
}

// ---- The account pages (spec 05 section 5, P5-4) ------------------------------------------------

const EXPIRED = { ok: false, reason: "expired" } as const;
const UNAVAILABLE = { ok: false, reason: "unavailable" } as const;

/** The session ended under an account action: both cookies go, and the browser goes to sign-in. */
async function expire(): Promise<typeof EXPIRED> {
  await Promise.all([clearSession(), clearCartCookie()]);
  return EXPIRED;
}

/**
 * Runs an account change with the session's token. No session, or a token Magento refuses, ends
 * the session (`expired`); Magento's refusal of the input comes back with its message; anything
 * else is `unavailable`.
 */
async function withAccount<T>(
  what: string,
  run: (magento: CustomerAccess, session: CustomerSession) => Promise<T>,
): Promise<
  T | typeof EXPIRED | typeof UNAVAILABLE | { ok: false; reason: "refused"; message: string }
> {
  const session = await readSession();
  if (!session) return expire();
  try {
    return await run(await access(), session);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MagentoUnauthenticated) return expire();
    if (isInputRefusal(error)) {
      const message = magentoMessage(error);
      if (message) return { ok: false, reason: "refused", message };
    }
    console.error(`customer: ${what} failed`, { error: String(error) });
    return UNAVAILABLE;
  }
}

/**
 * A mutation Magento answers with 401 both for a wrong password and for a token it refuses
 * (`changeCustomerPassword`, `updateCustomerEmail`; local Magento 2.4.9): the session read again
 * tells them apart. Throws `MagentoUnauthenticated` when the session no longer works.
 */
async function checkingPassword(
  magento: CustomerAccess,
  session: CustomerSession,
  mutation: () => Promise<void>,
): Promise<boolean> {
  try {
    await mutation();
    return true;
  } catch (error) {
    unstable_rethrow(error);
    if (!isAuthenticationRefusal(error)) throw error;
    await fetchCustomerProfile(magento, session.token);
    return false;
  }
}

function toAddressInput(address: z.infer<typeof addressSchema>): AddressInput {
  const { street, streetMore, ...rest } = address;
  return { ...rest, street: [street, ...streetMore.filter((line) => line.length > 0)] };
}

/**
 * The country's rules (spec 06 section 3), checked against Magento's cached directory data after
 * the strict parse: an address Magento's configuration refuses is refused here, whatever the
 * browser checked. Answers the refused fields, or null.
 */
async function addressRefusal(address: z.infer<typeof addressSchema>): Promise<Failure | null> {
  const problems = addressProblems(address, await getAddressForm(await requestStore()));
  const fields = Object.keys(problems);
  return fields.length > 0 ? { ok: false, reason: "invalid", fields } : null;
}

export async function createAddress(input: unknown): Promise<AccountSaveResult> {
  const parsed = createAddressSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const address = toAddressInput(parsed.data.address);
  return withAccount("the address could not be saved", async (magento, session) => {
    const refusal = await addressRefusal(parsed.data.address);
    if (refusal) return refusal;
    await fetchCreateAddress(magento, session.token, address);
    return { ok: true } as const;
  });
}

export async function updateAddress(input: unknown): Promise<AccountSaveResult> {
  const parsed = updateAddressSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { uid } = parsed.data;
  const address = toAddressInput(parsed.data.address);
  return withAccount("the address could not be saved", async (magento, session) => {
    const refusal = await addressRefusal(parsed.data.address);
    if (refusal) return refusal;
    await fetchUpdateAddress(magento, session.token, uid, address);
    return { ok: true } as const;
  });
}

/** Magento refuses to delete a default address, with its message. */
export async function deleteAddress(input: unknown): Promise<AccountSaveResult> {
  const parsed = deleteAddressSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { uid } = parsed.data;
  return withAccount("the address could not be deleted", async (magento, session) => {
    await fetchDeleteAddress(magento, session.token, uid);
    return { ok: true } as const;
  });
}

/**
 * Saves the names, then the e-mail address when it changed, which Magento takes only with the
 * account's password (`credentials` when it is not). The names go first: when the address change
 * then fails, the answer says the names were saved (`partial`). Magento revokes the customer's
 * tokens with a new address; when signing in with it fails, the cookies go and the customer signs
 * in again with the new address (`signInAgain`).
 */
export async function saveProfile(input: unknown): Promise<ProfileSaveResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { firstName, lastName, email, password } = parsed.data;
  return withAccount("the profile could not be saved", async (magento, session) => {
    const current = await fetchCustomerProfile(magento, session.token);
    const newEmail = current.email.toLowerCase() !== email.toLowerCase();
    const newNames = current.firstName !== firstName || current.lastName !== lastName;
    if (newEmail && !password)
      return { ok: false, reason: "invalid", fields: ["password"] } as const;
    if (newNames) {
      await fetchUpdateCustomer(magento, session.token, {
        firstname: firstName,
        lastname: lastName,
      });
    }
    if (!newEmail) return { ok: true } as const;
    let changed: boolean;
    try {
      changed = await checkingPassword(magento, session, () =>
        fetchUpdateEmail(magento, session.token, email, password),
      );
    } catch (error) {
      unstable_rethrow(error);
      if (!newNames || error instanceof MagentoUnauthenticated) throw error;
      if (!isInputRefusal(error)) {
        console.error("customer: the e-mail address could not be changed", {
          error: String(error),
        });
      }
      const message = isInputRefusal(error) ? magentoMessage(error) || null : null;
      return { ok: false, reason: "partial", message } as const;
    }
    if (!changed) return { ok: false, reason: "credentials" } as const;
    if (!(await stillSignedIn(magento, session, email, password))) {
      await Promise.all([clearSession(), clearCartCookie()]);
      return { ok: false, reason: "signInAgain" } as const;
    }
    return { ok: true } as const;
  });
}

/**
 * After a change Magento may revoke the customer's tokens (a new address or password; local
 * Magento 2.4.9 does for both): the session, if Magento still takes its token, or a new session
 * signed in with the address and password; null when that sign-in fails.
 */
async function stillSignedIn(
  magento: CustomerAccess,
  session: CustomerSession,
  email: string,
  password: string,
): Promise<CustomerSession | null> {
  try {
    await fetchCustomerProfile(magento, session.token);
    return session;
  } catch (error) {
    unstable_rethrow(error);
    if (!(error instanceof MagentoUnauthenticated)) throw error;
  }
  return signInWith(magento, email, password);
}

/**
 * Changes the password (`credentials` when the current one is wrong). Magento revokes the
 * customer's tokens with it, so this device signs in again with the new password.
 */
export async function changePassword(input: unknown): Promise<AccountSaveResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { currentPassword, newPassword } = parsed.data;
  return withAccount("the password could not be changed", async (magento, session) => {
    const { email } = await fetchCustomerProfile(magento, session.token);
    const changed = await checkingPassword(magento, session, () =>
      fetchChangePassword(magento, session.token, currentPassword, newPassword),
    );
    if (!changed) return { ok: false, reason: "credentials" } as const;
    if (!(await stillSignedIn(magento, session, email, newPassword))) return expire();
    return { ok: true } as const;
  });
}

export async function saveNewsletter(input: unknown): Promise<AccountSaveResult> {
  const parsed = newsletterSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { subscribed } = parsed.data;
  return withAccount("the newsletter choice could not be saved", async (magento, session) => {
    await fetchUpdateCustomer(magento, session.token, { is_subscribed: subscribed });
    return { ok: true } as const;
  });
}

/**
 * Puts an order's items in the customer's cart (`reorderItems`) and points the cart cookie at it;
 * the browser then goes to the cart, which shows what Magento added, and says so when Magento left
 * items out (its messages are logged, not put in the address).
 */
export async function reorder(input: unknown): Promise<ReorderResult> {
  const parsed = orderNumberSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { number } = parsed.data;
  // It changes the cart, so it is refused when the cart's own changes are (spec 10, section 6).
  if (await salesPaused()) return UNAVAILABLE;
  const result = await withAccount("the reorder failed", async (magento, session) => {
    const { cartId, refused } = await fetchReorder(magento, session.token, number);
    const cookie = await readCartCookie();
    if (cookie?.cartId !== cartId || cookie.owner !== "customer") {
      await writeCartCookie({ cartId, owner: "customer", store: magento.store.code });
    }
    if (refused.length > 0) {
      console.warn("customer: the reorder left items out", { count: refused.length });
      return { ok: true, next: REORDER_PARTIAL } as const;
    }
    return { ok: true, next: "/cart" } as const;
  });
  return result.ok || result.reason !== "refused" ? result : UNAVAILABLE;
}

/**
 * Asks Magento to cancel one of the customer's orders (`cancelOrder`, spec 05 section 5). The order
 * is read again with the session's token by the URL's number, so another customer's finds nothing;
 * the reason must be one of the store's. Whether the order can be canceled is Magento's to decide:
 * its refusal comes back with its own message, and once it canceled the order the browser reads
 * the order's page again, which shows Magento's new status. Nothing is sent while the answer to an
 * earlier request for that order is unknown (`sendCancellationOnce`): Magento could refund twice.
 */
export async function cancelOrder(input: unknown): Promise<CancelOrderResult> {
  const parsed = cancelOrderSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { number, reason } = parsed.data;
  return withAccount("the order could not be canceled", async (magento, session) => {
    const order = await fetchOrderCancellation(magento, session.token, number);
    if (!order) return { ok: false, reason: "invalid", fields: ["number"] } as const;
    if (!order.reasons.includes(reason)) {
      return { ok: false, reason: "invalid", fields: ["reason"] } as const;
    }
    const answer = await sendCancellationOnce(order.id, () =>
      fetchCancelOrder(magento, session.token, order.id, reason),
    );
    if (!answer) return UNAVAILABLE;
    if (answer.refused) {
      return { ok: false, reason: "refused", message: answer.refused } as const;
    }
    return { ok: true, next: `/account/orders/${number}?cancel=sent` } as const;
  });
}
