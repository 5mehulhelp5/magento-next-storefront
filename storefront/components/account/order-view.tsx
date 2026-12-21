import type { ReactNode } from "react";

import { ReorderButton } from "@/components/account/account-actions";
import { CancelOrderButton } from "@/components/account/cancel-order";
import { orderAddressLines } from "@/components/account/address-text";
import { money, OrderStatus, OrderThumb, orderDay } from "@/components/account/order-parts";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { cancellationOutcome } from "@/lib/customer/cancellation";
import type { OrderDetail, OrderLine } from "@/lib/customer/types";
import type { Translate } from "@/lib/i18n/messages";

// "Account · order detail" (the AccountPages boards; spec 05 section 5): Magento's status, Reorder,
// each shipment with its tracking numbers, the lines, the address, the methods and Magento's totals
// (spec 00 rule 17). A shipment's progress and a carrier's tracking link are P6-11's and P5-11's.
// Request cancellation only where Magento offers it (#401). `order` null draws the hole's
// placeholder: one shipment and two lines, its fixed count (D-123). `cancel` is the page loaded
// again after a cancellation request: `sent` when Magento answered, `unknown` when no answer came.
// What it says comes from the order Magento now gives (`cancellationOutcome`).

const SMALL = "text-xs leading-4 text-muted-foreground";

function Line({ line, t, locale }: { line: OrderLine | null; t: Translate; locale: string }) {
  const details = line
    ? [line.options.map((option) => `${option.label}: ${option.value}`).join(" · ")].filter(Boolean)
    : [];
  return (
    <li
      data-slot="order-line"
      className="grid grid-cols-[64px_minmax(0,1fr)_auto] gap-3 border-b py-3.5"
    >
      <OrderThumb image={line?.image ?? null} width={64} />
      <div className="flex min-w-0 flex-col gap-0.5">
        {line ? (
          line.urlKey ? (
            <Link
              href={`/${line.urlKey}`}
              className="font-medium wrap-label no-underline outline-none hover:underline focus-visible:focus-ring"
            >
              {line.name}
            </Link>
          ) : (
            <span className="font-medium wrap-label">{line.name}</span>
          )
        ) : (
          <span className="font-medium">
            <Placeholder chars={16} />
          </span>
        )}
        <span className={SMALL}>
          {line ? (
            <>
              {details.map((detail) => `${detail} · `)}
              <span className="figure">{t("accountPages.sku", { sku: line.sku })}</span>
            </>
          ) : (
            <Placeholder chars={30} />
          )}
        </span>
        <span className={SMALL}>
          {line ? (
            <>
              {t("accountPages.quantity")} <span className="figure">{line.quantity}</span>
              {line.unitPrice && (
                <>
                  {" · "}
                  <span className="figure">{money(line.unitPrice, locale)}</span>{" "}
                  {t("accountPages.each")}
                </>
              )}
            </>
          ) : (
            <Placeholder chars={20} />
          )}
        </span>
      </div>
      <span className="figure">
        {line ? money(line.rowTotal, locale) : <Placeholder chars={7} />}
      </span>
    </li>
  );
}

function Total({
  label,
  value,
  last = false,
}: {
  label: string;
  value: ReactNode;
  last?: boolean;
}) {
  const rule = last ? "border-t pt-1.5 font-semibold" : "";
  return (
    <>
      <dt className={rule}>{label}</dt>
      <dd
        className={`figure m-0 text-right ${last ? "-ms-4 border-t ps-4 pt-1.5 font-medium" : ""}`}
      >
        {value}
      </dd>
    </>
  );
}

export function OrderView({
  order,
  t,
  locale,
  cancel = null,
  guest = false,
}: {
  order: OrderDetail | null;
  t: Translate;
  locale: string;
  cancel?: "sent" | "unknown" | null;
  /**
   * A guest's order ("Find a guest order", P6-9): no Reorder, which Magento offers signed-in
   * customers only, and its cancellation is a request Magento confirms by e-mail.
   */
  guest?: boolean;
}) {
  const canReorder = !guest && Boolean(order?.canReorder);
  const shipments = order ? order.shipments : [null];
  const lines = order ? order.lines : [null, null];
  const amount = (value: Parameters<typeof money>[0]) =>
    order ? money(value, locale) : <Placeholder chars={7} />;
  return (
    <div data-slot="order" aria-busy={order ? undefined : true} className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]">
          {t("accountPages.orderTitle")}{" "}
          <span className="figure">{order ? order.number : <Placeholder chars={9} />}</span>
        </h1>
        <OrderStatus status={order?.status ?? null} tone={order?.tone ?? "open"} />
        <span className="figure basis-full text-[13px] text-muted-foreground">
          {order ? (
            t("accountPages.placed", { date: orderDay(order.date, locale) })
          ) : (
            <Placeholder chars={18} />
          )}
        </span>
      </header>
      {cancel && order && (cancel === "unknown" || cancellationOutcome(order) === "done") && (
        <p role="status" data-slot="order-cancel-outcome" className="m-0 text-sm">
          {cancellationOutcome(order) === "done"
            ? t("accountPages.orderCancelDone")
            : t("accountPages.orderCancelUnknown")}
        </p>
      )}
      {/* Most orders can be reordered: the placeholder keeps the button's row. */}
      {((!order && !guest) || canReorder || order?.canCancel) && (
        <div data-slot="order-actions" className="flex flex-wrap gap-2">
          {!order ? (
            <span aria-hidden="true" className={buttonVariants({ variant: "secondary" })}>
              <span className="invisible">{t("account.reorder")}</span>
            </span>
          ) : (
            canReorder && <ReorderButton number={order.number} look="secondary" />
          )}
          {order?.canCancel && (
            <CancelOrderButton
              number={order.number}
              reasons={order.cancellationReasons}
              guest={guest}
            />
          )}
        </div>
      )}
      {shipments.map((shipment, index) => (
        <section
          key={shipment?.number ?? index}
          data-slot="order-shipment"
          className="flex flex-col gap-2.5 border bg-card p-4"
        >
          {order ? (
            <h2 className="m-0 text-base leading-6 font-semibold">
              {t("accountPages.shipmentOf", { index: index + 1, count: shipments.length })}
            </h2>
          ) : (
            <div className="text-base leading-6 font-semibold">
              <Placeholder chars={14} />
            </div>
          )}
          {shipment ? (
            shipment.tracking.length > 0 ? (
              shipment.tracking.map((track, row) => (
                <p key={row} className="m-0 wrap-label">
                  {track.title}
                  {track.number && (
                    <>
                      {" · "}
                      <span className="figure">{track.number}</span>
                    </>
                  )}
                </p>
              ))
            ) : (
              <p className="m-0 text-muted-foreground">{t("accountPages.noTracking")}</p>
            )
          ) : (
            <p className="m-0">
              <Placeholder chars={36} />
            </p>
          )}
        </section>
      ))}
      <ul className="m-0 list-none border-t p-0">
        {lines.map((line, index) => (
          <Line key={line?.id ?? index} line={line} t={t} locale={locale} />
        ))}
      </ul>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <section data-slot="order-address" className="flex flex-col gap-1">
          <h2 className="m-0 text-sm leading-5 font-semibold">
            {t("accountPages.shippingAddress")}
          </h2>
          <p className="m-0 text-muted-foreground">
            {order ? (
              order.shippingAddress &&
              orderAddressLines(order.shippingAddress, locale).map((line, row) => (
                <span key={row} className="block wrap-label">
                  {line}
                </span>
              ))
            ) : (
              <Placeholder chars={16} lines={4} />
            )}
          </p>
        </section>
        <section data-slot="order-methods" className="flex flex-col gap-1">
          <h2 className="m-0 text-sm leading-5 font-semibold">
            {t("accountPages.deliveryPayment")}
          </h2>
          <p className="m-0 text-muted-foreground">
            {order ? (
              [order.shippingMethod, ...order.paymentMethods].filter(Boolean).map((method, row) => (
                <span key={row} className="block wrap-label">
                  {method}
                </span>
              ))
            ) : (
              <Placeholder chars={14} lines={2} />
            )}
          </p>
        </section>
        {/* gap-x-4 is the last Total's -ms-4 ps-4: the two change together, or the rule splits (#545). */}
        <dl data-slot="order-totals" className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
          <Total
            label={t("accountPages.subtotal")}
            value={amount(order?.totals.subtotal ?? null)}
          />
          {(!order || order.totals.shipping) && (
            <Total
              label={t("accountPages.shipping")}
              value={amount(order?.totals.shipping ?? null)}
            />
          )}
          {order?.totals.discounts.map((discount, index) => (
            <Total
              key={index}
              label={t("cart.discount", { label: discount.label })}
              value={t("cart.discountAmount", { amount: money(discount.amount, locale) })}
            />
          ))}
          {order?.totals.tax && order.totals.tax.value > 0 && (
            <Total label={t("accountPages.tax")} value={money(order.totals.tax, locale)} />
          )}
          <Total
            label={t("accountPages.total")}
            value={amount(order?.totals.grandTotal ?? null)}
            last
          />
        </dl>
      </div>
    </div>
  );
}

/** The number in the URL is not one of the customer's orders. */
export function OrderMissing({ t }: { t: Translate }) {
  return (
    <div data-slot="order-missing" className="flex flex-col items-start gap-3">
      <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label">
        {t("accountPages.orderMissingTitle")}
      </h1>
      <p className="m-0 text-muted-foreground">{t("accountPages.orderMissingBody")}</p>
      <Link href="/account/orders" prefetch="hover" className={textLinkVariants()}>
        {t("accountPages.backToOrders")}
      </Link>
    </div>
  );
}
