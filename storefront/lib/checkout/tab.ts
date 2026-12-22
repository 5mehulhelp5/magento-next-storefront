import "server-only";
import { z } from "zod";

import { env } from "@/lib/config/env";
import { seal, unseal } from "@/lib/session/seal";

import { STATE_TTL_MS } from "./placement";

// Which cart a checkout page was drawn from (D-207): the page hands it back to the placement's two
// actions, so a tab whose cart another tab has ordered (the order cleared `sf_cart`) still finds
// that order. Sealed as the cookies are, under a name of its own: the browser cannot read the
// masked cart ID, a guest cart's only credential, nor make one up. The actions use it only to read
// that cart's placement; an order is placed only for the cookie's cart.

const NAME = "checkout_tab";

const Tab = z.object({
  cartId: z.string().min(1).max(255),
  store: z.string().min(1).max(64),
  /** Whose cart: the signed-in customer's ID, or null for a guest's. */
  customerId: z.number().int().positive().nullable(),
});

export type CheckoutTab = Readonly<z.infer<typeof Tab>>;

/** Lives as long as a placement's state is kept: after it there is nothing to find. */
export function sealCheckoutTab(tab: CheckoutTab): Promise<string> {
  const expiresAt = Math.floor((Date.now() + STATE_TTL_MS) / 1000);
  return seal(NAME, tab, { secret: env.sessionSealSecret, expiresAt });
}

/** The cart the page was drawn from; null when this server did not seal it, or it has expired. */
export async function openCheckoutTab(value: string): Promise<CheckoutTab | null> {
  const previous = env.sessionSealSecretPrevious;
  const secrets = previous ? [env.sessionSealSecret, previous] : [env.sessionSealSecret];
  const parsed = Tab.safeParse(await unseal(NAME, value, { secrets }));
  return parsed.success ? parsed.data : null;
}
