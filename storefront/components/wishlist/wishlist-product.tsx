"use client";

import { createContext, use, useEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { usePageLoaded } from "@/lib/hooks/media";
import { addToWishlist, loadWishlistState, removeFromWishlist } from "@/lib/wishlist/action";
import {
  addGuestSku,
  mergeGuestWishlistNow,
  readGuestWishlist,
  removeGuestSku,
} from "@/lib/wishlist/browser";
import type { WishlistChange, WishlistEntry } from "@/lib/wishlist/types";

// The product page's wishlist state (spec 05 section 5, D-165): which product the page keeps, and
// whether it is kept. The buy box is drawn in several holes and states (a fallback, then its
// content), each with its own button, so the state lives once per page: one `loadWishlistState`
// once the page has loaded (merging a guest's list first when the visitor has signed in since), and
// every button reads it and presses through it. A guest's product is kept in the browser
// (`lib/wishlist/browser.ts`), a customer's in Magento.
//
// The state is an external store the buttons subscribe to, not context state: the provider wraps
// the buy column's holes, and a context value that changed while one of them was still hydrating
// would switch that boundary to client rendering (its placeholder shown again). The context holds
// the store alone, the same object for the page's life.

export type WishlistView = {
  readonly pressed: boolean;
  /**
   * The state is not known yet (or Magento could not be read for a customer): a press could add a
   * product already kept, which Magento would count twice, so the button waits.
   */
  readonly waiting: boolean;
  readonly pending: boolean;
  /** Magento's refusal, or that the wishlist could not be changed; null when there is none. */
  readonly problem: string | null;
};

type State = {
  /** A customer's wishlist; null for a guest, before the read, or when Magento could not answer. */
  readonly entries: readonly WishlistEntry[] | null;
  readonly signedIn: boolean | null;
  readonly guestKept: boolean;
  readonly read: boolean;
  readonly pending: boolean;
  readonly problem: string | null;
};

const INITIAL: State = {
  entries: null,
  signedIn: null,
  guestKept: false,
  read: false,
  pending: false,
  problem: null,
};

const SERVER_VIEW: WishlistView = { pressed: false, waiting: true, pending: false, problem: null };

class WishlistStore {
  private state = INITIAL;
  private view: WishlistView = SERVER_VIEW;
  private readonly listeners = new Set<() => void>();
  /** Presses so far: a read that a press overtook is older than the press's answer. */
  private presses = 0;

  constructor(
    private readonly sku: string,
    private readonly unavailable: () => string,
  ) {}

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getView = (): WishlistView => this.view;

  readonly getServerView = (): WishlistView => SERVER_VIEW;

  private entry(): WishlistEntry | null {
    return this.state.entries?.find((kept) => kept.sku === this.sku) ?? null;
  }

  private set(change: Partial<State>) {
    this.state = { ...this.state, ...change };
    const { signedIn, guestKept, read, entries, pending, problem } = this.state;
    const next: WishlistView = {
      pressed: signedIn ? this.entry() !== null : guestKept,
      waiting: !read || (signedIn === true && entries === null),
      pending,
      problem,
    };
    if (
      next.pressed !== this.view.pressed ||
      next.waiting !== this.view.waiting ||
      next.pending !== this.view.pending ||
      next.problem !== this.view.problem
    ) {
      this.view = next;
      for (const listener of this.listeners) listener();
    }
  }

  /** The first read; `current` says whether the page still wants its answer. */
  async load(current: () => boolean) {
    const pressesAtStart = this.presses;
    try {
      let state = await loadWishlistState();
      if (state.signedIn && readGuestWishlist().length > 0 && (await mergeGuestWishlistNow())) {
        state = await loadWishlistState();
      }
      if (!current() || this.presses !== pressesAtStart) return;
      this.set({
        guestKept: readGuestWishlist().includes(this.sku),
        signedIn: state.signedIn,
        entries: state.signedIn ? state.items : null,
      });
    } catch {
      // Not known: presses go to the action, which decides.
    }
    if (current()) this.set({ read: true });
  }

  private settle(result: WishlistChange, guest: () => void) {
    if (result.ok) {
      this.set({ signedIn: true, entries: result.items });
      return;
    }
    if (result.reason === "signed-out") {
      this.set({ signedIn: false });
      guest();
      return;
    }
    if (result.reason === "expired") {
      const next = window.location.pathname + window.location.search;
      window.location.assign(`/sign-in?expired=1&next=${encodeURIComponent(next)}`);
      return;
    }
    this.set({
      problem: result.reason === "refused" && result.message ? result.message : this.unavailable(),
    });
  }

  readonly press = () => {
    if (this.view.waiting || this.view.pending) return;
    this.presses += 1;
    const pressed = this.view.pressed;
    const entry = this.entry();
    const guest = this.state.signedIn === false;
    const keep = () => {
      addGuestSku(this.sku);
      this.set({ guestKept: true });
    };
    const drop = () => {
      removeGuestSku(this.sku);
      this.set({ guestKept: false });
    };
    this.set({ pending: true, problem: null });
    void (async () => {
      try {
        if (pressed && guest) drop();
        else if (pressed && entry) this.settle(await removeFromWishlist({ id: entry.id }), drop);
        else this.settle(await addToWishlist({ sku: this.sku }), keep);
      } catch {
        this.set({ problem: this.unavailable() });
      } finally {
        this.set({ pending: false });
      }
    })();
  };
}

const WishlistProductContext = createContext<WishlistStore | null>(null);

export function WishlistProduct({ sku, children }: { sku: string; children: ReactNode }) {
  const t = useTranslator();
  const loaded = usePageLoaded();
  // One store for the page's life; the message is read when a press fails.
  const [store] = useState(() => new WishlistStore(sku, () => t("product.wishlistUnavailable")));

  useEffect(() => {
    if (!loaded) return;
    let current = true;
    void store.load(() => current);
    return () => {
      current = false;
    };
  }, [loaded, store]);

  return <WishlistProductContext value={store}>{children}</WishlistProductContext>;
}

/**
 * The page's wishlist state and its press, or null outside a product page (the button is then
 * disabled).
 */
export function useWishlistProduct(): (WishlistView & { readonly press: () => void }) | null {
  const store = use(WishlistProductContext);
  const view = useSyncExternalStore(
    store?.subscribe ?? noSubscription,
    store?.getView ?? serverView,
    store?.getServerView ?? serverView,
  );
  return store ? { ...view, press: store.press } : null;
}

const noSubscription = () => () => {};
const serverView = () => SERVER_VIEW;
