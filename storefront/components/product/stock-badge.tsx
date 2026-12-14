import { CircleCheckIcon, CircleXIcon, TriangleAlertIcon } from "lucide-react";

import { badgeVariants } from "@/components/ui/badge-variants";
import type { StockState } from "@/lib/catalog/types";
import { formatNumber } from "@/lib/format/number";
import type { ClientTranslate } from "@/lib/i18n/translate";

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
