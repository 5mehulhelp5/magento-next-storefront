"use server";

import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { getProduct, getProductPrices, getProductStock } from "@/lib/catalog/server";
import type {
  CustomOption,
  ProductOptions,
  ProductPrices,
  ProductStock,
} from "@/lib/catalog/types";
import { MagentoUnauthenticated } from "@/lib/magento/magento";
import type { MagentoGraphQLError } from "@/lib/magento/magento";
import { isHuman } from "@/lib/platform/bot-check";
import { salesPaused } from "@/lib/platform/maintenance";
import { browserContext, requestStore } from "@/lib/session/context";
import {
  cartCookieDue,
  clearCartCookie,
  clearSession,
  readCartCookie,
  readSession,
  writeCartCookie,
} from "@/lib/session/cookies";
import type { CartCookie, CustomerSession } from "@/lib/session/cookies";
import type { StoreContext } from "@/lib/store/request";

import { cartKey } from "./cart-key";
import { isCartGone, isCartRefusal } from "./errors";
import {
  addToCartSchema,
  changeItem,
  changeLineSchema,
  couponCodeSchema,
  customOptionUpdates,
  lineUidSchema,
  quantitySchema,
  toCartItems,
} from "./input";
import type { LineChoiceInput } from "./input";
import {
  fetchAddToCart,
  fetchApplyCoupon,
  fetchCart,
  fetchCartQuantity,
  fetchCustomerCartId,
  fetchNewGuestCart,
  fetchRemoveCoupon,
  fetchRemoveLine,
  fetchUpdateLine,
  fetchUpdateLineOptions,
} from "./operations";
import type { CartAccess, CartMutation } from "./operations";
import { takeCartAtSignIn } from "./sign-in";
import { cartSummary } from "./summary";
import { EMPTY_CART } from "./types";
import type { Cart, CartActionResult, CartSummary } from "./types";

// The cart's Server Actions (spec 05, section 4.2). Each parses its input with a strict schema, reads
// the session and the cart cookie itself, and acts only on the cookie's cart: no action takes a cart
// ID (spec 05 check 9). Each answers the full cart, never through cache tags, `updateTag` or
// `refresh` (spec 00 rule 3). The cookie is written when the cart is new or another one, and at
// most once a day otherwise: every write re-renders the current page in the action's answer (D-111).

const UpdateLineInput = z.strictObject({ line: lineUidSchema, quantity: quantitySchema });
const RemoveLineInput = z.strictObject({ line: lineUidSchema });
const LineEditorInput = z.strictObject({ urlKey: z.string().trim().min(1).max(255) });
const CouponInput = z.strictObject({ code: couponCodeSchema });

type Visitor = {
  readonly store: StoreContext;
  readonly session: CustomerSession | null;
  readonly cookie: CartCookie | null;
  readonly access: CartAccess;
};

async function visitor(): Promise<Visitor> {
  const [store, session, cookie, browser] = await Promise.all([
    requestStore(),
    readSession(),
    readCartCookie(),
    browserContext(),
  ]);
  return {
    store,
    session,
    cookie,
    access: { store, browser, ...(session && { token: session.token }) },
  };
}

/**
 * The cart this visitor's cookie names, if it may be used (spec 05, section 4.3): a customer's cart
 * only with a session, and only the store's own. A signed-in visitor without a customer cart cookie
 * gets the customer's Magento cart (P5-3 merges a guest cart at sign-in).
 */
async function currentCartId(visitor: Visitor): Promise<string | null> {
  const { cookie, session, store } = visitor;
  if (cookie && cookie.store === store.code) {
    if (cookie.owner === "guest" && !session) return cookie.cartId;
    if (cookie.owner === "customer" && session) return cookie.cartId;
  }
  if (session) return fetchCustomerCartId({ ...visitor.access, token: session.token });
  return null;
}

/**
 * A signed-in visitor whose cookie still names a guest cart in this store view: the sign-in could not
 * read the customer's cart, so the guest cart was not merged then (D-128). It is merged now, and the
 * cookie names the customer's cart. False when Magento refuses the session's token.
 */
function unmergedGuestCart(visitor: Visitor): boolean {
  const { cookie, session, store } = visitor;
  return session !== null && cookie?.owner === "guest" && cookie.store === store.code;
}

async function newCartId(visitor: Visitor): Promise<string> {
  const { session } = visitor;
  return session
    ? fetchCustomerCartId({ ...visitor.access, token: session.token })
    : fetchNewGuestCart(visitor.access);
}

/** Writes the cookie when it names another cart, or when its daily renewal is due. */
async function keepCookie(visitor: Visitor, cartId: string): Promise<void> {
  const owner = visitor.session ? "customer" : "guest";
  const { cookie, store } = visitor;
  if (
    cookie &&
    cookie.cartId === cartId &&
    cookie.owner === owner &&
    cookie.store === store.code &&
    !cartCookieDue(cookie)
  ) {
    return;
  }
  await writeCartCookie({ cartId, owner, store: store.code });
}

/** Writes the cookie for a cart just made, and answers the visitor as it now is. */
async function writeFreshCookie(visitor: Visitor, cartId: string): Promise<Visitor> {
  const owner = visitor.session ? "customer" : "guest";
  const cookie = { cartId, owner, store: visitor.store.code } as const;
  await writeCartCookie(cookie);
  return { ...visitor, cookie: { ...cookie, writtenAt: Math.floor(Date.now() / 1000) } };
}

/** Whether Magento still has the cart for this visitor; a read that fails otherwise throws. */
async function cartExists(visitor: Visitor, cartId: string): Promise<Cart | null> {
  try {
    return await fetchCart(visitor.access, cartId);
  } catch (error) {
    unstable_rethrow(error);
    if (isCartGone(error)) return null;
    throw error;
  }
}

function refusalMessages(error: MagentoGraphQLError): string[] {
  return error.errors.flatMap((entry) => (entry.message ? [entry.message] : []));
}

/**
 * Runs a cart mutation on the visitor's cart (spec 05, sections 4.2 and 4.3). Without a cart, `create`
 * makes one (the first add); otherwise there is nothing to change. When Magento refuses the mutation
 * and the cart is gone (the reconciler placed the order, the quote was cleaned up), the cookie is
 * dropped and, for an add, a new cart takes the mutation once; when the cart is still there, the
 * refusal is Magento's message about the input, with the cart unchanged.
 */
/**
 * An answer with the cart it is of and the server's time (#562: the browser's memory of the cart's
 * lines, which no read taken before this answer may change).
 */
function of(cartId: string, result: CartActionResult): CartActionResult {
  return { ...result, cartKey: cartKey(cartId), at: Date.now() };
}

async function mutate(
  action: string,
  create: boolean,
  run: (access: CartAccess, cartId: string) => Promise<CartMutation>,
): Promise<CartActionResult> {
  let current: Visitor | null = null;
  try {
    // Refused at once, with nothing sent: maintenance, or Magento has just failed repeatedly.
    if (await salesPaused()) return { ok: false, reason: "unavailable", cart: null, errors: [] };
    current = await visitor();
    if (unmergedGuestCart(current) && current.session) {
      if (!(await takeCartAtSignIn(current.session, current.store, current.access.browser))) {
        throw new MagentoUnauthenticated("Magento refused the session's token", {
          operation: "CustomerCartId",
          status: 401,
        });
      }
      current = await visitor();
    }
    const shopper = current;
    let cartId = await currentCartId(shopper);
    const staleCookie = shopper.cookie !== null && cartId !== shopper.cookie.cartId;
    if (cartId === null) {
      if (staleCookie) await clearCartCookie();
      if (!create) return { ok: true, cart: EMPTY_CART, errors: [] };
      cartId = await newCartId(shopper);
    }
    let outcome: CartMutation;
    let holder = shopper;
    try {
      outcome = await run(shopper.access, cartId);
    } catch (error) {
      unstable_rethrow(error);
      if (!isCartRefusal(error)) throw error;
      const cart = await cartExists(shopper, cartId);
      if (cart) {
        await keepCookie(shopper, cartId);
        return of(cartId, { ok: false, reason: "refused", cart, errors: refusalMessages(error) });
      }
      await clearCartCookie();
      if (!create) return { ok: false, reason: "refused", cart: EMPTY_CART, errors: [] };
      // Once, on a new cart, whose cookie is written first: a refusal of the second try keeps it.
      cartId = await newCartId({ ...shopper, cookie: null });
      holder = await writeFreshCookie(shopper, cartId);
      try {
        outcome = await run(shopper.access, cartId);
      } catch (retryError) {
        unstable_rethrow(retryError);
        if (!isCartRefusal(retryError)) throw retryError;
        return of(cartId, {
          ok: false,
          reason: "refused",
          cart: EMPTY_CART,
          errors: refusalMessages(retryError),
        });
      }
    }
    await keepCookie(holder, cartId);
    const answered = cartId;
    const done = (result: CartActionResult): CartActionResult => of(answered, result);
    if (outcome.kept && outcome.cart) {
      return done({ ok: false, reason: "kept", cart: outcome.cart, errors: [] });
    }
    if (outcome.raised)
      return done({ ok: false, reason: "raised", cart: outcome.cart, errors: [] });
    if (outcome.stale) return done({ ok: false, reason: "stale", cart: outcome.cart, errors: [] });
    // Magento answers an add it refused (not enough stock) with the cart unchanged and a message.
    if (!outcome.cart || outcome.errors.length > 0) {
      return done({ ok: false, reason: "refused", cart: outcome.cart, errors: outcome.errors });
    }
    return done({ ok: true, cart: outcome.cart, errors: [] });
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MagentoUnauthenticated && current?.session) {
      // The customer's token expired or was revoked: the session and its cart end together
      // (spec 05, sections 3 and 4.3), and the browser goes to sign-in (spec 05 check 5).
      await Promise.all([clearSession(), clearCartCookie()]);
      return { ok: false, reason: "expired", cart: EMPTY_CART, errors: [] };
    }
    console.error("cart: the action failed", { action, error: String(error) });
    return { ok: false, reason: "unavailable", cart: null, errors: [] };
  }
}

const INVALID: CartActionResult = { ok: false, reason: "invalid", cart: null, errors: [] };

/** Adds the buy box's choice; the first add creates the cart and its cookie. */
export async function addToCart(input: unknown): Promise<CartActionResult> {
  const parsed = addToCartSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const items = toCartItems(parsed.data);
  return mutate("addToCart", true, (access, cartId) => fetchAddToCart(access, cartId, items));
}

/** Sets a line's quantity: the last quantity the shopper chose (spec 05, section 4.2). */
export async function updateLine(input: unknown): Promise<CartActionResult> {
  const parsed = UpdateLineInput.safeParse(input);
  if (!parsed.success) return INVALID;
  const { line, quantity } = parsed.data;
  return mutate("updateLine", false, (access, cartId) =>
    fetchUpdateLine(access, cartId, line, quantity),
  );
}

export async function removeLine(input: unknown): Promise<CartActionResult> {
  const parsed = RemoveLineInput.safeParse(input);
  if (!parsed.success) return INVALID;
  const { line } = parsed.data;
  return mutate("removeLine", false, (access, cartId) => fetchRemoveLine(access, cartId, line));
}

/**
 * Changes a line's options (#547): the line's new choice, with its quantity as Magento's cart has
 * it. A simple line's custom options change in place (`updateCartItems`); every other change is an
 * add of the new choice and then a remove of the old line, since Magento's GraphQL changes nothing
 * else of a line. The add goes first: when Magento refuses it, the cart is as it was. A remove that
 * fails is tried once more; when it fails again, the cart holds both lines and the answer says so
 * (`kept`). A choice Magento finds equal to the line's own raises that line, and its quantity is put
 * back. The new line has a new UID and comes first, as the newest.
 */
export async function changeLine(input: unknown): Promise<CartActionResult> {
  const parsed = changeLineSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const { line, choice } = parsed.data;
  return mutate("changeLine", false, (access, cartId) =>
    changeChoice(access, cartId, line, choice),
  );
}

async function changeChoice(
  access: CartAccess,
  cartId: string,
  uid: string,
  choice: LineChoiceInput,
): Promise<CartMutation> {
  const cart = await fetchCart(access, cartId);
  const line = cart?.lines.find((candidate) => candidate.uid === uid);
  // Gone meanwhile (another tab removed it): the cart as it is now.
  if (!cart || !line) return { cart, errors: [] };
  // A line is changed only into a choice of its own product and type.
  if (line.sku !== choice.sku || line.kind !== choice.kind)
    return { cart, errors: [], stale: true };
  if (choice.kind === "simple") {
    const updates = customOptionUpdates(choice.custom);
    // An empty list is Magento's quantity-only update (`UpdateCartItem::execute`): clearing every
    // option goes the add-and-remove way instead (#618's review).
    if (updates && updates.length > 0) {
      return fetchUpdateLineOptions(access, cartId, uid, line.quantity, updates);
    }
  }
  const added = await fetchAddToCart(access, cartId, [changeItem(choice, line.quantity)]);
  if (!added.cart || added.errors.length > 0) return added;
  const same = added.cart.lines.find((candidate) => candidate.uid === uid);
  if (!same) return added;
  if (same.quantity > line.quantity) {
    const back =
      (await putBackOnce(access, cartId, uid, line.quantity)) ??
      (await putBackOnce(access, cartId, uid, line.quantity));
    return (
      back ?? { cart: (await cartOrNull(access, cartId)) ?? added.cart, errors: [], raised: true }
    );
  }
  const removed =
    (await removeOnce(access, cartId, uid)) ?? (await removeOnce(access, cartId, uid));
  return removed ?? { cart: added.cart, errors: [], kept: true };
}

/** The line's quantity put back, or null when that failed; an expired session still ends it. */
async function putBackOnce(
  access: CartAccess,
  cartId: string,
  uid: string,
  quantity: number,
): Promise<CartMutation | null> {
  try {
    const back = await fetchUpdateLine(access, cartId, uid, quantity);
    return back.cart && back.errors.length === 0 ? back : null;
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MagentoUnauthenticated) throw error;
    console.error("cart: putting the line's quantity back failed", { error: String(error) });
    return null;
  }
}

/** The cart as Magento has it now, or null when it cannot be read. */
async function cartOrNull(access: CartAccess, cartId: string): Promise<Cart | null> {
  try {
    return await fetchCart(access, cartId);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MagentoUnauthenticated) throw error;
    return null;
  }
}

/** A remove of the old line, or null when it failed; an expired session still ends the action. */
async function removeOnce(
  access: CartAccess,
  cartId: string,
  uid: string,
): Promise<CartMutation | null> {
  try {
    const removed = await fetchRemoveLine(access, cartId, uid);
    return removed.cart && removed.errors.length === 0 ? removed : null;
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MagentoUnauthenticated) throw error;
    console.error("cart: removing the changed line failed", { error: String(error) });
    return null;
  }
}

/** What a line's editor needs of its product (#547): catalogue data only, no cart or customer. */
export type LineEditorData = {
  readonly sku: string;
  readonly options: ProductOptions | null;
  readonly customOptions: readonly CustomOption[];
  /** Null when the stock read failed: nothing then shows as sold out, and Magento decides. */
  readonly stock: ProductStock | null;
  /** Null when the price read failed: the editor shows no price. */
  readonly prices: ProductPrices | null;
};

/**
 * The product of a line being edited, from the cached catalogue reads the product page uses
 * (spec 01, section 3.2): its options, its own options, its stock and prices. Null when the product
 * cannot be read: the editor then says the line cannot be changed just now.
 */
export async function loadLineEditor(input: unknown): Promise<LineEditorData | null> {
  const parsed = LineEditorInput.safeParse(input);
  if (!parsed.success) return null;
  try {
    const store = await requestStore();
    const product = await getProduct(store, parsed.data.urlKey);
    const [stock, prices] = await Promise.all([
      orNull(getProductStock(store, product.sku)),
      orNull(getProductPrices(store, product.sku)),
    ]);
    return {
      sku: product.sku,
      options: product.options,
      customOptions: product.customOptions,
      stock,
      prices,
    };
  } catch (error) {
    unstable_rethrow(error);
    console.error("cart: the line's product could not be read", { error: String(error) });
    return null;
  }
}

/** A read whose failure degrades only its part of the editor (spec 00 rule 21). */
async function orNull<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/** Applies a coupon behind the bot check (spec 05, section 3). */
export async function applyCoupon(input: unknown): Promise<CartActionResult> {
  const parsed = CouponInput.safeParse(input);
  if (!parsed.success) return INVALID;
  const { code } = parsed.data;
  if (!(await isHuman("applyCoupon"))) {
    return { ok: false, reason: "bot", cart: null, errors: [] };
  }
  return mutate("applyCoupon", false, (access, cartId) => fetchApplyCoupon(access, cartId, code));
}

export async function removeCoupon(): Promise<CartActionResult> {
  return mutate("removeCoupon", false, (access, cartId) => fetchRemoveCoupon(access, cartId));
}

/**
 * The header badge's cart summary, read by the browser once the page shows (spec 03, section 2;
 * D-112): no shop page reads the request while it renders, so every one can be fully static.
 */
export async function loadCartSummary(): Promise<CartSummary> {
  return cartSummary(await requestStore());
}

/**
 * Clears a cart cookie that names no usable cart (spec 05, section 4.3): the badge's read found it
 * gone, and a Server Component cannot clear a cookie. It checks again itself, so a request cannot
 * clear a cart that is still there. When Magento refuses the customer's token, the session ends
 * with its cart (spec 05 section 3, Expiry), as `repairSession` does.
 */
export async function repairCart(): Promise<void> {
  try {
    const shopper = await visitor();
    const { cookie, session } = shopper;
    if (!cookie) return;
    if (unmergedGuestCart(shopper) && session) {
      if (!(await takeCartAtSignIn(session, shopper.store, shopper.access.browser))) {
        await Promise.all([clearSession(), clearCartCookie()]);
      }
      return;
    }
    const usable =
      cookie.store === shopper.store.code &&
      (cookie.owner === "customer") === (shopper.session !== null);
    if (usable) {
      try {
        if ((await fetchCartQuantity(shopper.access, cookie.cartId)) !== null) return;
      } catch (error) {
        unstable_rethrow(error);
        if (error instanceof MagentoUnauthenticated && shopper.session) {
          await Promise.all([clearSession(), clearCartCookie()]);
          return;
        }
        if (!isCartGone(error)) throw error;
      }
    }
    await clearCartCookie();
  } catch (error) {
    unstable_rethrow(error);
    console.error("cart: the repair failed", { error: String(error) });
  }
}
