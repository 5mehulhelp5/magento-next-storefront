import type { BrowserContext, Page } from "@playwright/test";

import { seal, unseal } from "@/lib/session/seal";

import { requiredTestEnv } from "./env";

// The cart cookie for a browser test (spec 05, section 2): sealed as the storefront seals it, with
// the build's SESSION_SEAL_SECRET, so a test can start on a given cart (the fixtures' board carts,
// which have fixed masked IDs) without adding to it first.

const DAY = 24 * 60 * 60;

export async function setCartCookie(
  context: BrowserContext,
  cartId: string,
  baseURL = `http://localhost:${process.env.E2E_PORT || 3100}`,
  owner: "guest" | "customer" = "guest",
): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const value = await seal(
    "sf_cart",
    { cartId, owner, store: "default", writtenAt: now },
    { secret: requiredTestEnv("SESSION_SEAL_SECRET"), expiresAt: now + 30 * DAY },
  );
  await context.addCookies([
    { name: "sf_cart", value, url: baseURL, httpOnly: true, sameSite: "Lax" },
  ]);
}

/**
 * What the browser's cart cookie says, unsealed with the build's secret, or null without one: a
 * lifecycle test needs the masked ID to delete the cart in Magento (spec 05 check 6).
 */
export async function readCartCookieOf(
  context: BrowserContext,
): Promise<{ cartId: string; owner: "guest" | "customer"; store: string } | null> {
  const cookie = (await context.cookies()).find((entry) => entry.name === "sf_cart");
  if (!cookie?.value) return null;
  const data = await unseal("sf_cart", cookie.value, {
    secrets: [requiredTestEnv("SESSION_SEAL_SECRET")],
  });
  return data as { cartId: string; owner: "guest" | "customer"; store: string } | null;
}

/** The badge's count, as the page shows it. */
export function cartCount(page: Page) {
  return page.locator('[data-slot="cart-link"] [data-slot="cart-count"]');
}
