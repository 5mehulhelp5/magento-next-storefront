import type { PurchasedDownloadFieldsFragment } from "@/lib/graphql/graphql";

import type { PurchasedDownload, PurchasedLinkStatus } from "./types";

// Magento's `customerDownloadableProducts` item as the downloads page lists it (D-178). Magento's
// `status` is the purchased link's own (`available`, `pending`, `expired`; core leaves out
// `pending_payment` and `payment_review`), `remaining_downloads` a count or its word for no limit,
// and `date` the purchase's `created_at` as its database keeps it.

const STATUSES = new Set<string>(["available", "pending", "expired"]);

function toStatus(status: string | null | undefined): PurchasedLinkStatus {
  return status && STATUSES.has(status) ? (status as PurchasedLinkStatus) : "unavailable";
}

/** Magento's `remaining_downloads`: a count, or its word for no limit ("Unlimited", translated). */
function toRemaining(remaining: string | null | undefined): number | null {
  return remaining && /^-?\d+$/.test(remaining.trim()) ? Math.max(0, Number(remaining)) : null;
}

/** `created_at` as Magento's database keeps it (`YYYY-MM-DD HH:MM:SS`, UTC): the day. */
function toDay(date: string | null | undefined): string | null {
  const day = date?.slice(0, 10) ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

/** The item, or null for one without an order number. */
export function toPurchasedDownload(
  item: PurchasedDownloadFieldsFragment | null | undefined,
): PurchasedDownload | null {
  if (!item?.order_increment_id) return null;
  const linkTitle = item.link_title?.trim() || null;
  return {
    order: item.order_increment_id,
    date: toDay(item.date),
    title: item.title?.trim() || linkTitle || item.order_increment_id,
    linkTitle: linkTitle && linkTitle !== item.title?.trim() ? linkTitle : null,
    status: toStatus(item.status),
    remaining: toRemaining(item.remaining_downloads),
    key: item.link_hash || null,
  };
}
