"use client";

import { createContext, use, useMemo } from "react";
import type { ReactNode } from "react";

// The product the page's wishlist button keeps (spec 05 section 5, D-165): the buy box is drawn in
// several holes and states, each of which shows the button, so the product's SKU reaches it here.

const WishlistProductContext = createContext<{ readonly sku: string } | null>(null);

export function WishlistProduct({ sku, children }: { sku: string; children: ReactNode }) {
  const value = useMemo(() => ({ sku }), [sku]);
  return <WishlistProductContext value={value}>{children}</WishlistProductContext>;
}

/** The page's product, or null outside a product page (the button is then disabled). */
export function useWishlistProduct(): string | null {
  return use(WishlistProductContext)?.sku ?? null;
}
