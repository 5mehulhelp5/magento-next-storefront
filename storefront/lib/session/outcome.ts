import "server-only";

import { z } from "zod";

import { env } from "@/lib/config/env";

import { seal, unseal } from "./seal";

// What a guest's cancellation link ended in (P6-9, D-206), carried in the guest order page's address
// as a sealed value rather than a claim: the link's route handler seals the canceled order's number
// once Magento has said so, and the page shows "Your order … is canceled" only for a value that
// unseals. Sealed as the cookies are (spec 05 section 2), under its own name, for an hour; it holds
// the number alone, never Magento's order token, so the address carries no credential.

const NAME = "sf_guest_cancel";
const LIFETIME = 60 * 60;

const Outcome = z.object({ number: z.string().min(1).max(64) });

function secrets(): string[] {
  const previous = env.sessionSealSecretPrevious;
  return previous ? [env.sessionSealSecret, previous] : [env.sessionSealSecret];
}

/** The sealed proof that Magento canceled the order with this number. */
export function sealCanceledOrder(number: string): Promise<string> {
  const expiresAt = Math.floor(Date.now() / 1000) + LIFETIME;
  return seal(NAME, { number }, { secret: env.sessionSealSecret, expiresAt });
}

/** The canceled order's number a proof holds, or null for one that does not unseal. */
export async function readCanceledOrder(value: string): Promise<string | null> {
  if (value.length > 512) return null;
  const parsed = Outcome.safeParse(await unseal(NAME, value, { secrets: secrets() }));
  return parsed.success ? parsed.data.number : null;
}
