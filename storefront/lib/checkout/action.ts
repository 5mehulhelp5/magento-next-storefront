"use server";

import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { addressFieldsSchema } from "@/lib/address/input";
import { addressProblems } from "@/lib/address/rules";
import { isCartGone, isCartRefusal } from "@/lib/cart/errors";
import { emailSchema } from "@/lib/customer/input";
import { fetchAccountCustomer } from "@/lib/customer/operations";
import { MagentoUnauthenticated } from "@/lib/magento/magento";
import { isHuman } from "@/lib/platform/bot-check";
import { salesPaused } from "@/lib/platform/maintenance";
import { browserContext, requestStore } from "@/lib/session/context";
import {
  clearCartCookie,
  readCartCookie,
  readSession,
  writeGuestOrder,
} from "@/lib/session/cookies";
import { getPaymentSettings } from "@/lib/settings/server";
import { getAddressForm } from "@/lib/store/server";

import {
  fetchCheckoutCart,
  fetchOrderByCartId,
  fetchPlaceOrder,
  fetchSetBillingAddress,
  fetchSetGuestEmail,
  fetchSetPaymentMethod,
  fetchSetShippingAddress,
  fetchSetShippingMethod,
} from "./operations";
import type { QuoteAddress } from "./operations";
import { OFFLINE_RESULT } from "./payment/offline/adapter";
import { paymentAdapterFor } from "./payment/registry";
import { PLACE_TIMEOUT_MS, placeUnderLock, settlePlacement } from "./placement";
import type { PlacedOrder, Placement, PlacementDeps } from "./placement";
import { redisPlacementStore } from "./placement-store";
import type { QuoteShippingMethods } from "./shipping-methods";
import { openCheckoutTab } from "./tab";
import type { AddressResult, PlacementResult, ShippingMethodResult } from "./types";

// The checkout's Server Actions (spec 06, section 2). Each parses its input with a strict schema,
// reads the session and the cart cookie itself and acts only on the cookie's cart: no action takes
// a cart ID. The placement's two actions also take the page's sealed `tab` (D-207), only to read how
// the placement of the cart that page shows ended. State lives on the quote; nothing here is cached
// or tagged (spec 00 rule 3).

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
 * The method the delivery step opens on, when the quote has none Magento still offers: Magento's
 * first (its carriers' sort order), as the Checkout boards draw the step with its first method
 * chosen, so the summary's shipping and total are Magento's from the start (spec 00 rule 17).
 * None when Magento offers no method, or the chosen one is still offered.
 */
function firstChoice(methods: QuoteShippingMethods) {
  const { available, selected } = methods;
  if (
    selected &&
    available.some(
      (method) =>
        method.carrierCode === selected.carrierCode && method.methodCode === selected.methodCode,
    )
  ) {
    return null;
  }
  return available[0] ?? null;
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
  if (await salesPaused()) return { ok: false, reason: "unavailable" };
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
    const methods = await fetchSetBillingAddress(
      access,
      cookie.cartId,
      step.billing === "shipping" ? "shipping" : toQuote(step.billing),
    );
    // Last: the billing address can replace the shipping address and drop its method. A method
    // Magento refuses leaves the delivery step to open with none chosen; step 1 is done.
    const first = step.shipping === null ? null : firstChoice(methods);
    if (first) {
      try {
        await fetchSetShippingMethod(access, cookie.cartId, first);
      } catch (error) {
        unstable_rethrow(error);
        if (isCartGone(error) || !isCartRefusal(error)) throw error;
        console.error("checkout: Magento refused its first delivery method", {
          error: String(error),
        });
      }
    }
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

/**
 * A Magento carrier or method code: Magento itself does not restrict them, so letters, digits and
 * the punctuation carriers use (`_ . : -`); the code is checked against the quote's methods anyway.
 */
const SHIPPING_CODE = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_.:-]+$/);

const ShippingMethodInput = z.strictObject({
  carrierCode: SHIPPING_CODE,
  methodCode: SHIPPING_CODE,
});

/**
 * Step 2, a delivery method chosen (spec 06 section 4): `setShippingMethodsOnCart` with a method
 * Magento offers for this quote's shipping address, read from Magento here, whatever the browser
 * sent. A quote with only virtual items has no delivery step, so nothing is set on it.
 */
export async function setCheckoutShippingMethod(input: unknown): Promise<ShippingMethodResult> {
  const parsed = ShippingMethodInput.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const chosen = parsed.data;
  const [store, session, cookie, browser] = await Promise.all([
    requestStore(),
    readSession(),
    readCartCookie(),
    browserContext(),
  ]);
  if (!cookie || cookie.store !== store.code) return { ok: false, reason: "gone" };
  if ((cookie.owner === "customer") !== (session !== null)) return { ok: false, reason: "gone" };
  if (await salesPaused()) return { ok: false, reason: "unavailable" };
  try {
    const access = { store, browser, ...(session && { token: session.token }) };
    const quote = await fetchCheckoutCart(access, cookie.cartId);
    if (!quote || quote.cart.lines.length === 0) return { ok: false, reason: "gone" };
    const offered = quote.shippingMethods.some(
      (method) =>
        method.carrierCode === chosen.carrierCode && method.methodCode === chosen.methodCode,
    );
    if (quote.isVirtual || quote.shippingAddress === null || !offered) {
      return { ok: false, reason: "invalid" };
    }
    await fetchSetShippingMethod(access, cookie.cartId, chosen);
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    if (isCartGone(error) || error instanceof MagentoUnauthenticated) {
      return { ok: false, reason: "gone" };
    }
    if (isCartRefusal(error)) {
      return { ok: false, reason: "refused", message: error.errors[0]?.message ?? "" };
    }
    console.error("checkout: the delivery method could not be set", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}

/** At most this many agreements are sent; a store has a handful. */
const MAX_AGREEMENTS = 32;

/** The page's sealed cart (`lib/checkout/tab.ts`), some 250 characters. */
const TAB = z.string().min(1).max(1024);

/**
 * Step 3, "Place order" (spec 06 section 5.2): the chosen method's result, parsed by its adapter's
 * schema (each registered adapter's result schema joins this union; today the offline adapter's),
 * and the IDs of the agreements the shopper ticked.
 */
const PlaceOrderInput = z.strictObject({
  payment: OFFLINE_RESULT,
  agreements: z.array(z.number().int().positive()).max(MAX_AGREEMENTS),
  tab: TAB,
});

const PlacementStatusInput = z.strictObject({ tab: TAB });

/** A refusal before anything is sent: what the placement action answers in its place. */
type Refusal = Exclude<PlacementResult, { ok: true }>;

/**
 * The cart the page was drawn from (its sealed `tab`), a customer's only with that customer's
 * session, and whether it is still the visitor's cart (`current`: the cookie's, in this store).
 * It no longer is once another tab placed its order, signed in or out, or started a new cart: then
 * nothing may be placed from this page, and only how that cart's placement ended is read
 * (`settledElsewhere`). Null when the page's cart is not one this visitor can use.
 */
async function checkoutAccess(tab: string) {
  const [store, session, cookie, browser, page] = await Promise.all([
    requestStore(),
    readSession(),
    readCartCookie(),
    browserContext(),
    openCheckoutTab(tab),
  ]);
  if (!page || page.store !== store.code) return null;
  const guest = page.customerId === null;
  if (!guest && page.customerId !== session?.customerId) return null;
  const access = { store, browser, ...(!guest && session && { token: session.token }) };
  const deps: PlacementDeps = {
    store: redisPlacementStore,
    cart: `${store.code}:${page.cartId}`,
    now: Date.now,
  };
  const current =
    cookie !== null &&
    cookie.store === store.code &&
    cookie.cartId === page.cartId &&
    (cookie.owner === "guest") === guest &&
    (session === null) === guest;
  return { access, cartId: page.cartId, guest, deps, current };
}

type CheckoutAccess = NonNullable<Awaited<ReturnType<typeof checkoutAccess>>>;

/**
 * Where the page's cart stands, `orderByCartId` settling an unknown outcome; never `placeOrder`.
 * `onFound` hears the order when this call is the one that finds it in Magento.
 */
function settle(
  { access, cartId, deps }: CheckoutAccess,
  onFound?: (order: PlacedOrder) => void,
): Promise<Placement> {
  return settlePlacement(
    deps,
    async () => {
      const found = await fetchOrderByCartId(access, cartId);
      if (found.kind === "placed") onFound?.(found.order);
      return found;
    },
    async () => (await fetchCheckoutCart(access, cartId)) !== null,
  );
}

/**
 * The answer for a page whose cart is no longer the visitor's: its order's confirmation when it was
 * placed (the owner, #71 point 6), a wait while that is not known, else `gone`, on which the page
 * reads the visitor's cart again. `sf_cart` may be a new cart's, so it stays. A guest's
 * `sf_guest_order` is written only when this call finds the order of a lost answer: no tab has
 * written it then. For an order already recorded, the placement that ended wrote it, and an old tab
 * must not renew its 30 minutes.
 */
async function settledElsewhere(visitor: CheckoutAccess): Promise<PlacementResult> {
  let found: PlacedOrder | null = null;
  const placement = await settle(visitor, (order) => {
    found = order;
  });
  switch (placement.kind) {
    case "placed":
      if (found && visitor.guest && placement.order.token) {
        await writeGuestOrder({ number: placement.order.number, token: placement.order.token });
      }
      return { ok: true, next: confirmationPath(placement.order) };
    case "pending":
      return { ok: false, reason: "pending", state: placement.state };
    case "unavailable":
      return { ok: false, reason: "busy" };
    case "failed":
    case "none":
      return { ok: false, reason: "gone" };
  }
}

function confirmationPath(order: PlacedOrder): string {
  return `/checkout/confirmation/${encodeURIComponent(order.number)}`;
}

/**
 * A placed order: the cart cookie goes (Magento has closed the quote), a guest keeps the order's
 * number and token for the confirmation page (spec 06 section 7), and the page leaves for it.
 */
async function leaveFor(order: PlacedOrder, guest: boolean): Promise<PlacementResult> {
  await clearCartCookie();
  if (guest && order.token) await writeGuestOrder({ number: order.number, token: order.token });
  return { ok: true, next: confirmationPath(order) };
}

async function answer(placement: Placement, guest: boolean): Promise<PlacementResult> {
  switch (placement.kind) {
    case "placed":
      return leaveFor(placement.order, guest);
    case "failed":
      return { ok: false, reason: "failed", message: placement.message };
    case "pending":
      return { ok: false, reason: "pending", state: placement.state };
    case "unavailable":
      // Without the lock and the state the single placement cannot be kept: an alert (spec 06
      // section 5.2), and nothing was sent.
      console.error("checkout: Redis is unreachable; placement is refused");
      return { ok: false, reason: "busy" };
    case "none":
      return { ok: false, reason: "none" };
  }
}

/**
 * "Place order" (spec 06 section 5.2; rule 16 of spec 00): the bot check, then, under the cart's
 * lock and only when no earlier attempt is in progress or unknown, the checks (Magento offers the
 * method for this quote, every agreement is ticked, the steps before are done),
 * `setPaymentMethodOnCart` and one `placeOrder`. Nothing here retries it. From a page whose cart is
 * no longer the visitor's (another tab placed its order) nothing is sent (`settledElsewhere`).
 */
export async function placeCheckoutOrder(input: unknown): Promise<PlacementResult> {
  const parsed = PlaceOrderInput.safeParse(input);
  if (!parsed.success) {
    const refused = parsed.error.issues[0]?.path[0];
    if (refused === "tab") return { ok: false, reason: "gone" };
    return {
      ok: false,
      reason: "invalid",
      field: refused === "agreements" ? "agreements" : "payment",
    };
  }
  const { payment, agreements, tab } = parsed.data;
  if (!(await isHuman("placeCheckoutOrder"))) return { ok: false, reason: "bot" };
  const visitor = await checkoutAccess(tab);
  if (!visitor) return { ok: false, reason: "gone" };
  const { access, cartId, guest, deps } = visitor;
  try {
    if (!visitor.current) return await settledElsewhere(visitor);
    const prepare = async (): Promise<Refusal | null> => {
      // Here, under the lock and from no earlier attempt: an attempt that is placing, unknown or
      // placed is answered as it stands, never as "your order was not placed".
      if (await salesPaused()) return { ok: false, reason: "unavailable" };
      const quote = await fetchCheckoutCart(access, cartId);
      if (!quote || quote.cart.lines.length === 0) return { ok: false, reason: "gone" };
      const adapter = paymentAdapterFor(payment.code);
      if (!adapter || !quote.paymentMethods.some((method) => method.code === payment.code)) {
        return { ok: false, reason: "invalid", field: "payment" };
      }
      const stepsDone =
        quote.email !== null &&
        quote.billingAddress !== null &&
        (quote.isVirtual || (quote.shippingAddress !== null && quote.shippingMethod !== null));
      if (!stepsDone) return { ok: false, reason: "invalid", field: "steps" };
      const { agreements: required } = await getPaymentSettings(access.store);
      if (!required.every((agreement) => agreements.includes(agreement.id))) {
        return { ok: false, reason: "invalid", field: "agreements" };
      }
      try {
        await fetchSetPaymentMethod(access, cartId, adapter.toPaymentInput(payment));
      } catch (error) {
        unstable_rethrow(error);
        if (isCartGone(error) || error instanceof MagentoUnauthenticated) {
          return { ok: false, reason: "gone" };
        }
        if (isCartRefusal(error)) {
          return { ok: false, reason: "refused", message: error.errors[0]?.message ?? "" };
        }
        throw error;
      }
      return null;
    };
    const placement = await placeUnderLock(deps, prepare, async () => {
      const answer = await fetchPlaceOrder(access, cartId, PLACE_TIMEOUT_MS);
      if (answer.kind !== "refused") return answer;
      // A refusal is recorded `failed`, which lets the shopper press again; Magento can answer one
      // after it saved the order (an observer that throws after submit). So Magento is asked once
      // whether the cart has an order: found, it is placed; not asked, unknown.
      try {
        const found = await fetchOrderByCartId(access, cartId);
        return found.kind === "placed" ? found : answer;
      } catch (error) {
        unstable_rethrow(error);
        return { kind: "unknown" } as const;
      }
    });
    return placement.kind === "refused" ? placement.refusal : answer(placement, guest);
  } catch (error) {
    unstable_rethrow(error);
    if (isCartGone(error) || error instanceof MagentoUnauthenticated) {
      return { ok: false, reason: "gone" };
    }
    console.error("checkout: the order could not be placed", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * Where the visitor's placement stands (spec 06 section 5.2), asked by the page while an attempt is
 * in progress or its outcome unknown, and on a later visit: an unknown outcome is settled by asking
 * Magento for the cart's order (`orderByCartId`); a placed order leaves for its confirmation. It
 * never sends `placeOrder`, and it asks Magento also during maintenance and with the circuit open.
 */
export async function checkoutPlacementStatus(input: unknown): Promise<PlacementResult> {
  const parsed = PlacementStatusInput.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "gone" };
  const visitor = await checkoutAccess(parsed.data.tab);
  if (!visitor) return { ok: false, reason: "gone" };
  try {
    if (!visitor.current) return await settledElsewhere(visitor);
    return await answer(await settle(visitor), visitor.guest);
  } catch (error) {
    unstable_rethrow(error);
    console.error("checkout: the placement could not be read", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}
