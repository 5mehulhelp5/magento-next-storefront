"use client";

import { HeartIcon } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { useWishlistProduct } from "@/components/wishlist/wishlist-product";
import { usePageLoaded } from "@/lib/hooks/media";
import { addToWishlist, loadWishlistState, removeFromWishlist } from "@/lib/wishlist/action";
import {
  addGuestSku,
  mergeGuestWishlistNow,
  readGuestWishlist,
  removeGuestSku,
} from "@/lib/wishlist/browser";
import type { WishlistChange, WishlistEntry } from "@/lib/wishlist/types";

/**
 * The buy box's wishlist button (the Product boards' outline heart; spec 05 section 5, D-165): a
 * toggle that keeps the page's product, as it is, in the wishlist. Once the page has loaded it asks
 * `loadWishlistState` whether the visitor is signed in and the product kept, merging a guest's
 * wishlist first when they have signed in since. A guest's product is kept in the browser
 * (`lib/wishlist/browser.ts`); a customer's in Magento. Pressed, the heart is filled. Outside a
 * product page (a placeholder) it is disabled, and until its state is known it waits (`aria-disabled`). A refusal is announced, and the board has no place
 * to show it.
 */
export function WishlistButton() {
  const t = useTranslator();
  const sku = useWishlistProduct();
  const loaded = usePageLoaded();
  const [pending, startTransition] = useTransition();
  /** Null while not known: a guest, or Magento's answer for a customer, not read yet. */
  const [entries, setEntries] = useState<readonly WishlistEntry[] | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [guestKept, setGuestKept] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** The state's first read has answered (or failed: the button then works and the action decides). */
  const [read, setRead] = useState(false);
  /** Presses so far: a state read that a press overtook is older than the press's answer. */
  const presses = useRef(0);

  useEffect(() => {
    if (!loaded || !sku) return;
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
        // Not known: the button works, and the action decides.
      }
      if (current) setRead(true);
    })();
    return () => {
      current = false;
    };
  }, [loaded, sku]);

  const entry = sku && entries ? (entries.find((kept) => kept.sku === sku) ?? null) : null;
  const pressed = signedIn ? entry !== null : guestKept;
  // Until the state is known, a press could add a product already kept (Magento would raise its
  // quantity) instead of removing it: the button waits, as it does when Magento could not be read.
  const waiting = !read || (signedIn === true && entries === null);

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

  const press = () => {
    if (!sku || waiting) return;
    presses.current += 1;
    setProblem(null);
    startTransition(async () => {
      try {
        if (pressed && signedIn === false) {
          removeGuestSku(sku);
          setGuestKept(false);
        } else if (pressed && entry) {
          settle(await removeFromWishlist({ id: entry.id }), () => {
            removeGuestSku(sku);
            setGuestKept(false);
          });
        } else {
          settle(await addToWishlist({ sku }), () => {
            addGuestSku(sku);
            setGuestKept(true);
          });
        }
      } catch {
        setProblem(t("product.wishlistUnavailable"));
      }
    });
  };

  return (
    <>
      <button
        type="button"
        data-slot="wishlist-button"
        aria-label={t("product.addToWishlist")}
        aria-pressed={pressed}
        disabled={!sku}
        aria-disabled={pending || waiting || undefined}
        onClick={pending ? undefined : press}
        className={buttonVariants({ variant: "outline", size: "icon-lg" })}
      >
        <HeartIcon aria-hidden="true" fill={pressed ? "currentColor" : "none"} />
      </button>
      {problem && (
        <span role="alert" className="sr-only">
          {problem}
        </span>
      )}
    </>
  );
}
