"use server";

import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";

import { isHuman } from "@/lib/platform/bot-check";
import { browserContext, requestStore } from "@/lib/session/context";
import { writeGuestOrder } from "@/lib/session/cookies";

import { findGuestOrderSchema } from "./input";
import { fetchGuestOrderToken } from "./operations";
import { guestOrderPath } from "./paths";
import type { FindGuestOrderResult } from "./types";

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
