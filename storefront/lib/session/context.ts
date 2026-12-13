import "server-only";

import { isIP } from "node:net";

import { headers } from "next/headers";

import type { BrowserContext } from "@/lib/magento/magento";
import { storeFromHost } from "@/lib/store/request";
import type { StoreContext } from "@/lib/store/request";

// Request headers for Server Actions and route handlers. Pages get the store from
// next/root-params instead (storeFromRootParams, lib/store/root.ts).

const MAX_USER_AGENT_LENGTH = 512;

/** The store of the current request, from its host (spec 02 section 4). */
export async function requestStore(): Promise<StoreContext> {
  return storeFromHost((await headers()).get("host"));
}

/**
 * The visitor's user agent and IP, forwarded to Magento on cart mutations and placeOrder (spec 01
 * section 1.3). The IP is the first X-Forwarded-For entry: Vercel overwrites that header with the
 * client's address; under `next start` Next.js sets it from the socket when the request has none.
 */
export async function browserContext(): Promise<BrowserContext> {
  const list = await headers();
  const userAgent = list.get("user-agent")?.trim().slice(0, MAX_USER_AGENT_LENGTH) || undefined;
  const forwarded = list.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded && isIP(forwarded) !== 0 ? forwarded : undefined;
  return { ...(userAgent && { userAgent }), ...(ip && { ip }) };
}
