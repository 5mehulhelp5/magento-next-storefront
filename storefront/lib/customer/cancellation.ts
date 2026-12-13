import type { OrderDetail } from "./types";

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
