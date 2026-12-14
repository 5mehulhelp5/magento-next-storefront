"use client";

import { CircleAlertIcon } from "lucide-react";

import { useCart } from "@/components/cart/cart-provider";
import { QuantityStepper } from "@/components/cart/quantity-stepper";
import { useTranslator } from "@/components/shell/locale-provider";
import { Image } from "@/components/ui/image";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { buttonVariants } from "@/components/ui/button-variants";
import { Spinner } from "@/components/ui/spinner";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import type { ViewLine } from "@/lib/cart/browser";
import { MAX_LINE_QUANTITY } from "@/lib/cart/types";
import { formatMoney } from "@/lib/format/money";
import type { MoneyFormat } from "@/lib/format/money";
import type { ClientTranslate } from "@/lib/i18n/translate";

/**
 * One cart line as the Cart boards draw it, in the drawer (`compact`, a 72 px image) or on the cart
 * page (96 px): the name linking to the product, the options and Magento's unit price, Magento's
 * message when the line needs attention, the quantity stepper and Remove. Its total is Magento's
 * row total; while its quantity is on its way it reads "Updating…" (spec 00 rule 5). The line the
 * last add went to is highlighted, as the drawer board draws it.
 */
export function CartLineItem({ line, compact }: { line: ViewLine; compact: boolean }) {
  const t = useTranslator();
  const { store, money } = useCart();
  const href = line.urlKey ? `/${line.urlKey}` : null;
  const messages = line.failure ? [line.failure] : line.errors;
  const detailText = (
    <>
      {optionText(line)}
      {!line.optimistic && (
        <>
          {line.options.length > 0 && " · "}
          <span className="figure">
            {t("cart.each", { price: formatMoney(line.unitPrice, money) })}
          </span>
        </>
      )}
    </>
  );
  const total = (
    <span
      data-slot="cart-line-total"
      className={`figure font-medium whitespace-nowrap ${compact ? "text-sm" : ""}`}
    >
      {line.pending ? t("cart.updatingFigure") : formatMoney(line.rowTotal, money)}
    </span>
  );
  // The name fills its row, as the boards' link does (`flex: 1`).
  const nameClass = `min-w-0 font-medium wrap-anywhere ${compact ? "flex-1" : ""}`;
  const name = href ? (
    <Link
      href={href}
      prefetch="hover"
      data-slot="cart-line-name"
      className={`${nameClass} outline-none focus-visible:focus-ring`}
    >
      {line.name}
    </Link>
  ) : (
    <span data-slot="cart-line-name" className={nameClass}>
      {line.name}
    </span>
  );
  return (
    <li
      data-slot="cart-line"
      data-added={line.added || undefined}
      data-pending={line.pending || undefined}
      className={
        compact
          ? `-mx-4 grid grid-cols-[72px_minmax(0,1fr)] gap-3 border-b px-4 py-4 transition-colors ${line.added ? "bg-accent" : ""}`
          : "grid grid-cols-[96px_minmax(0,1fr)] gap-4 border-b py-[18px]"
      }
    >
      <LineImage line={line} width={compact ? 72 : 96} />
      <div className={`flex min-w-0 flex-col ${compact ? "gap-1.5" : "gap-2"}`}>
        {compact ? (
          <>
            <div className="flex items-start gap-2">
              {name}
              {total}
            </div>
            <p data-slot="cart-line-details" className="m-0 text-xs text-muted-foreground">
              {detailText}
            </p>
          </>
        ) : (
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              {name}
              <span data-slot="cart-line-details" className="text-xs text-muted-foreground">
                {detailText}
              </span>
            </div>
            {total}
          </div>
        )}
        {messages.map((message) => (
          <p
            key={message}
            role="alert"
            className="m-0 flex items-start gap-1.5 text-xs font-medium text-destructive"
          >
            <CircleAlertIcon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            <span>{message}</span>
          </p>
        ))}
        <div
          className={`flex flex-wrap items-center ${compact ? "justify-between gap-2" : "gap-x-4 gap-y-2"}`}
        >
          <QuantityStepper
            value={line.quantity}
            onChange={(quantity) => store.setQuantity(line.uid, quantity)}
            label={t("cart.quantityOf", { name: line.name })}
            decreaseLabel={t("cart.decrease")}
            increaseLabel={t("cart.increase")}
            max={MAX_LINE_QUANTITY}
            disabled={line.locked}
          />
          {compact && line.pending && (
            <span
              role="status"
              aria-label={t("cart.updating")}
              className="inline-flex text-muted-foreground"
            >
              <Spinner />
            </span>
          )}
          {!compact && href && line.variantSku && line.options.length > 0 && (
            <Link href={href} prefetch="hover" className={textLinkVariants({ size: "sm" })}>
              {changeOptions(line, t)}
            </Link>
          )}
          <button
            type="button"
            aria-label={t("cart.removeLine", { name: line.name })}
            disabled={line.locked}
            onClick={() => void store.remove(line.uid)}
            className={
              compact
                ? buttonVariants({ variant: "ghost", size: "sm" })
                : textLinkVariants({ size: "sm", className: "ml-auto" })
            }
          >
            {t("cart.remove")}
          </button>
        </div>
      </div>
    </li>
  );
}

/**
 * A line whose product is not read yet: the line's frame and image box, which set its height, the
 * name, details and total as placeholders. On the cart page (D-113), and in the drawer (`compact`)
 * for the cart's other lines while Magento's answer to an add that opened it is on its way (#584).
 */
export function CartLinePlaceholder({ compact = false }: { compact?: boolean }) {
  const total = (
    <span
      data-slot="cart-line-total"
      className={`figure font-medium whitespace-nowrap ${compact ? "text-sm" : ""}`}
    >
      <Placeholder chars={7} />
    </span>
  );
  return (
    <li
      data-slot={compact ? "cart-line-placeholder" : "cart-line"}
      className={
        compact
          ? "-mx-4 grid grid-cols-[72px_minmax(0,1fr)] gap-3 border-b px-4 py-4"
          : "grid grid-cols-[96px_minmax(0,1fr)] gap-4 border-b py-[18px]"
      }
    >
      <div
        data-slot="cart-line-image"
        aria-hidden="true"
        className="aspect-[4/5] w-full bg-muted"
      />
      <div className={`flex min-w-0 flex-col ${compact ? "gap-1.5" : "gap-2"}`}>
        {compact ? (
          <>
            <div className="flex items-start gap-2">
              <span data-slot="cart-line-name" className="min-w-0 flex-1 font-medium">
                <Placeholder chars={16} />
              </span>
              {total}
            </div>
            <p data-slot="cart-line-details" className="m-0 text-xs text-muted-foreground">
              <Placeholder chars={18} />
            </p>
          </>
        ) : (
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span data-slot="cart-line-name" className="min-w-0 font-medium">
                <Placeholder chars={22} />
              </span>
              <span data-slot="cart-line-details" className="text-xs text-muted-foreground">
                <Placeholder chars={18} />
              </span>
            </div>
            {total}
          </div>
        )}
      </div>
    </li>
  );
}

function optionText(line: ViewLine): string {
  // An option without a label is a downloadable line's links: their titles alone.
  return line.options
    .map((option) => (option.label ? `${option.label}: ${option.value}` : option.value))
    .join(" · ");
}

/** "Change colour or size": the line's option names, back on the product page. */
function changeOptions(line: ViewLine, t: ClientTranslate): string {
  const names = line.options.map((option) => option.label.toLocaleLowerCase());
  return t("cart.changeOptions", { options: names.join(t("cart.optionsJoin")) });
}

/** The line's image in a 4:5 frame, through the resizer (the image loader). */
function LineImage({ line, width }: { line: ViewLine; width: number }) {
  const height = Math.round((width * 5) / 4);
  return (
    <div data-slot="cart-line-image" aria-hidden="true" className="aspect-[4/5] w-full bg-muted">
      {line.image && (
        <Image
          src={line.image.url}
          alt=""
          width={width}
          height={height}
          sizes={`${width}px`}
          className="size-full object-cover"
        />
      )}
    </div>
  );
}

/** Magento's figure, or "Updating…" while a change it depends on is on its way. */
export function Figure({
  value,
  updating,
  money,
  t,
}: {
  value: number | null;
  updating: boolean;
  money: MoneyFormat;
  t: ClientTranslate;
}) {
  if (updating) return <>{t("cart.updatingFigure")}</>;
  return <>{value === null ? "" : formatMoney(value, money)}</>;
}
