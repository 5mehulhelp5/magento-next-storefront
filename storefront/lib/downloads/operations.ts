import "server-only";

import { env } from "@/lib/config/env";
import { graphql } from "@/lib/graphql/gql";
import { magento } from "@/lib/magento/magento";
import type { StoreContext } from "@/lib/store/request";

import { samplePath } from "./request";
import type { SampleFile } from "./request";
import { toPurchasedDownload } from "./purchased";
import type { DownloadRefusal, PurchasedDownload } from "./types";

// Magento's sample files (D-145): a GET of Magento's own download controller with the origin
// secret, outside any cache. The answer's body is streamed to the browser as it arrives, so a file
// of any size passes without being held in memory (and Vercel's 4.5 MB limit on a response that is
// not streamed does not apply). The file is asked for uncompressed: `fetch` would decompress a
// compressed answer but report its compressed length, and a text, SVG or HTML sample is compressed by
// Varnish or nginx when asked. Magento's download controller is a frontend controller, which reads the
// store view from `___store`, not from the `Store` header GraphQL takes.

/** How long Magento may take to start answering; the body then streams without a limit. */
const TIMEOUT_MS = 10_000;

/** Magento's answer: the file, or why there is none. */
export type SampleAnswer =
  | {
      readonly kind: "file";
      readonly body: ReadableStream<Uint8Array>;
      readonly contentType: string;
      readonly contentLength: string | null;
      readonly contentDisposition: string | null;
    }
  | { readonly kind: "missing" }
  | { readonly kind: "unavailable" };

/**
 * Asks Magento for a sample file. Magento answers a sample it does not have (or one of a product
 * not for sale) with a redirect and a notice in its session, so anything but a 200 with a body is
 * `missing`; no answer, or a 5xx, is `unavailable`.
 */
export async function fetchSampleFile(
  store: StoreContext,
  sample: SampleFile,
): Promise<SampleAnswer> {
  const origin = env.magentoOrigin;
  if (!origin) return { kind: "unavailable" };
  const headers = new Headers({ "Accept-Encoding": "identity" });
  if (env.originSecret) headers.set("X-Origin-Secret", env.originSecret);
  const url = new URL(samplePath(sample), origin);
  url.searchParams.set("___store", store.code);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    // Manual: a redirect would carry the origin secret to wherever it points.
    response = await fetch(url, {
      headers,
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    return { kind: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
  if (response.status >= 500) {
    await response.body?.cancel();
    return { kind: "unavailable" };
  }
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    return { kind: "missing" };
  }
  return {
    kind: "file",
    body: response.body,
    contentType: response.headers.get("content-type") || "application/octet-stream",
    // A body Magento compressed all the same arrives decompressed: its length is not the one sent.
    contentLength: encoded(response.headers) ? null : response.headers.get("content-length"),
    contentDisposition: response.headers.get("content-disposition"),
  };
}

function encoded(headers: Headers): boolean {
  const encoding = headers.get("content-encoding")?.trim().toLowerCase();
  return Boolean(encoding) && encoding !== "identity";
}

// The customer's purchased downloads (spec 05 section 5, D-177): the list is
// `customerDownloadableProducts` with Shubo_Downloads' `title`, `link_title` and `link_hash`; a file
// is a POST to Shubo_Downloads' endpoint with the customer's token, never Magento's own
// `/downloadable/download/link/…`, which needs Magento's frontend session (D-146). Both outside any
// cache (spec 00 rule 1).

graphql(`
  fragment PurchasedDownloadFields on CustomerDownloadableProduct {
    order_increment_id
    date
    status
    remaining_downloads
    title
    link_title
    link_hash
  }
`);

const PURCHASED_DOWNLOADS_DOCUMENT = graphql(`
  query CustomerDownloads {
    customerDownloadableProducts {
      items {
        ...PurchasedDownloadFields
      }
    }
  }
`);

/** The customer's purchased links, newest order first (Magento gives them in no set order). */
export async function fetchPurchasedDownloads(
  store: StoreContext,
  token: string,
): Promise<PurchasedDownload[]> {
  const { data } = await magento(
    PURCHASED_DOWNLOADS_DOCUMENT,
    {},
    { store, method: "POST", token },
  );
  const items = (data.customerDownloadableProducts?.items ?? []).flatMap((item) => {
    const download = toPurchasedDownload(item);
    return download ? [download] : [];
  });
  return items.sort(
    (a, b) => (b.date ?? "").localeCompare(a.date ?? "") || b.order.localeCompare(a.order),
  );
}

/** Shubo_Downloads' endpoint, on Magento's host. */
export const PURCHASED_FILE_PATH = "/shubo-downloads/link/download";

/** Shubo_Downloads' answer: the file, a refusal, or a token it did not take. */
export type PurchasedFileAnswer =
  | {
      readonly kind: "file";
      readonly body: ReadableStream<Uint8Array>;
      readonly contentType: string;
      readonly contentLength: string | null;
      readonly contentDisposition: string | null;
    }
  | { readonly kind: "refused"; readonly reason: DownloadRefusal }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

const REFUSALS = new Set<string>(["pending", "expired", "unavailable"]);

/**
 * Asks Shubo_Downloads for the customer's purchased link, which Magento counts once the whole file
 * is sent. A POST with the token and the origin secret, uncompressed (as a sample, D-145), in the
 * store's view (`___store`), no redirect followed, ten seconds to the answer's headers; the body
 * then streams. 401 is a token Magento refused; 404 a link that is not this customer's; 403 a link
 * that cannot be downloaded now, its reason in `X-Shubo-Download-Refused`.
 */
export async function fetchPurchasedFile(
  store: StoreContext,
  token: string,
  key: string,
): Promise<PurchasedFileAnswer> {
  const origin = env.magentoOrigin;
  if (!origin) return { kind: "unavailable" };
  const headers = new Headers({
    "Accept-Encoding": "identity",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/x-www-form-urlencoded",
  });
  if (env.originSecret) headers.set("X-Origin-Secret", env.originSecret);
  const url = new URL(PURCHASED_FILE_PATH, origin);
  url.searchParams.set("___store", store.code);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: new URLSearchParams({ id: key }).toString(),
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    return { kind: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 200 && response.body) {
    return {
      kind: "file",
      body: response.body,
      contentType: response.headers.get("content-type") || "application/octet-stream",
      contentLength: encoded(response.headers) ? null : response.headers.get("content-length"),
      contentDisposition: response.headers.get("content-disposition"),
    };
  }
  await response.body?.cancel();
  if (response.status === 401) return { kind: "signedOut" };
  if (response.status === 404) return { kind: "refused", reason: "missing" };
  if (response.status === 403) {
    const reason = response.headers.get("x-shubo-download-refused") ?? "";
    return {
      kind: "refused",
      reason: REFUSALS.has(reason) ? (reason as DownloadRefusal) : "unavailable",
    };
  }
  return { kind: "unavailable" };
}
