import { notFound } from "next/navigation";
import { connection } from "next/server";

import { purchasedHeaders } from "@/lib/downloads/file";
import { PurchasedFileInput } from "@/lib/downloads/input";
import { fetchPurchasedFile } from "@/lib/downloads/operations";
import type { DownloadRefusal } from "@/lib/downloads/types";
import { readSession } from "@/lib/session/cookies";
import { readCrossSiteNavigation } from "@/lib/session/context";
import { storeCodes, storeFromCode } from "@/lib/store/request";

// A purchased link's file for the signed-in customer (spec 05 section 5, D-177): the key in the
// path through a strict schema, the session read here, and Shubo_Downloads asked with the
// session's token, which checks the link is this customer's, available and with downloads left,
// counts the download and streams the file; this handler streams it on as an attachment, never
// cached. The browser never calls Magento (rule 4). Magento counts a GET of its own link the same
// way; the page links here with a plain anchor, never prefetched.
//
// Only a request from the shop's own page (`Sec-Fetch-Site: same-origin`, or none sent): the
// session cookie is `SameSite=Lax`, so another site's link would otherwise use up one of the
// customer's downloads. The proxy passes the path on with the key's case kept; without a session
// cookie it sends the visitor to sign-in, back to the downloads. No file, and the reason on the
// downloads page's notice, for another customer's link, an unknown key, a link not yet paid for or
// with no downloads left, one whose file Magento could not read, or a request from elsewhere.

type Context = { params: Promise<{ store: string; key: string }> };

const NO_STORE = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

/** Relative, so the browser stays on the host it used. */
function to(location: string): Response {
  return new Response(null, { status: 303, headers: { ...NO_STORE, Location: location } });
}

function toDownloads(refusal: DownloadRefusal | null): Response {
  return to(refusal ? `/account/downloads?download=${refusal}` : "/account/downloads");
}

/** A route parameter as the URL may carry it (a comma as `%2C`); null when it does not decode. */
function decoded(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

// Its own handler: Next.js would otherwise answer HEAD by running GET, which counts a download.
export async function HEAD(): Promise<Response> {
  await connection();
  return new Response(null, { status: 405, headers: { ...NO_STORE, Allow: "GET" } });
}

export async function GET(_request: Request, context: Context): Promise<Response> {
  await connection();
  const { store, key } = await context.params;
  if (!storeCodes.includes(store)) notFound();
  const parsed = PurchasedFileInput.safeParse({ key: decoded(key) });
  if (!parsed.success) return toDownloads("missing");
  if (await readCrossSiteNavigation()) return toDownloads("elsewhere");
  const session = await readSession();
  if (!session) return to(`/sign-in?next=${encodeURIComponent("/account/downloads")}`);
  const answer = await fetchPurchasedFile(storeFromCode(store), session.token, parsed.data.key);
  switch (answer.kind) {
    case "file":
      return new Response(answer.body, { status: 200, headers: purchasedHeaders(answer) });
    case "signedOut":
      // The page's read finds the token refused too, and signs the visitor out (repairSession).
      return toDownloads(null);
    case "refused":
      return toDownloads(answer.reason);
    case "unavailable":
      return toDownloads("failed");
  }
}
