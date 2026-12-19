"use client";

import {
  createContext,
  lazy,
  Suspense,
  use,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { repairCart } from "@/lib/cart/action";
import { createCartStore, INITIAL_SNAPSHOT, loadSummary, viewLines } from "@/lib/cart/browser";
import { afterSummary, readKnown, writeKnown } from "@/lib/cart/known-lines";
import type { CartSnapshot, CartStore } from "@/lib/cart/browser";
import { EMPTY_CART, EMPTY_CART_SUMMARY } from "@/lib/cart/types";
import type { Cart, CartSummary } from "@/lib/cart/types";
import type { CategoryLink } from "@/lib/catalog/types";
import { writeCartLinesInBrowser } from "@/lib/session/cart-lines";
import type { MoneyFormat } from "@/lib/format/money";

// The cart's client side on every shop page (spec 03, section 2; spec 05, section 4): the visitor's
// cart summary for the badge, read by the browser once the page shows (the page itself is static,
// D-112), and the cart store the buy box, the drawer and the cart page share. The drawer's code
// is a chunk of its own, loaded when the buy box is first pointed at or the drawer first opens, so
// routes pay for it only once it is used (spec 11 section 5.7).

/**
 * The summary the browser reads, held outside React state: the provider wraps the whole page, and a
 * change of its value while parts of the page are still hydrating would make React render those
 * parts again in the browser. Only the components that read the count subscribe.
 */
type SummaryCell = {
  readonly get: () => CartSummary | null;
  readonly set: (summary: CartSummary) => void;
  readonly subscribe: (listener: () => void) => () => void;
};

function createSummaryCell(): SummaryCell {
  let summary: CartSummary | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => summary,
    set: (next) => {
      summary = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const NO_CELL: SummaryCell = createSummaryCell();
const unknownSummary = () => null;

type CartContextValue = {
  /** A promise the server started (the global 404 page), or the cell the browser fills. */
  readonly summary: Promise<CartSummary> | SummaryCell;
  readonly store: CartStore;
  readonly money: MoneyFormat;
  readonly botCheck: boolean;
  /** The menu's top categories, for the empty cart's links (the cached menu read). */
  readonly categories: Promise<readonly CategoryLink[]>;
};

const CartContext = createContext<CartContextValue | null>(null);

// React.lazy, not next/dynamic: the drawer is first needed after the shopper acts, and nothing of
// it is in the server's HTML (spec 00 section 3.1).
const loadDrawer = () => import("@/components/cart/cart-drawer");
const CartDrawer = lazy(loadDrawer);

/** Starts loading the drawer's code (the buy box calls it on hover and focus, before an add). */
export function preloadCartDrawer(): void {
  void loadDrawer();
}

export function CartProvider({
  summary: given,
  money,
  botCheck,
  categories,
  children,
}: {
  /**
   * The visitor's cart summary: a function (the Server Action) the browser calls once the page
   * shows, on the fully static shop pages; or a promise the server started (the global 404 page).
   */
  summary: Promise<CartSummary> | (() => Promise<CartSummary>);
  money: MoneyFormat;
  botCheck: boolean;
  categories: Promise<readonly CategoryLink[]>;
  children: ReactNode;
}) {
  const t = useTranslator();
  const [store] = useState(() => createCartStore({ unavailable: t("cart.unavailable") }));
  const open = useSyncExternalStore(
    store.subscribe,
    () => store.get().open,
    () => false,
  );
  const [drawn, setDrawn] = useState(false);
  if (open && !drawn) setDrawn(true);
  const [cell] = useState(createSummaryCell);
  // The first render's loader: a layout re-rendered by a cart action decodes a new reference to the
  // same action, which must not read the summary again (the cart's own answer is newer).
  const [load] = useState(() => given);
  useEffect(() => {
    let live = true;
    // The store takes the read's cart in, so the drawer opens with the cart's lines (#584).
    const seen = store.get().answers;
    store.startReading();
    // The 404 page's promise (React's thenable from the server) can reject: a failed summary.
    const read = loadSummary(typeof load === "function" ? load : () => Promise.resolve(load));
    void read.then((summary) => {
      if (!live) return;
      if (typeof load === "function") cell.set(summary);
      store.know(knownCart(summary), seen);
      // The memory of the cart's lines (#562) starts with the summary, or again for another cart;
      // a line Magento dropped stays known until the cart page compares its own read. Not when an
      // action answered meanwhile: its answer is newer than this read.
      if (!summary.failed && store.get().answers === seen) {
        writeKnown(
          afterSummary(readKnown(), {
            cart: summary.cartKey ?? null,
            lines: summary.contents?.lines.map((line) => line.uid) ?? [],
          }),
        );
      }
    });
    return () => {
      live = false;
    };
  }, [load, cell, store]);
  const summary = typeof given === "function" ? cell : given;
  // Opening the drawer renders the provider again; its readers render only when a value changes.
  const value = useMemo(
    () => ({ summary, store, money, botCheck, categories }),
    [summary, store, money, botCheck, categories],
  );
  return (
    <CartContext value={value}>
      {children}
      <Suspense>
        <RepairStaleCart />
      </Suspense>
      {/* Its own boundary: on the 404 page the summary is a promise it waits for. */}
      <Suspense>
        <CartLinesHint />
      </Suspense>
      {drawn && (
        <Suspense>
          <CartDrawer />
        </Suspense>
      )}
    </CartContext>
  );
}

/**
 * The cart a summary says the visitor has: the cart it read, an empty cart when there is none (no
 * cookie, or one that names no usable cart), or null when it could not be read.
 */
function knownCart(summary: CartSummary): Cart | null {
  if (summary.failed) return null;
  return summary.contents ?? EMPTY_CART;
}

/**
 * Keeps the cart page's placeholder hint current (D-123): the drawer's cart when a cart action has
 * answered, otherwise the summary's count when the summary did not fail.
 */
function CartLinesHint() {
  const snapshot = useOptionalCartSnapshot();
  const summary = useCartSummary();
  const lines = snapshot.cart
    ? viewLines(snapshot).length
    : summary && !summary.failed
      ? summary.lineCount
      : null;
  // Only the summary says a cart cookie names a cart (D-181): the cart page puts an empty cart in
  // the snapshot for a visitor who has none, and a cart a visitor emptied has a hint already.
  const hasCart = summary?.cart === true;
  useEffect(() => {
    if (lines !== null) writeCartLinesInBrowser(lines, hasCart);
  }, [lines, hasCart]);
  return null;
}

/** A cookie that names no usable cart is cleared once, by the action (spec 05, section 4.3). */
function RepairStaleCart() {
  const stale = useCartSummary()?.stale === true;
  useEffect(() => {
    if (stale) void repairCart();
  }, [stale]);
  return null;
}

/** The provider's value; null outside it (the editor's preview, a unit test's render). */
export function useOptionalCart(): CartContextValue | null {
  return use(CartContext);
}

export function useCart(): CartContextValue {
  const value = use(CartContext);
  if (!value) throw new Error("useCart: outside the CartProvider");
  return value;
}

/** The store's state; the server's (and the first client render's) is the initial one. */
export function useCartSnapshot(): CartSnapshot {
  const { store } = useCart();
  return useSyncExternalStore(store.subscribe, store.get, () => INITIAL_SNAPSHOT);
}

/**
 * The visitor's summary: null until the browser has read it (the static page's render), or, given as
 * a promise, suspends until it is known. Outside the provider the cart is empty.
 */
export function useCartSummary(): CartSummary | null {
  const value = use(CartContext);
  const summary = value?.summary;
  const cell = summary === undefined || summary instanceof Promise ? NO_CELL : summary;
  const read = useSyncExternalStore(cell.subscribe, cell.get, unknownSummary);
  if (!value) return EMPTY_CART_SUMMARY;
  return summary instanceof Promise ? use(summary) : read;
}

/** The store's state when inside the provider, else the initial one (the global 404 page's badge). */
export function useOptionalCartSnapshot(): CartSnapshot {
  const value = use(CartContext);
  return useSyncExternalStore(
    value?.store.subscribe ?? noSubscription,
    value?.store.get ?? initial,
    initial,
  );
}

const noSubscription = () => () => {};
const initial = () => INITIAL_SNAPSHOT;
