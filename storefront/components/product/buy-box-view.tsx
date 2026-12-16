import { CircleCheckIcon, CircleXIcon, TriangleAlertIcon } from "lucide-react";

import { AddToCart } from "@/components/cart/add-to-cart";
import { WishlistButton } from "@/components/wishlist/wishlist-button";
import { badgeVariants } from "@/components/ui/badge-variants";
import { buttonVariants } from "@/components/ui/button-variants";
import type { BuyItem } from "@/lib/cart/types";
import type { StockState } from "@/lib/catalog/types";
import { formatNumber } from "@/lib/format/number";
import type { ClientTranslate } from "@/lib/i18n/translate";

/**
 * The buy box as the Product boards draw it: under a hairline, the stock badge, then Add to cart
 * (the design system's large primary button). Without `stock` it is the neutral state the shell
 * shows until stock has been read (spec 03, section 4): the button disabled and the badge's line
 * kept, so the box does not move when stock arrives; `hint` fills that line while there is no
 * stock to show (an option still to choose). With stock, a product Magento reports sold out shows
 * a disabled "Sold out" button instead (#243) and `note` under it; `reserveNote` keeps that line
 * in every state of a box that may get one (a product the catalogue last saw sold out), so it does
 * not move. In stock, the row is the quantity stepper, Add to cart (P5-1), which adds `item`, and
 * the wishlist button (P5-7), which keeps the page's product; without `item` (an option still to choose) the button is
 * disabled. `stepper` false leaves the stepper out (a grouped or downloadable product, P5-8) and
 * `label` names the button otherwise ("Add set to cart" for a bundle).
 */
export function BuyBoxView({
  stock,
  locale,
  t,
  hint,
  note,
  reserveNote = false,
  item = null,
  stepper = true,
  label,
}: {
  stock: StockState | null;
  item?: BuyItem | null;
  stepper?: boolean;
  label?: string;
  locale: string;
  t: ClientTranslate;
  hint?: string;
  note?: string;
  reserveNote?: boolean;
}) {
  const state =
    stock === null
      ? "unknown"
      : !stock.inStock
        ? "sold-out"
        : stock.onlyLeft !== null
          ? "low"
          : "in-stock";
  const addToCart = (
    <>
      <AddToCart
        item={item}
        disabled={stock === null || item === null}
        max={stock?.onlyLeft ?? null}
        stepper={stepper}
        label={label}
      />
      <WishlistButton />
    </>
  );
  return (
    <div data-slot="buy-box" data-stock={state} className="flex flex-col gap-3 border-t pt-4">
      <div className="flex min-h-5 flex-wrap items-center gap-x-3 gap-y-2">
        {stock === null ? (
          <p
            data-slot="stock-status"
            aria-busy={hint ? undefined : true}
            className="text-xs text-muted-foreground"
          >
            {hint ?? null}
          </p>
        ) : (
          <StockBadge state={state} stock={stock} locale={locale} t={t} />
        )}
      </div>
      <div className={reserveNote || note ? "flex flex-col gap-2" : "flex flex-wrap gap-2"}>
        {state === "sold-out" ? (
          // Full width, as the sold-out board draws it and as Add to cart is alone in its row.
          <button
            type="button"
            data-slot="add-to-cart"
            disabled
            className={buttonVariants({ size: "lg", className: "w-full" })}
          >
            {t("product.soldOut")}
          </button>
        ) : reserveNote || note ? (
          // Over a note, the stepper and the button keep their own row, as the type boards draw it.
          <div className="flex flex-wrap gap-2">{addToCart}</div>
        ) : (
          addToCart
        )}
        {(note || reserveNote) && (
          <p data-slot="stock-note" className="min-h-5 text-muted-foreground">
            {note ?? null}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * The stock state as spec 07 section 3.1 draws status: a word with an icon, never colour alone.
 * In stock and only a few left are their status colour's tint; sold out is an outline badge. The
 * classes are the Badge primitive's (`badgeVariants`), on a plain `<span>`: this view is client
 * code, and the label needs no render hook.
 */
export function StockBadge({
  state,
  stock,
  locale,
  t,
}: {
  state: "in-stock" | "low" | "sold-out" | "unknown";
  stock: StockState;
  locale: string;
  t: ClientTranslate;
}) {
  if (state === "sold-out") {
    return (
      <span data-slot="stock-status" className={badgeVariants({ variant: "outline" })}>
        <CircleXIcon aria-hidden="true" className="size-3" />
        {t("product.soldOut")}
      </span>
    );
  }
  if (state === "low" && stock.onlyLeft !== null) {
    return (
      <span data-slot="stock-status" className={badgeVariants({ variant: "warning" })}>
        <TriangleAlertIcon aria-hidden="true" className="size-3" />
        {t("product.onlyLeft", { count: formatNumber(stock.onlyLeft, locale) })}
      </span>
    );
  }
  return (
    <span data-slot="stock-status" className={badgeVariants({ variant: "success" })}>
      <CircleCheckIcon aria-hidden="true" className="size-3" />
      {t("product.inStock")}
    </span>
  );
}
