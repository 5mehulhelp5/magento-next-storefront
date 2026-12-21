"use client";

import { CircleAlertIcon } from "lucide-react";
import { lazy, Suspense, useRef } from "react";

import { useCart, useCartSnapshot } from "@/components/cart/cart-provider";
import { QuantityStepper } from "@/components/cart/quantity-stepper";
import { useTranslator } from "@/components/shell/locale-provider";
import { Image } from "@/components/ui/image";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { buttonVariants } from "@/components/ui/button-variants";
import { Spinner } from "@/components/ui/spinner";
import type { ViewLine } from "@/lib/cart/browser";
import { lineEditing } from "@/lib/cart/line-editing";
import { MAX_LINE_QUANTITY } from "@/lib/cart/types";
import { formatMoney } from "@/lib/format/money";
import type { MoneyFormat } from "@/lib/format/money";
import type { ClientTranslate } from "@/lib/i18n/translate";

// First needed when the shopper presses Edit (#547), and absent from the server's HTML: the cart
// route's first load carries none of the editor (spec 00 section 3.1, Lazy loading).
const LineEditor = lazy(() => import("@/components/cart/line-editor"));

/**
 * One cart line as the Cart boards draw it, in the drawer (`compact`, a 72 px image) or on the cart
 * page (96 px): the name linking to the product, the options and Magento's unit price, Magento's
 * message when the line needs attention, the quantity stepper, Edit where the line has options to
 * change (#547; its editor opens inside the line) and Remove. Its total is Magento's
 * row total; while its quantity is on its way it reads "Updating…" (spec 00 rule 5). The line the
 * last add went to is highlighted, as the drawer board draws it.
 */
export function CartLineItem({ line, compact }: { line: ViewLine; compact: boolean }) {
  const t = useTranslator();
  const { store, money } = useCart();
  const { editing } = useCartSnapshot();
  const href = line.urlKey ? `/${line.urlKey}` : null;
  const editable = line.optimistic || !line.urlKey ? null : lineEditing(line, compact);
  const open = editable === "editor" && editing?.line === line.uid && editing.compact === compact;
  const editButton = useRef<HTMLButtonElement>(null);
  const toggle = () => store.setEditing(open ? null : { line: line.uid, compact });
  // Only this line's editor: another line's may have opened while this one saved.
  const close = () => {
    if (store.get().editing?.line !== line.uid) return;
    store.setEditing(null);
    // The editor goes with the focus in it: back to Edit, unless the shopper has moved on. A Save on
    // its way is off, so the focus may be on what holds the line (the drawer, the page).
    const active = document.activeElement;
    if (active?.closest('[data-slot="cart-line-editor"]') || active?.contains(editButton.current)) {
      editButton.current?.focus();
    }
  };
  const editor = open && (
    // Nothing until the editor's code arrives (it then reads the product): no board draws a frame
    // without them.
    <Suspense fallback={null}>
      <LineEditor line={line} compact={compact} onClose={close} />
    </Suspense>
  );
  const editControl =
    editable === "editor" ? (
      <button
        ref={editButton}
        type="button"
        aria-label={t("cart.editLine", { name: line.name })}
        aria-expanded={open}
        disabled={line.locked}
        onClick={toggle}
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        {t("cart.edit")}
      </button>
    ) : editable === "product" && href ? (
      <Link
        href={href}
        prefetch="hover"
        aria-label={t("cart.editLine", { name: line.name })}
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        {t("cart.edit")}
      </Link>
    ) : null;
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
          ? `-mx-4 grid grid-cols-[72px_minmax(0,1fr)] gap-3 border-b px-4 py-4 transition-colors ${line.added ? "bg-accent motion-safe:animate-added-fade motion-reduce:animate-added-cut" : ""}`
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
          {/* While the line's editor is open, its own spinner shows the change (the edit boards). */}
          {compact && line.pending && !open && (
            <span
              role="status"
              aria-label={t("cart.updating")}
              className="inline-flex text-muted-foreground"
            >
              <Spinner />
            </span>
          )}
          <span className={`inline-flex gap-1 ${compact ? "" : "ml-auto"}`}>
            {editControl}
            <button
              type="button"
              aria-label={t("cart.removeLine", { name: line.name })}
              disabled={line.locked}
              onClick={() => void store.remove(line.uid)}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              {t("cart.remove")}
            </button>
          </span>
        </div>
        {!compact && editor}
      </div>
      {compact && editor}
    </li>
  );
}

/**
 * A page line whose product is not read yet (D-113): the line's frame and image box, which set its
 * height, the name, details and total as placeholders.
 */
export function CartLinePlaceholder() {
  return (
    <li
      data-slot="cart-line"
      className="grid grid-cols-[96px_minmax(0,1fr)] gap-4 border-b py-[18px]"
    >
      <div
        data-slot="cart-line-image"
        aria-hidden="true"
        className="aspect-[4/5] w-full bg-muted"
      />
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span data-slot="cart-line-name" className="min-w-0 font-medium">
              <Placeholder chars={22} />
            </span>
            <span data-slot="cart-line-details" className="text-xs text-muted-foreground">
              <Placeholder chars={18} />
            </span>
          </div>
          <span data-slot="cart-line-total" className="figure font-medium whitespace-nowrap">
            <Placeholder chars={7} />
          </span>
        </div>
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
