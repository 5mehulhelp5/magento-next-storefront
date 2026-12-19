"use client";

import { useEffect } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { useNotify } from "@/components/ui/toaster";
import { compareRead, readKnown, writeKnown } from "@/lib/cart/known-lines";

// The cart page's two toasts (#579, #562; the CartPage boards "reorder partly added" and "an item
// was removed"): messages about the shopper's own cart that the page cannot show in place without
// moving what is painted, so they sit in the page's toast region and stay until closed (the Toast
// README's "When").

const REORDER_PARAM = "reorder";

/**
 * After a reorder that Magento could not fully do (`/cart?reorder=partial`, D-132): the error toast,
 * once. The address loses its `reorder` parameter as the toast is raised, so neither a reload nor a
 * return to this entry in the history raises it again; the page itself does not change.
 */
export function ReorderToast({ partial }: { partial: boolean }) {
  const t = useTranslator();
  const notify = useNotify();
  const title = t("cart.reorderPartial");
  useEffect(() => {
    if (!partial) return;
    const url = new URL(window.location.href);
    // The server's read of an address this entry no longer has (Back to an entry already shown).
    if (url.searchParams.get(REORDER_PARAM) !== "partial") return;
    url.searchParams.delete(REORDER_PARAM);
    // `null`, not the entry's state: Next.js passes a call whose data carries its own markers
    // (`__NA`) straight through, so its router would keep the old address and write it back.
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    notify({ tone: "error", title, id: "cart-reorder-partial" });
  }, [partial, notify, title]);
  return null;
}

/**
 * The cart page's read against the lines this browser last knew (#562): when a line it knew in the
 * same cart is gone from Magento's answer (a product disabled or deleted, which Magento 2.4.9 drops
 * without an error), the error toast. Each read is compared once, and never one older than the last
 * (Back); the memory then holds its lines.
 */
export function useGoneLineToast(
  cart: string | null,
  lines: readonly string[],
  read: string,
): void {
  const t = useTranslator();
  const notify = useNotify();
  const title = t("cart.lineGone");
  // The read's lines are fixed for its id: the effect runs once per read.
  const known = lines.join(" ");
  useEffect(() => {
    const { gone, next } = compareRead(readKnown(), {
      cart,
      lines: known === "" ? [] : known.split(" "),
      read,
    });
    writeKnown(next);
    if (gone) notify({ tone: "error", title, id: "cart-line-gone" });
  }, [cart, known, read, notify, title]);
}
