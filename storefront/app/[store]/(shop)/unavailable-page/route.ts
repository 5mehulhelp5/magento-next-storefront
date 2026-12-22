import { setTimeout as sleep } from "node:timers/promises";

import { connection } from "next/server";

import { FALLBACK_LOCALE, translator } from "@/lib/i18n/messages";
import { storeFromCode } from "@/lib/store/request";
import { storeChrome } from "@/lib/store/root";

import { unavailableDocument } from "./document";

const RETRY_AFTER_SECONDS = "60";
/** The shop's name comes from the cached store config; without an entry, Magento is not waited for. */
const CHROME_WAIT_MS = 1000;

/** The proxy rewrites here when Magento cannot answer for a path (spec 02, sections 5 and 8). */
async function unavailable(
  _request: Request,
  { params }: { params: Promise<{ store: string }> },
): Promise<Response> {
  await connection();
  const chrome = await Promise.race([
    // In a `then`, so that a store code the shop does not have is a 503 without a name too.
    params.then((p) => storeChrome(storeFromCode(p.store))).catch(() => null),
    sleep(CHROME_WAIT_MS, null),
  ]);
  const locale = chrome?.locale ?? FALLBACK_LOCALE;
  const html = unavailableDocument({ locale, name: chrome?.name ?? null, t: translator(locale) });
  return new Response(html, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": RETRY_AFTER_SECONDS,
    },
  });
}

export const GET = unavailable;
export const HEAD = unavailable;
export const POST = unavailable;
export const PUT = unavailable;
export const PATCH = unavailable;
export const DELETE = unavailable;
