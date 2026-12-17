import { cn } from "cn";

import { Image } from "@/components/ui/image";
import type { Cart, CartLine } from "@/lib/cart/types";
import { formatMoney } from "@/lib/format/money";
import type { MoneyFormat } from "@/lib/format/money";
import type { Translate } from "@/lib/i18n/messages";

// The checkout's order summary (the Checkout boards' aside, and the phone's summary bar opened, as
// "Checkout · steps 2 and 3 states" draws it): the lines and Magento's totals. Every figure is
// Magento's (spec 00 rule 5); shipping reads "After the address" until a method is chosen.

const IMAGE_WIDTH = { page: 56, compact: 40 } as const;

function lineDetails(line: CartLine): string {
  return line.options.map((option) => option.value).join(" · ");
}

function SummaryLine({
  line,
  compact,
  money,
  t,
}: {
  line: CartLine;
  compact: boolean;
  money: MoneyFormat;
  t: Translate;
}) {
  const width = compact ? IMAGE_WIDTH.compact : IMAGE_WIDTH.page;
  const details = lineDetails(line);
  const quantity = t("checkout.quantity", { count: line.quantity });
  return (
    <li
      data-slot="checkout-line"
      className={cn(
        "grid gap-3 border-b py-3",
        compact
          ? "grid-cols-[40px_minmax(0,1fr)_auto] gap-2.5 py-2 text-[13px] leading-[18px]"
          : "grid-cols-[56px_minmax(0,1fr)_auto]",
      )}
    >
      <div data-slot="checkout-line-image" aria-hidden="true" className="aspect-[4/5] bg-muted">
        {line.image && (
          <Image
            src={line.image.url}
            alt=""
            width={width}
            height={Math.round((width * 5) / 4)}
            sizes={`${width}px`}
            className="size-full object-cover"
          />
        )}
      </div>
      {compact ? (
        <span data-slot="checkout-line-details" className="min-w-0">
          {line.name}
          <br />
          <span className="text-muted-foreground">
            {details && `${details} · `}
            <span className="figure">{quantity}</span>
          </span>
        </span>
      ) : (
        <div data-slot="checkout-line-details" className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium">{line.name}</span>
          {details && <span className="text-xs text-muted-foreground">{details}</span>}
          <span className="figure text-xs text-muted-foreground">{quantity}</span>
        </div>
      )}
      <span className="figure">{formatMoney(line.rowTotal, money)}</span>
    </li>
  );
}

function Amount({ value, money }: { value: number | null; money: MoneyFormat }) {
  return value === null ? null : formatMoney(value, money);
}

export function SummaryLines({
  cart,
  compact,
  money,
  t,
}: {
  cart: Cart;
  compact: boolean;
  money: MoneyFormat;
  t: Translate;
}) {
  return (
    <ul data-slot="checkout-lines" className="m-0 list-none p-0">
      {cart.lines.map((line) => (
        <SummaryLine key={line.uid} line={line} compact={compact} money={money} t={t} />
      ))}
    </ul>
  );
}

/** Subtotal, Magento's discounts, shipping and the total, as the boards' `dl`. */
export function SummaryTotals({
  cart,
  shipping,
  compact,
  money,
  t,
}: {
  cart: Cart;
  shipping: number | null;
  compact: boolean;
  money: MoneyFormat;
  t: Translate;
}) {
  const rule = compact ? "" : "border-t pt-2";
  return (
    <dl
      data-slot="checkout-totals"
      className={cn(
        "m-0 grid grid-cols-[1fr_auto]",
        compact ? "gap-x-3 gap-y-1 text-[13px] leading-[18px]" : "gap-x-4 gap-y-1.5",
      )}
    >
      <dt>{t("cart.subtotal")}</dt>
      <dd className="figure m-0 text-right">
        <Amount value={cart.subtotal} money={money} />
      </dd>
      {cart.discounts.map((discount, index) => (
        // Two of Magento's discounts can share a label.
        <DiscountRow key={`${index}:${discount.label}`} label={discount.label} t={t}>
          {t("cart.discountAmount", { amount: formatMoney(discount.amount, money) })}
        </DiscountRow>
      ))}
      <dt>{t("cart.shipping")}</dt>
      {shipping === null ? (
        <dd className="m-0 text-right text-muted-foreground">{t("checkout.shippingLater")}</dd>
      ) : (
        <dd className="figure m-0 text-right">{formatMoney(shipping, money)}</dd>
      )}
      <dt className={cn("font-semibold", rule)}>{t("cart.total")}</dt>
      <dd
        data-slot="checkout-total"
        className={cn(
          "figure m-0 text-right",
          compact ? "font-medium" : "-ms-4 ps-4 text-lg leading-6 font-medium",
          rule,
        )}
      >
        <Amount value={cart.total} money={money} />
      </dd>
    </dl>
  );
}

function DiscountRow({
  label,
  t,
  children,
}: {
  label: string;
  t: Translate;
  children: React.ReactNode;
}) {
  return (
    <>
      <dt>{t("cart.discount", { label })}</dt>
      <dd className="figure m-0 text-right">{children}</dd>
    </>
  );
}
