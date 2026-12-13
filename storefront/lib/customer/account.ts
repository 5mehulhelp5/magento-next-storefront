import "server-only";

import { isPlaceholder } from "@/lib/catalog/product";
import type {
  AccountAddressFieldsFragment,
  AccountCustomerQuery,
  AccountOrderQuery,
  OrderSummaryFieldsFragment,
} from "@/lib/graphql/graphql";

import type {
  AccountAddress,
  AccountCustomer,
  AccountMoney,
  OrderDetail,
  OrderImage,
  OrderSummary,
  OrderTone,
} from "./types";

// Magento's account answers as the account pages read them (spec 05 section 5). Every amount is
// Magento's own; nothing here adds or multiplies one (spec 00 rule 17).

type Money = { readonly value?: number | null; readonly currency?: string | null } | null;

function money(amount: Money | undefined): AccountMoney | null {
  return amount && typeof amount.value === "number" && amount.currency
    ? { value: amount.value, currency: amount.currency }
    : null;
}

/**
 * Magento's order date as `YYYY-MM-DD`: 2.4.9 writes `order_date` as `d/m/Y H:i:s` in the store's
 * time zone; an ISO `Y-m-d…` is read too.
 */
export function orderDate(value: string): string {
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(value);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : value;
}

export function toAccountAddress(address: AccountAddressFieldsFragment): AccountAddress | null {
  if (typeof address.id !== "number" || !address.uid) return null;
  const region = address.region;
  return {
    id: address.id,
    uid: address.uid,
    firstName: address.firstname ?? "",
    lastName: address.lastname ?? "",
    company: address.company || null,
    street: (address.street ?? []).filter((line): line is string => Boolean(line)),
    city: address.city ?? "",
    region:
      region && (region.region || region.region_code)
        ? {
            code: region.region_code ?? null,
            name: region.region ?? null,
            id:
              typeof region.region_id === "number" && region.region_id > 0
                ? region.region_id
                : null,
          }
        : null,
    postcode: address.postcode || null,
    countryCode: address.country_code ?? "",
    telephone: address.telephone || null,
    defaultShipping: address.default_shipping === true,
    defaultBilling: address.default_billing === true,
  };
}

export function toAccountCustomer(
  customer: NonNullable<AccountCustomerQuery["customer"]>,
): AccountCustomer {
  return {
    firstName: customer.firstname ?? "",
    lastName: customer.lastname ?? "",
    email: customer.email ?? "",
    subscribed: customer.is_subscribed === true,
    addresses: (customer.addresses ?? []).flatMap((address) => {
      const mapped = address ? toAccountAddress(address) : null;
      return mapped ? [mapped] : [];
    }),
  };
}

function tone(order: OrderSummaryFieldsFragment): OrderTone {
  const items = (order.items ?? []).filter((item) => item !== null);
  if (
    items.length > 0 &&
    items.every((item) => (item.quantity_canceled ?? 0) >= (item.quantity_ordered ?? 0))
  ) {
    return "canceled";
  }
  if ((order.credit_memos ?? []).some(Boolean)) return "refunded";
  if ((order.shipments ?? []).some(Boolean)) return "shipped";
  return "open";
}

function image(
  product: { thumbnail?: { url?: string | null; label?: string | null } | null } | null | undefined,
  name: string,
): OrderImage | null {
  const url = product?.thumbnail?.url;
  return url && !isPlaceholder(url) ? { url, label: product?.thumbnail?.label || name } : null;
}

export function toOrderSummary(order: OrderSummaryFieldsFragment): OrderSummary {
  const tracking = (order.shipments ?? []).flatMap((shipment) => shipment?.tracking ?? [])[0];
  const address = order.shipping_address;
  return {
    number: order.number,
    date: orderDate(order.order_date),
    status: order.status,
    tone: tone(order),
    total: money(order.total?.grand_total),
    shipTo: address ? `${address.firstname} ${address.lastname}`.trim() || null : null,
    images: (order.items ?? []).flatMap((item) =>
      item ? [image(item.product, item.product_name ?? "")] : [],
    ),
    tracking: tracking ? { title: tracking.title, number: tracking.number ?? null } : null,
    canReorder: order.available_actions.includes("REORDER"),
  };
}

type DetailOrder = NonNullable<
  NonNullable<NonNullable<AccountOrderQuery["customer"]>["orders"]>["items"][number]
>;

export function toOrderDetail(order: DetailOrder, cancellationReasons: string[]): OrderDetail {
  const address = order.shipping_address;
  const images = new Map(
    (order.items ?? []).flatMap((item) =>
      item ? [[item.id, image(item.product, item.product_name ?? "")] as const] : [],
    ),
  );
  // A cancellation needs a reason (`cancelOrder`'s is required), so without one it is not offered.
  const canCancel = order.available_actions.includes("CANCEL") && cancellationReasons.length > 0;
  return {
    ...toOrderSummary(order),
    canCancel,
    cancellationReasons: canCancel ? cancellationReasons : [],
    lines: (order.items ?? []).flatMap((item) =>
      item
        ? [
            {
              id: item.id,
              name: item.product_name ?? item.product_sku,
              sku: item.product_sku,
              urlKey: item.product_url_key ?? null,
              options: (item.selected_options ?? []).flatMap((option) =>
                option ? [{ label: option.label, value: option.value }] : [],
              ),
              quantity: item.quantity_ordered ?? 0,
              unitPrice: money(item.prices?.price),
              rowTotal: money(item.prices?.row_total),
              image: images.get(item.id) ?? null,
            },
          ]
        : [],
    ),
    shipments: (order.shipments ?? []).flatMap((shipment) =>
      shipment
        ? [
            {
              number: shipment.number,
              tracking: (shipment.tracking ?? []).flatMap((track) =>
                track ? [{ title: track.title, number: track.number ?? null }] : [],
              ),
            },
          ]
        : [],
    ),
    shippingAddress: address
      ? {
          firstName: address.firstname,
          lastName: address.lastname,
          company: address.company || null,
          street: (address.street ?? []).filter((line): line is string => Boolean(line)),
          city: address.city,
          region: address.region || null,
          postcode: address.postcode || null,
          countryCode: address.country_code ?? null,
        }
      : null,
    shippingMethod: order.shipping_method || null,
    paymentMethods: (order.payment_methods ?? []).flatMap((method) =>
      method?.name ? [method.name] : [],
    ),
    totals: {
      subtotal: money(order.total?.subtotal_excl_tax),
      shipping: money(order.total?.total_shipping),
      tax: money(order.total?.total_tax),
      discounts: (order.total?.discounts ?? []).flatMap((discount) => {
        const amount = discount ? money(discount.amount) : null;
        return discount && amount ? [{ label: discount.label, amount }] : [];
      }),
      grandTotal: money(order.total?.grand_total),
    },
  };
}

/**
 * What the order's page says after a cancellation request (#401), from what Magento now answers:
 * `done` once Magento no longer offers the cancellation and the order is canceled, or refunded (a
 * paid order is refunded and closed rather than its items canceled); `unknown` while it still
 * offers it or the order is in another state, so the customer reads Magento's status and can ask
 * again. The storefront decides nothing: the `?cancel=` parameter only says a request was sent.
 */
export function cancellationOutcome(order: OrderDetail): "done" | "unknown" {
  return !order.canCancel && (order.tone === "canceled" || order.tone === "refunded")
    ? "done"
    : "unknown";
}
