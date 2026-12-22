"use server";

import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";

import { fetchCancellationReasons } from "@/lib/customer/operations";
import { isHuman } from "@/lib/platform/bot-check";
import { browserContext, requestStore } from "@/lib/session/context";
import { readGuestOrder, writeGuestOrder } from "@/lib/session/cookies";

import { sendCancellationOnce } from "./cancellation";
import { cancellationLinkSchema, findGuestOrderSchema, guestCancellationSchema } from "./input";
import {
  fetchCancellationOrder,
  fetchConfirmGuestCancellation,
  fetchGuestOrderToken,
  fetchRequestGuestCancellation,
} from "./operations";
import { guestOrderPath } from "./paths";
import type {
  ConfirmCancellationResult,
  FindGuestOrderResult,
  GuestCancellationResult,
} from "./types";

// The guest order's Server Actions (spec 05 section 3, P6-9). Each parses its input with a strict
// schema and reads or writes the `sf_guest_order` cookie itself; no order ID or token comes from
// the browser, but for the cancellation link's, which Magento's key signs. Nothing here is cached (spec 00 rule 1).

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
 * exists, the answer is the same `notFound`; an order of an account answers `account`, which Magento
 * says only once the e-mail and last name are right (D-207). Bot-checked (spec 05 section 3).
 */
export async function findGuestOrder(input: unknown): Promise<FindGuestOrderResult> {
  const parsed = findGuestOrderSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!(await isHuman("findGuestOrder"))) return { ok: false, reason: "bot" };
  try {
    const [store, browser] = await Promise.all([requestStore(), browserContext()]);
    const found = await fetchGuestOrderToken({ store, browser }, parsed.data);
    if (found.kind !== "found") return { ok: false, reason: found.kind };
    await writeGuestOrder({ number: found.number, token: found.token });
    return { ok: true, next: guestOrderPath(found.number) };
  } catch (error) {
    unstable_rethrow(error);
    console.error("order: the guest order lookup failed", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * "Request cancellation" on a guest's order: `requestGuestOrderCancel` with the token the cookie
 * holds for that number and one of the store's reasons. Magento then e-mails the guest the link that
 * confirms it; the order stands until its page's button is pressed (`confirmGuestCancellation`).
 */
export async function requestGuestCancellation(input: unknown): Promise<GuestCancellationResult> {
  const parsed = guestCancellationSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { number, reason } = parsed.data;
  try {
    const guest = await readGuestOrder();
    if (!guest || guest.number !== number) return { ok: false, reason: "expired" };
    const [store, browser] = await Promise.all([requestStore(), browserContext()]);
    const reasons = await fetchCancellationReasons({ store }, undefined);
    // None: Magento did not give them just now, since the button shows only with some.
    if (reasons.length === 0) return { ok: false, reason: "unavailable" };
    if (!reasons.includes(reason)) return { ok: false, reason: "invalid", fields: ["reason"] };
    const { refused } = await fetchRequestGuestCancellation(
      { store, browser },
      guest.token,
      reason,
    );
    if (refused) return { ok: false, reason: "refused", message: refused };
    return { ok: true, next: guestOrderPath(number, { cancel: "requested" }) };
  } catch (error) {
    unstable_rethrow(error);
    console.error("order: the guest's cancellation request failed", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * The button on the page Magento's cancellation link opens (D-208), the only thing that cancels a
 * guest's order: `confirmCancelOrder` with the link's order ID and key, Magento's own secret for
 * that request, once the link's token and ID are seen to name one order. It reads no session and
 * signs no one in. While an earlier press's answer is unknown nothing is sent again
 * (`sendCancellationOnce`): the order says whether it was canceled, as it does when Magento refuses
 * the key.
 */
export async function confirmGuestCancellation(input: unknown): Promise<ConfirmCancellationResult> {
  const parsed = cancellationLinkSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "refused" };
  const link = parsed.data;
  try {
    const [store, browser] = await Promise.all([requestStore(), browserContext()]);
    const before = await fetchCancellationOrder({ store }, link);
    if (!before) return { ok: false, reason: "refused" };
    if (!before.open) {
      return before.canceled
        ? { ok: true, number: before.number }
        : { ok: false, reason: "refused" };
    }
    const answer = await sendCancellationOnce(link.order_id, () =>
      fetchConfirmGuestCancellation({ store, browser }, link),
    );
    if (answer && "canceled" in answer) return { ok: true, number: answer.canceled };
    const after = await fetchCancellationOrder({ store }, link);
    if (after?.canceled) return { ok: true, number: after.number };
    return { ok: false, reason: answer ? "refused" : "unavailable" };
  } catch (error) {
    unstable_rethrow(error);
    console.error("order: the guest's cancellation failed", { error: String(error) });
    return { ok: false, reason: "unavailable" };
  }
}
