"use client";

import { CircleAlertIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { useCart, useCartSnapshot } from "@/components/cart/cart-provider";
import { useTranslator } from "@/components/shell/locale-provider";
import { useNotify } from "@/components/ui/toaster";
import { compareRead, readKnown, writeKnown } from "@/lib/cart/known-lines";

// The cart page's two toasts (#579, #562; the CartPage boards "reorder partly added" and "an item
// was removed"): messages about the shopper's own cart that the page cannot show in place without
// moving what is painted, so they sit in the page's toast region and stay until closed (the Toast
// README's "When").

const REORDER_PARAM = "reorder";

const noSubscription = () => () => {};
const browserSnapshot = () => false;
const serverSnapshot = () => true;

/** Whether this history entry's address still asks for the reorder's message. */
function askedFor(): boolean {
  return new URL(window.location.href).searchParams.get(REORDER_PARAM) === "partial";
}

/**
 * After a reorder that Magento could not fully do (`/cart?reorder=partial`, D-132): the error toast,
 * once. The server draws the message in the toast region's place, fixed to the window, so a shopper
 * whose script never runs (none, or a failed load) still reads it and nothing in the cart moves;
 * the script lifts it into the page's toast region. The address loses its `reorder` parameter as
 * the toast is raised, so neither a reload nor a return to this entry in the history raises it
 * again.
 */
export function ReorderToast({ partial }: { partial: boolean }) {
  const t = useTranslator();
  const notify = useNotify();
  const title = t("cart.reorderPartial");
  // The server's markup is drawn by the server and while it hydrates; the browser's own renders
  // (once hydrated, or Back to this entry) draw none: the toast region holds the message then.
  const drawnByServer = useSyncExternalStore(noSubscription, browserSnapshot, serverSnapshot);
  useEffect(() => {
    if (!partial) return;
    // The server's read of an address this entry no longer has (Back to an entry already shown).
    if (!askedFor()) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(REORDER_PARAM);
    // `null`, not the entry's state: Next.js passes a call whose data carries its own markers
    // (`__NA`) straight through, so its router would keep the old address and write it back.
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    notify({ tone: "error", title, id: "cart-reorder-partial" });
  }, [partial, notify, title]);
  if (!partial || !drawnByServer) return null;
  return (
    <div
      role="status"
      data-slot="reorder-notice"
      className="pointer-events-none fixed right-4 bottom-2 left-4 z-[60] flex flex-col md:right-8 md:bottom-8 md:left-auto md:w-95"
    >
      <div className="flex items-start gap-2.5 rounded-lg border border-destructive bg-popover p-3 text-sm text-popover-foreground shadow-md">
        <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
        <p className="m-0 flex-1 font-semibold wrap-anywhere text-destructive">{title}</p>
      </div>
    </div>
  );
}

/**
 * The cart page's read, and every cart action's answer while the page shows, against the lines this
 * browser last knew (#562): when a line it knew in the same cart is gone from Magento's answer and
 * this browser did not remove it (a product disabled or deleted, which Magento 2.4.9 drops without
 * an error), the error toast. Each read is compared once, and never one older than the memory (Back,
 * another tab); the memory then holds its lines.
 */
export function useGoneLineToast(
  cart: string | null,
  lines: readonly string[],
  read: string,
): void {
  const t = useTranslator();
  const notify = useNotify();
  const { store } = useCart();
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

  // An action's answer that drops a line while the page shows: the store counts them.
  useEffect(() => store.watchGone(), [store]);
  const linesGone = useCartSnapshot().linesGone;
  const [seen] = useState(linesGone);
  useEffect(() => {
    if (linesGone > seen) notify({ tone: "error", title, id: "cart-line-gone" });
  }, [linesGone, seen, notify, title]);
}
