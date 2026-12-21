import type { BrowserContext } from "@playwright/test";

import { seal } from "@/lib/session/seal";

import { requiredTestEnv } from "./env";

// The session cookie for a browser test (spec 05, section 2): sealed as the storefront seals it,
// with the build's SESSION_SEAL_SECRET, so a design test can show a signed-in state against the
// fixture origin, which answers the customer's reads from an injection, not from a real token.

const DAY = 24 * 60 * 60;

export async function setSessionCookie(
  context: BrowserContext,
  baseURL = `http://localhost:${process.env.E2E_PORT || 3100}`,
  token = "e2e-board-token",
): Promise<void> {
  const expiresAt = Math.floor(Date.now() / 1000) + 30 * DAY;
  const value = await seal(
    "sf_session",
    { token, expiresAt, customerId: 1 },
    { secret: requiredTestEnv("SESSION_SEAL_SECRET"), expiresAt },
  );
  await context.addCookies([
    { name: "sf_session", value, url: baseURL, httpOnly: true, sameSite: "Lax" },
  ]);
}

/**
 * The guest order cookie (`sf_guest_order`, spec 06 section 7): a guest's order number and Magento's
 * order token, sealed as the storefront seals it, for the confirmation and the guest order page
 * against the fixture origin, which answers `guestOrderByToken` from an injection.
 */
export async function setGuestOrderCookie(
  context: BrowserContext,
  order: { number: string; token: string },
  baseURL = `http://localhost:${process.env.E2E_PORT || 3100}`,
): Promise<void> {
  const expiresAt = Math.floor(Date.now() / 1000) + 30 * 60;
  const value = await seal("sf_guest_order", order, {
    secret: requiredTestEnv("SESSION_SEAL_SECRET"),
    expiresAt,
  });
  await context.addCookies([
    { name: "sf_guest_order", value, url: baseURL, httpOnly: true, sameSite: "Lax" },
  ]);
}
