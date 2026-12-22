import { cn } from "cn";

import { NewsletterSwitch, ReorderButton } from "@/components/account/account-actions";
import { ACCOUNT_ROW, AccountNav } from "@/components/account/account-nav";
import { addressLines } from "@/components/account/address-text";
import { money, OrderStatus, OrderThumb, orderDay } from "@/components/account/order-parts";
import { SignOutButton } from "@/components/account/sign-out-button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import type { AccountAddress, AccountCustomer, OrderSummary } from "@/lib/customer/types";
import type { Translate } from "@/lib/i18n/messages";

// "Account · overview" (the Account boards; spec 05 section 5): the greeting and Sign out, the menu,
// the newest orders, the default addresses, the profile and the newsletter. `data` null draws the
// hole's placeholder in the same layout (D-113): one order row, and what stands under the orders
// keeps its box but is not painted, nor is the footer, because how many orders come is not known
// (D-209).

/** How many orders the overview lists. */
export const RECENT_ORDERS = 3;

const SECTION_HEAD = "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2";
const SECTION_TITLE = "heading m-0 text-[24px] leading-[30px] wrap-label";
const CARD = "flex flex-col gap-1.5 border p-4";
const CARD_TITLE = "m-0 font-semibold";
const GREETING =
  "heading m-0 text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]";

export type OverviewData = { customer: AccountCustomer; orders: readonly OrderSummary[] };

function OrderRow({
  order,
  tracked = false,
  t,
  locale,
}: {
  order: OrderSummary | null;
  /** The placeholder's row has a tracking line (the boards' first row, a shipped order). */
  tracked?: boolean;
  t: Translate;
  locale: string;
}) {
  return (
    <li data-slot="order-row" className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b py-4">
      <div className="flex min-w-35 flex-col gap-0.5">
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
        <span className="text-xs leading-4 text-muted-foreground">
          {order ? orderDay(order.date, locale) : <Placeholder chars={11} />}
        </span>
      </div>
      <div className="flex gap-1.5">
        {(order ? order.images.slice(0, 3) : [null]).map((image, index) => (
          <OrderThumb key={index} image={image} width={40} />
        ))}
      </div>
      <OrderStatus status={order?.status ?? null} tone={order?.tone ?? "open"} />
      <div className="min-w-0 flex-[1_1_160px] text-[13px] leading-[18px] text-muted-foreground">
        {order
          ? order.tracking?.number && t("accountPages.tracking", { number: order.tracking.number })
          : // A tracking number takes two lines on a phone, one from `md` (the boards).
            tracked && (
              <>
                <span className="md:hidden">
                  <Placeholder chars={10} lines={2} />
                </span>
                <span className="hidden md:inline">
                  <Placeholder chars={36} />
                </span>
              </>
            )}
      </div>
      <span className="figure font-medium">
        {order ? money(order.total, locale) : <Placeholder chars={7} />}
      </span>
      {order?.canReorder ? (
        <ReorderButton number={order.number} look="outline" />
      ) : order ? (
        <Link
          href={`/account/orders/${order.number}`}
          prefetch="hover"
          aria-label={t("accountPages.viewLabel", { number: order.number })}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {t("accountPages.view")}
        </Link>
      ) : (
        <span aria-hidden="true" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <span className="invisible">{t("account.reorder")}</span>
        </span>
      )}
    </li>
  );
}

/** The default addresses: one card each, or one for an address that is both. */
function defaultCards(addresses: readonly AccountAddress[], t: Translate) {
  const shipping = addresses.find((address) => address.defaultShipping);
  const billing = addresses.find((address) => address.defaultBilling);
  if (shipping && billing && shipping.id === billing.id) {
    return [{ title: t("accountPages.defaultBoth"), address: shipping }];
  }
  return [
    shipping && { title: t("accountPages.defaultShipping"), address: shipping },
    billing && { title: t("accountPages.defaultBilling"), address: billing },
  ].filter((card): card is { title: string; address: AccountAddress } => Boolean(card));
}

export function OverviewView({
  data,
  t,
  locale,
}: {
  data: OverviewData | null;
  t: Translate;
  locale: string;
}) {
  const customer = data?.customer ?? null;
  const name = customer ? `${customer.firstName} ${customer.lastName}`.trim() : null;
  const cards = customer ? defaultCards(customer.addresses, t) : null;
  const waits = data ? "" : "invisible";
  return (
    <div
      data-slot="account-overview"
      aria-busy={data ? undefined : true}
      data-footer-waits={data ? undefined : ""}
      className="flex flex-col gap-6"
    >
      <div
        data-slot="account-heading"
        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2"
      >
        {/* No heading around a placeholder bar (D-123): the greeting's box until it is known. */}
        {customer ? (
          <h1 className={GREETING}>{t("accountPages.hello", { name: customer.firstName })}</h1>
        ) : (
          <div className={GREETING}>
            <Placeholder chars={11} />
          </div>
        )}
        {customer ? (
          <SignOutButton className={textLinkVariants()} />
        ) : (
          // Not a button while the overview is read: a click on it would be lost when it goes.
          <span
            aria-hidden="true"
            className={textLinkVariants({ className: "pointer-events-none" })}
          >
            {t("account.signOut")}
          </span>
        )}
      </div>
      <div data-slot="account-row" className={ACCOUNT_ROW}>
        <AccountNav current="overview" t={t} signOut={false} />
        <div className="flex min-w-0 flex-[1_1_640px] flex-col gap-8">
          <section
            aria-labelledby="account-orders"
            data-slot="recent-orders"
            className="flex flex-col gap-3"
          >
            <div className={SECTION_HEAD}>
              <h2 id="account-orders" className={SECTION_TITLE}>
                {t("accountPages.recentOrders")}
              </h2>
              <Link href="/account/orders" prefetch="hover" className={textLinkVariants()}>
                {t("accountPages.allOrders")}
              </Link>
            </div>
            {data && data.orders.length === 0 ? (
              <p className="m-0 text-muted-foreground">{t("accountPages.ordersEmptyTitle")}</p>
            ) : (
              <ul className="m-0 list-none border-t p-0">
                {(data ? data.orders : [null]).map((order, index) => (
                  <OrderRow
                    key={order?.number ?? index}
                    order={order}
                    tracked={index === 0}
                    t={t}
                    locale={locale}
                  />
                ))}
              </ul>
            )}
          </section>
          <section
            aria-labelledby="account-addresses"
            data-slot="default-addresses"
            className={cn("flex flex-col gap-3", waits)}
          >
            <div className={SECTION_HEAD}>
              <h2 id="account-addresses" className={SECTION_TITLE}>
                {t("accountPages.addresses")}
              </h2>
              <Link href="/account/addresses" prefetch="hover" className={textLinkVariants()}>
                {t("accountPages.manageAddresses")}
              </Link>
            </div>
            {cards && cards.length === 0 ? (
              <p className="m-0 text-muted-foreground">{t("accountPages.noDefaultAddress")}</p>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {(cards ?? [null, null]).map((card, index) => (
                  <div key={index} data-slot="address-card" className={`${CARD} bg-card`}>
                    <p className={CARD_TITLE}>{card ? card.title : <Placeholder chars={24} />}</p>
                    <p className="m-0 text-muted-foreground">
                      {card ? (
                        addressLines(card.address, locale).map((line, row) => (
                          <span key={row} className="block wrap-label">
                            {line}
                          </span>
                        ))
                      ) : (
                        <Placeholder chars={14} lines={4} />
                      )}
                    </p>
                    {card ? (
                      <Link
                        href={`/account/addresses/${card.address.id}`}
                        prefetch="hover"
                        className={textLinkVariants({ size: "sm" })}
                      >
                        {t("accountPages.edit")}
                      </Link>
                    ) : (
                      <span className="text-[13px]">
                        <Placeholder chars={4} />
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
          <section
            aria-labelledby="account-profile"
            data-slot="profile-section"
            className={cn("grid grid-cols-1 gap-4 md:grid-cols-2", waits)}
          >
            <div data-slot="profile-card" className={CARD}>
              <h2 id="account-profile" className="m-0 text-sm leading-5 font-semibold">
                {t("accountPages.profileTitle")}
              </h2>
              <p className="m-0 text-muted-foreground">
                <span className="block wrap-label">{name ?? <Placeholder chars={10} />}</span>
                <span className="block wrap-label">
                  {customer ? customer.email : <Placeholder chars={21} />}
                </span>
              </p>
              <div className="flex flex-wrap gap-x-4">
                <Link
                  href="/account/profile"
                  prefetch="hover"
                  className={textLinkVariants({ size: "sm" })}
                >
                  {t("accountPages.editProfile")}
                </Link>
                <Link
                  href="/account/profile#password"
                  prefetch="hover"
                  className={textLinkVariants({ size: "sm" })}
                >
                  {t("accountPages.changePassword")}
                </Link>
              </div>
            </div>
            <div data-slot="newsletter-card" className="flex flex-col gap-2.5 border p-4">
              <h2 className="m-0 text-sm leading-5 font-semibold">
                {t("accountPages.newsletterTitle")}
              </h2>
              <NewsletterSwitch
                // Next.js keeps a visited page mounted: a new read of the choice starts it again.
                key={String(customer?.subscribed ?? "waiting")}
                subscribed={customer?.subscribed ?? false}
                waiting={!customer}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
