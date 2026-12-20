"use server";

import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";

import { fetchCancellationReasons } from "@/lib/customer/operations";
import { isHuman } from "@/lib/platform/bot-check";
import { browserContext, requestStore } from "@/lib/session/context";
import { readGuestOrder, writeGuestOrder } from "@/lib/session/cookies";

import { findGuestOrderSchema, guestCancellationSchema } from "./input";
import { fetchGuestOrderToken, fetchRequestGuestCancellation } from "./operations";
import { guestOrderPath } from "./paths";
import type { FindGuestOrderResult, GuestCancellationResult } from "./types";

// The guest order's Server Actions (spec 05 section 3, P6-9). Each parses its input with a strict
// schema and reads or writes the `sf_guest_order` cookie itself; no order ID or token comes from
// the browser. Nothing here is cached (spec 00 rule 1).

function invalid(error: z.ZodError) {
  const names = error.issues.map((issue) =>
    String(issue.path.findLast((segment) => typeof segment === "string") ?? ""),
  );
  return {
    ok: false,
    reason: "invalid",
    fields: [...new Set(names)].filter(Boolean),
  } as const;
}

/**
 * "Find a guest order": Magento's `guestOrder` with the number, e-mail and billing last name. The
 * found order's token goes into `sf_guest_order` (as after placing an order; 30 minutes), and the
 * browser goes to the order's page. Whichever detail is wrong, and whether or not the number
 * exists, the answer is the same `notFound`. Bot-checked (spec 05 section 3).
 */
export async function findGuestOrder(input: unknown): Promise<FindGuestOrderResult> {
  const parsed = findGuestOrderSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await isHuman("findGuestOrder"))) return { ok: false, reason: "bot" };
  try {
    const [store, browser] = await Promise.all([requestStore(), browserContext()]);
    const found = await fetchGuestOrderToken({ store, browser }, parsed.data);
    if (!found) return { ok: false, reason: "notFound" };
    await writeGuestOrder(found);
    return { ok: true, next: guestOrderPath(found.number) };
  } catch (error) {
    unstable_rethrow(error);
    console.error("order: the guest order lookup failed", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * A guest's cancellation request (`requestGuestOrderCancel`): for the order `sf_guest_order` holds,
 * with one of the store's reasons. Magento e-mails the guest a link that confirms it; the order is
 * unchanged until then. Magento decides whether the order can be canceled: its refusal comes back
 * with its own message. Never retried: a request whose answer did not arrive is `unavailable`. An
 * order this browser no longer holds, or Magento no longer finds for its token, is `expired`.
 */
export async function requestGuestCancellation(input: unknown): Promise<GuestCancellationResult> {
  const parsed = guestCancellationSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { number, reason } = parsed.data;
  const guest = await readGuestOrder();
  if (!guest || guest.number !== number) return { ok: false, reason: "expired" };
  try {
    const [store, browser] = await Promise.all([requestStore(), browserContext()]);
    // An empty list is a read that failed (it hides the button on the page, spec 00 rule 21): the
    // reasons did not change, so it is not the form's "reasons changed".
    const reasons = await fetchCancellationReasons({ store }, undefined);
    if (reasons.length === 0) return { ok: false, reason: "unavailable" };
    if (!reasons.includes(reason)) return { ok: false, reason: "invalid", fields: ["reason"] };
    const answer = await fetchRequestGuestCancellation({ store, browser }, guest.token, reason);
    // Magento no longer finds the order for the cookie's token: back to the lookup.
    if (answer.kind === "notFound") return { ok: false, reason: "expired" };
    if (answer.kind === "refused") return { ok: false, reason: "refused", message: answer.message };
    return { ok: true, next: guestOrderPath(number, { cancel: "requested" }) };
  } catch (error) {
    unstable_rethrow(error);
    console.error("order: the guest's cancellation request failed", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}
