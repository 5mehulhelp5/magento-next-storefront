import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import type { NextRequest } from "next/server";

import { cancellationOutcome } from "@/lib/customer/cancellation";
import { cancellationLinkSchema } from "@/lib/order/input";
import { fetchConfirmGuestCancellation, fetchGuestOrderByToken } from "@/lib/order/operations";
import { GUEST_ORDER_PAGE } from "@/lib/order/paths";
import type { CancellationLinkOutcome } from "@/lib/order/types";
import { browserContext, requestStore } from "@/lib/session/context";
import { sealCanceledOrder } from "@/lib/session/outcome";

// The guest's cancellation link from Magento's e-mail (spec 05 section 3, E-mail links): Magento
// builds it as `/sales/guest/view/?order_id=…&confirmation_key=…&orderRef=…&action=cancel`, and
// the proxy sends a `/sales/guest/view` with `action=cancel` here. `confirmCancelOrder` with the
// link's order ID and key, then the guest order page, which says what it ended in; a cancellation
// as a sealed proof of the order's number, so the page never trusts the address's claim. A GET that
// changes data, as an e-mail link must: the query is checked by a strict schema and the key is
// Magento's own secret for that order's cancellation request, so the only change a request can
// make, a mail scanner's included, is the cancellation the guest asked for; it reads no session,
// writes no cookie and signs no one in (spec 00 rule 13).

const NO_STORE = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

function toGuestOrderPage(
  outcome: CancellationLinkOutcome,
  order?: { number: string; proof: string },
) {
  // The canceled order's number, and its sealed proof (never Magento's order token, a credential).
  const query = new URLSearchParams({
    cancel: outcome,
    ...(order && { order: order.number, proof: order.proof }),
  });
  // Relative, so the browser stays on the host it used (under `next start`, request.url carries the
  // server's own host).
  return new Response(null, {
    status: 303,
    headers: { ...NO_STORE, Location: `${GUEST_ORDER_PAGE}?${query}` },
  });
}

function parseLink(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  return cancellationLinkSchema.safeParse({
    order_id: query.get("order_id") ?? "",
    confirmation_key: query.get("confirmation_key") ?? "",
    orderRef: query.get("orderRef") ?? "",
    action: query.get("action") ?? "",
  });
}

// Its own handler: Next.js would otherwise answer HEAD by running GET, and link checkers and mail
// gateways send HEAD expecting it to change nothing (D-136). It asks Magento nothing, so it claims
// no outcome either.
export async function HEAD(): Promise<Response> {
  await connection();
  return toGuestOrderPage("refused");
}

async function done(number: string): Promise<Response> {
  return toGuestOrderPage("done", { number, proof: await sealCanceledOrder(number) });
}

export async function GET(request: NextRequest): Promise<Response> {
  await connection();
  const parsed = parseLink(request);
  if (!parsed.success) return toGuestOrderPage("refused");
  const { order_id: orderId, confirmation_key: key, orderRef } = parsed.data;
  try {
    const [store, browser] = await Promise.all([requestStore(), browserContext()]);
    const answer = await fetchConfirmGuestCancellation({ store, browser }, { orderId, key });
    if ("canceled" in answer) return done(answer.canceled);
    // A second click, or a mail scanner that opened the link first: Magento refuses a key it has
    // used, and the order says whether it is canceled.
    const order = await fetchGuestOrderByToken({ store }, orderRef);
    if (order && cancellationOutcome(order) === "done") return done(order.number);
    return toGuestOrderPage("refused");
  } catch (error) {
    unstable_rethrow(error);
    console.error("order: the cancellation link failed", { error: String(error) });
    return toGuestOrderPage("failed");
  }
}
