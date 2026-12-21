import { ShoppingBagIcon } from "lucide-react";

import { ReorderButton } from "@/components/account/account-actions";
import { money, OrderStatus, orderDay } from "@/components/account/order-parts";
import { pageWindow } from "@/lib/format/page-window";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Placeholder } from "@/components/ui/placeholder";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import type { OrderPage, OrderSummary } from "@/lib/customer/types";
import type { Translate } from "@/lib/i18n/messages";

// "Account · orders" (the AccountPages boards; spec 05 section 5): the customer's orders as a table
// that scrolls sideways on a phone, newest first, with page links; or the empty state. `page` null
// draws the hole's placeholder: the table with four rows, the placeholder's fixed count (D-123).

/** Orders on a page of the list. */
export const ORDERS_PAGE_SIZE = 10;

const PLACEHOLDER_ROWS = 4;

const CELL = "p-3";
const HEAD = "px-3 py-2.5 font-medium";

function Row({ order, t, locale }: { order: OrderSummary | null; t: Translate; locale: string }) {
  return (
    <tr data-slot="order-row" className="border-t">
      <td className={CELL}>
        {order ? (
          <Link
            href={`/account/orders/${order.number}`}
            prefetch="hover"
            className={textLinkVariants({ className: "figure font-medium" })}
          >
            {order.number}
          </Link>
        ) : (
          <span className="figure font-medium">
            <Placeholder chars={9} />
          </span>
        )}
      </td>
      <td className={`${CELL} figure`}>
        {order ? orderDay(order.date, locale) : <Placeholder chars={11} />}
      </td>
      <td className={`${CELL} wrap-label`}>
        {order ? (order.shipTo ?? "") : <Placeholder chars={9} />}
      </td>
      <td className={CELL}>
        <OrderStatus status={order?.status ?? null} tone={order?.tone ?? "open"} />
      </td>
      <td className={`${CELL} figure text-right`}>
        {order ? money(order.total, locale) : <Placeholder chars={7} />}
      </td>
      <td className={`${CELL} text-right whitespace-nowrap`}>
        {order ? (
          <>
            <Link
              href={`/account/orders/${order.number}`}
              prefetch="hover"
              aria-label={t("accountPages.viewLabel", { number: order.number })}
              className={textLinkVariants({ size: "sm" })}
            >
              {t("accountPages.view")}
            </Link>
            {order.canReorder && (
              <>
                {" · "}
                <ReorderButton number={order.number} look="link" />
              </>
            )}
          </>
        ) : (
          <span className="text-[13px]">
            <Placeholder chars={14} />
          </span>
        )}
      </td>
    </tr>
  );
}

function OrdersPagination({ page, t }: { page: OrderPage; t: Translate }) {
  const last = page.totalPages;
  if (last <= 1) return null;
  const current = Math.min(page.currentPage, last);
  const href = (n: number) => (n === 1 ? "/account/orders" : `/account/orders?page=${n}`);
  const step = (n: number | null) =>
    n === null ? undefined : <Link href={href(n)} prefetch="hover" />;
  return (
    <Pagination label={t("listing.pages")}>
      <PaginationContent align="start">
        <PaginationItem>
          <PaginationPrevious
            render={step(current > 1 ? current - 1 : null)}
            rel="prev"
            text={t("listing.previous")}
            label={t("listing.previousLabel")}
          />
        </PaginationItem>
        {pageWindow(current, last).map((n, index) =>
          n === null ? (
            <PaginationEllipsis key={`gap-${index}`}>{t("listing.pageGap")}</PaginationEllipsis>
          ) : (
            <PaginationItem key={n}>
              <PaginationLink
                render={<Link href={href(n)} prefetch="hover" />}
                current={n === current}
                aria-label={t("listing.pageLabel", { page: String(n) })}
              >
                {n}
              </PaginationLink>
            </PaginationItem>
          ),
        )}
        <PaginationItem>
          <PaginationNext
            render={step(current < last ? current + 1 : null)}
            rel="next"
            text={t("listing.next")}
            label={t("listing.nextLabel")}
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

/** No orders yet: what to do instead (the Account-orders-empty board). */
function OrdersEmpty({ t }: { t: Translate }) {
  return (
    <div
      data-slot="orders-empty"
      className="flex flex-col items-start gap-3 border bg-card px-6 py-8"
    >
      <ShoppingBagIcon aria-hidden="true" className="size-6" />
      <h2 className="heading m-0 text-[20px] leading-7 wrap-label">
        {t("accountPages.ordersEmptyTitle")}
      </h2>
      <p className="m-0 text-muted-foreground">{t("accountPages.ordersEmptyBody")}</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/" className={buttonVariants({ variant: "secondary" })}>
          {t("accountPages.startShopping")}
        </Link>
        <Link
          href="/sales/guest/view"
          prefetch="hover"
          className={buttonVariants({ variant: "ghost" })}
        >
          {t("account.findGuestOrder")}
        </Link>
      </div>
    </div>
  );
}

export function OrdersView({
  page,
  t,
  locale,
}: {
  page: OrderPage | null;
  t: Translate;
  locale: string;
}) {
  if (page && page.orders.length === 0 && page.currentPage <= 1) return <OrdersEmpty t={t} />;
  const rows: readonly (OrderSummary | null)[] = page
    ? page.orders
    : Array.from({ length: PLACEHOLDER_ROWS }, () => null);
  return (
    <div data-slot="orders" aria-busy={page ? undefined : true} className="flex flex-col gap-6">
      <div className="relative overflow-x-auto border">
        <table className="w-full min-w-160 border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs leading-5 text-muted-foreground">
              <th scope="col" className={HEAD}>
                {t("accountPages.colOrder")}
              </th>
              <th scope="col" className={HEAD}>
                {t("accountPages.colDate")}
              </th>
              <th scope="col" className={HEAD}>
                {t("accountPages.colShipTo")}
              </th>
              <th scope="col" className={HEAD}>
                {t("accountPages.colStatus")}
              </th>
              <th scope="col" className={`${HEAD} text-right`}>
                {t("accountPages.colTotal")}
              </th>
              <th scope="col" className="px-3 py-2.5">
                <span className="sr-only">{t("accountPages.colActions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((order, index) => (
              <Row key={order?.number ?? index} order={order} t={t} locale={locale} />
            ))}
          </tbody>
        </table>
      </div>
      {page && <OrdersPagination page={page} t={t} />}
    </div>
  );
}
