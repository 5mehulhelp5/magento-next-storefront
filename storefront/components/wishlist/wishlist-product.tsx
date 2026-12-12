"use client";

import { createContext, use, useEffect, useMemo, useRef, useState, useTransition } from "react";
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
// content), each with its own button, so the state lives here, once per page: one
// `loadWishlistState` once the page has loaded (merging a guest's list first when the visitor has
// signed in since), and every button reads it and presses through it. A guest's product is kept in
// the browser (`lib/wishlist/browser.ts`), a customer's in Magento.

type WishlistProductState = {
  readonly pressed: boolean;
  /**
   * The state is not known yet (or Magento could not be read for a customer): a press could add a
   * product already kept, which Magento would count twice, so the button waits.
   */
  readonly waiting: boolean;
  readonly pending: boolean;
  /** Magento's refusal, or that the wishlist could not be changed; null when there is none. */
  readonly problem: string | null;
  readonly press: () => void;
};

const WishlistProductContext = createContext<WishlistProductState | null>(null);

export function WishlistProduct({ sku, children }: { sku: string; children: ReactNode }) {
  const t = useTranslator();
  const loaded = usePageLoaded();
  const [pending, startTransition] = useTransition();
  /** A customer's wishlist, or null for a guest, before the read, or when Magento could not answer. */
  const [entries, setEntries] = useState<readonly WishlistEntry[] | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [guestKept, setGuestKept] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** The first read has answered (or failed: presses then go to the action, which decides). */
  const [read, setRead] = useState(false);
  /** Presses so far: a read that a press overtook is older than the press's answer. */
  const presses = useRef(0);

  useEffect(() => {
    if (!loaded) return;
    let current = true;
    const pressesAtStart = presses.current;
    void (async () => {
      try {
        let state = await loadWishlistState();
        if (state.signedIn && readGuestWishlist().length > 0 && (await mergeGuestWishlistNow())) {
          state = await loadWishlistState();
        }
        if (!current || presses.current !== pressesAtStart) return;
        setGuestKept(readGuestWishlist().includes(sku));
        setSignedIn(state.signedIn);
        setEntries(state.signedIn ? state.items : null);
      } catch {
        // Not known: presses go to the action, which decides.
      }
      if (current) setRead(true);
    })();
    return () => {
      current = false;
    };
  }, [loaded, sku]);

  const entry = entries?.find((kept) => kept.sku === sku) ?? null;
  const pressed = signedIn ? entry !== null : guestKept;
  const waiting = !read || (signedIn === true && entries === null);

  const value = useMemo((): WishlistProductState => {
    const settle = (result: WishlistChange, guest: () => void) => {
      if (result.ok) {
        setSignedIn(true);
        setEntries(result.items);
        return;
      }
      if (result.reason === "signed-out") {
        setSignedIn(false);
        guest();
        return;
      }
      if (result.reason === "expired") {
        const next = window.location.pathname + window.location.search;
        window.location.assign(`/sign-in?expired=1&next=${encodeURIComponent(next)}`);
        return;
      }
      setProblem(
        result.reason === "refused" && result.message
          ? result.message
          : t("product.wishlistUnavailable"),
      );
    };
    const keepAsGuest = () => {
      addGuestSku(sku);
      setGuestKept(true);
    };
    const dropAsGuest = () => {
      removeGuestSku(sku);
      setGuestKept(false);
    };
    return {
      pressed,
      waiting,
      pending,
      problem,
      press: () => {
        if (waiting || pending) return;
        presses.current += 1;
        setProblem(null);
        startTransition(async () => {
          try {
            if (pressed && signedIn === false) dropAsGuest();
            else if (pressed && entry) {
              settle(await removeFromWishlist({ id: entry.id }), dropAsGuest);
            } else settle(await addToWishlist({ sku }), keepAsGuest);
          } catch {
            setProblem(t("product.wishlistUnavailable"));
          }
        });
      },
    };
  }, [entry, pending, pressed, problem, signedIn, sku, t, waiting]);

  return <WishlistProductContext value={value}>{children}</WishlistProductContext>;
}

/** The page's wishlist state, or null outside a product page (the button is then disabled). */
export function useWishlistProduct(): WishlistProductState | null {
  return use(WishlistProductContext);
}
