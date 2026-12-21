import { CircleCheckIcon, InfoIcon } from "lucide-react";
import type { ReactNode } from "react";

import { orderAddressLines } from "@/components/account/address-text";
import { money, OrderThumb } from "@/components/account/order-parts";
import { paymentNote } from "@/components/checkout/payment-method-label";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import type { AccountMoney, OrderAddress, OrderLine } from "@/lib/customer/types";
import type { Translate } from "@/lib/i18n/messages";
import { GUEST_ORDER_PAGE } from "@/lib/order/paths";
import type { OrderConfirmation } from "@/lib/order/types";

// "Order confirmation" (the Confirmation boards; spec 06 section 7): the order as Magento keeps it,
// for a guest through the `sf_guest_order` cookie, for a customer through the session. Every
// amount is Magento's (spec 00 rule 17). The boards' "Save your details for next time" is #226's.
// `order` null draws the hole's placeholder, three lines (D-123). Without the order (the cookie
// expired, another device), `ConfirmationNumberOnly` shows the number and the way to the lookup.

const SMALL = "text-xs leading-4 text-muted-foreground";
const SECTION_HEADING = "m-0 text-sm leading-5 font-semibold";
const PLACEHOLDER_LINES = 3;

/** "Order placed", the heading and the line under it: the part both views share. */
function Head({ title, t, children }: { title: ReactNode; t: Translate; children: ReactNode }) {
  return (
    <header data-slot="confirmation-head" className="flex flex-col gap-3">
      <span className="inline-flex items-center gap-2 font-medium text-success">
        <CircleCheckIcon aria-hidden="true" className="size-5" />
        {t("checkout.confirmationPlaced")}
      </span>
      <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]">
        {title}
      </h1>
      {children}
    </header>
  );
}

/** A message with one value set in the figures' type, as the boards set the order number. */
function WithFigure({
  text,
  figure,
}: {
  /** The message, with `\u0000` where the figure goes. */
  text: string;
  figure: string;
}) {
  const [before, after] = text.split("\u0000");
  return (
    <>
      {before}
      <span className="figure font-medium">{figure}</span>
      {after}
    </>
  );
}

function ContinueShopping({ t }: { t: Translate }) {
  return (
    <div data-slot="confirmation-actions" className="flex flex-wrap gap-2">
      <Link href="/" className={buttonVariants({ variant: "secondary" })}>
        {t("account.continueShopping")}
      </Link>
    </div>
  );
}

function AddressText({ address, locale }: { address: OrderAddress; locale: string }) {
  return orderAddressLines(address, locale).map((line, row) => (
    <span key={row} className="block wrap-label">
      {line}
    </span>
  ));
}

function sameAddress(a: OrderAddress | null, b: OrderAddress | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The payment panel: the method as the shop names it, then its instructions or the steps' line. */
function Payment({ order, t }: { order: OrderConfirmation | null; t: Translate }) {
  const note = order ? paymentNote(order.paymentCode) : null;
  const help = order?.paymentInstructions ?? (note ? t(note) : null);
  return (
    <section data-slot="confirmation-payment" className="flex items-start gap-3 border bg-card p-4">
      <InfoIcon aria-hidden="true" className="size-4 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className={SECTION_HEADING}>{t("checkout.confirmationPayment")}</h2>
        <p className="m-0 wrap-label">
          {order ? order.paymentMethods.join(", ") : <Placeholder chars={14} />}
        </p>
        {order ? (
          help && <p className="m-0 whitespace-pre-line text-muted-foreground wrap-label">{help}</p>
        ) : (
          <p className="m-0 text-muted-foreground">
            {/* The line wraps on phones: two lines there, one from md. */}
            <Placeholder chars={20} lines={2} className="md:hidden" />
            <Placeholder chars={40} className="max-md:hidden" />
          </p>
        )}
      </div>
    </section>
  );
}

function Details({
  order,
  t,
  locale,
}: {
  order: OrderConfirmation | null;
  t: Translate;
  locale: string;
}) {
  const ships = !order || !order.isVirtual;
  const sameAsDelivery =
    order !== null && ships && sameAddress(order.billingAddress, order.shippingAddress);
  return (
    <div
      data-slot="confirmation-details"
      className="grid grid-cols-1 gap-6 border-y py-6 md:grid-cols-3"
    >
      {ships && (
        <section data-slot="confirmation-delivery" className="flex flex-col gap-1">
          <h2 className={SECTION_HEADING}>{t("checkout.confirmationDelivery")}</h2>
          <p className="m-0 text-muted-foreground">
            {order ? (
              <>
                {order.shippingMethod && (
                  <span className="block wrap-label">{order.shippingMethod}</span>
                )}
                {order.shippingAddress && (
                  <AddressText address={order.shippingAddress} locale={locale} />
                )}
              </>
            ) : (
              <Placeholder chars={16} lines={5} />
            )}
          </p>
        </section>
      )}
      <section data-slot="confirmation-billing" className="flex flex-col gap-1">
        <h2 className={SECTION_HEADING}>{t("checkout.confirmationBilling")}</h2>
        <p className="m-0 text-muted-foreground">
          {!order ? (
            <Placeholder chars={16} />
          ) : sameAsDelivery ? (
            t("checkout.confirmationSameAsDelivery")
          ) : (
            order.billingAddress && <AddressText address={order.billingAddress} locale={locale} />
          )}
        </p>
      </section>
      <section data-slot="confirmation-next" className="flex flex-col gap-1">
        <h2 className={SECTION_HEADING}>{t("checkout.confirmationNext")}</h2>
        <p className="m-0 text-muted-foreground">
          {ships ? t("checkout.confirmationNextShip") : t("checkout.confirmationNextVirtual")}
        </p>
      </section>
    </div>
  );
}

function Line({ line, t, locale }: { line: OrderLine | null; t: Translate; locale: string }) {
  const options = line ? line.options.map((option) => option.value).join(" · ") : "";
  return (
    <li
      data-slot="confirmation-line"
      className="grid grid-cols-[56px_minmax(0,1fr)_auto] gap-3 border-b py-3"
    >
      <OrderThumb image={line?.image ?? null} width={56} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium wrap-label">
          {line ? line.name : <Placeholder chars={16} />}
        </span>
        <span className={SMALL}>
          {line ? (
            <>
              {options && `${options} · `}
              {t("checkout.confirmationQuantity")} <span className="figure">{line.quantity}</span>
            </>
          ) : (
            <Placeholder chars={18} />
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
  label: ReactNode;
  value: ReactNode;
  last?: boolean;
}) {
  return last ? (
    <>
      <dt className="border-t pt-2 font-semibold">{label}</dt>
      {/* gap-x-4 is this -ms-4 ps-4: the two change together, or the rule splits (#545). */}
      <dd className="figure m-0 -ms-4 border-t ps-4 pt-2 text-right text-[32px] leading-9 font-medium">
        {value}
      </dd>
    </>
  ) : (
    <>
      <dt>{label}</dt>
      <dd className="figure m-0 text-right">{value}</dd>
    </>
  );
}

function Totals({
  order,
  t,
  locale,
}: {
  order: OrderConfirmation | null;
  t: Translate;
  locale: string;
}) {
  const amount = (value: AccountMoney | null) =>
    order ? money(value, locale) : <Placeholder chars={7} />;
  const totals = order?.totals;
  return (
    <dl
      data-slot="confirmation-totals"
      className="m-0 ms-auto grid w-full max-w-90 grid-cols-[1fr_auto] gap-x-4 gap-y-1.5"
    >
      <Total label={t("cart.subtotal")} value={amount(totals?.subtotal ?? null)} />
      {totals?.discounts.map((discount, index) => (
        <Total
          key={index}
          label={t("cart.discount", { label: discount.label })}
          value={t("cart.discountAmount", { amount: money(discount.amount, locale) })}
        />
      ))}
      {(!order || totals?.shipping) && (
        <Total label={t("cart.shipping")} value={amount(totals?.shipping ?? null)} />
      )}
      {totals?.tax && totals.tax.value > 0 && (
        <Total label={t("accountPages.tax")} value={money(totals.tax, locale)} />
      )}
      <Total label={t("cart.total")} value={amount(totals?.grandTotal ?? null)} last />
    </dl>
  );
}

/** The confirmation with the order; `order` null is the hole's placeholder. */
export function ConfirmationView({
  order,
  t,
  locale,
}: {
  order: OrderConfirmation | null;
  t: Translate;
  locale: string;
}) {
  const lines = order ? order.lines : Array.from({ length: PLACEHOLDER_LINES }, () => null);
  return (
    <div
      data-slot="confirmation"
      aria-busy={order ? undefined : true}
      className="flex flex-col gap-8"
    >
      <Head
        t={t}
        title={
          !order ? (
            <Placeholder chars={14} />
          ) : order.firstName ? (
            t("checkout.confirmationThanks", { name: order.firstName })
          ) : (
            t("checkout.confirmationTitle")
          )
        }
      >
        <p className="m-0 text-base leading-6 wrap-label">
          {!order ? (
            <>
              {/* The number and the address wrap on phones: two lines there, one from md. */}
              <Placeholder chars={20} lines={2} className="md:hidden" />
              <Placeholder chars={60} className="max-md:hidden" />
            </>
          ) : (
            <WithFigure
              figure={order.number}
              text={
                order.email
                  ? t("checkout.confirmationSent", { number: "\u0000", email: order.email })
                  : t("checkout.confirmationNumber", { number: "\u0000" })
              }
            />
          )}
        </p>
      </Head>
      <Payment order={order} t={t} />
      <Details order={order} t={t} locale={locale} />
      <section data-slot="confirmation-order" className="flex flex-col gap-2">
        <h2 className="heading m-0 text-[24px] leading-[30px]">
          {t("checkout.confirmationOrder")}
        </h2>
        <ul className="m-0 list-none p-0">
          {lines.map((line, index) => (
            <Line key={line?.id ?? index} line={line} t={t} locale={locale} />
          ))}
        </ul>
        <Totals order={order} t={t} locale={locale} />
      </section>
      <ContinueShopping t={t} />
    </div>
  );
}

/**
 * Without the order (the cookie expired, another device, a number this visitor cannot read): the
 * number from the address, and the way to "Find a guest order" (spec 06 section 7).
 */
export function ConfirmationNumberOnly({ number, t }: { number: string | null; t: Translate }) {
  return (
    <div data-slot="confirmation" className="flex flex-col gap-8">
      <Head t={t} title={t("checkout.confirmationTitle")}>
        {number && (
          <p className="m-0 text-base leading-6 wrap-label">
            <WithFigure
              figure={number}
              text={t("checkout.confirmationNumber", { number: "\u0000" })}
            />
          </p>
        )}
        <p data-slot="confirmation-find" className="m-0 wrap-label">
          {t("checkout.confirmationFindBefore")}{" "}
          <Link href={GUEST_ORDER_PAGE} prefetch="hover" className={textLinkVariants()}>
            {t("account.findGuestOrder")}
          </Link>
          {t("checkout.confirmationFindAfter")}
        </p>
      </Head>
      <ContinueShopping t={t} />
    </div>
  );
}
