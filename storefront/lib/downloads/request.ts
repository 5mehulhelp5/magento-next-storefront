// The paths of Magento's sample files (spec 03 section 4.1, spec 09 section 4; D-145): a
// downloadable product's sample, `/downloadable/download/sample/sample_id/<id>/`, and a link's
// sample, `/downloadable/download/linkSample/link_id/<id>/`. Magento builds them on the store's
// base URL, the storefront's host, so the storefront answers them, streaming Magento's file
// (`app/[store]/(shop)/downloadable/download/[...link]/route.ts`). Shared with `proxy.ts`, so it
// imports nothing from React or Next.js.

export const DOWNLOAD_PREFIX = "/downloadable/download/";

/** A sample file: Magento's kind of sample and its ID (an unsigned int column). */
export type SampleFile = { readonly kind: "sample" | "linkSample"; readonly id: number };

const SAMPLE_PATH =
  /^\/downloadable\/download\/(?:(sample)\/sample_id|(linkSample)\/link_id)\/([1-9]\d{0,9})\/?$/;

/** The highest ID Magento's columns hold. */
const MAX_ID = 4_294_967_295;

/** The sample a path names, or null for anything else (a purchased link's path included). */
export function parseSamplePath(path: string): SampleFile | null {
  const match = SAMPLE_PATH.exec(path);
  if (!match) return null;
  const id = Number(match[3]);
  if (id > MAX_ID) return null;
  return { kind: match[1] ? "sample" : "linkSample", id };
}

/** The sample's path as Magento builds it, with its trailing slash. */
export function samplePath(sample: SampleFile): string {
  return sample.kind === "sample"
    ? `${DOWNLOAD_PREFIX}sample/sample_id/${sample.id}/`
    : `${DOWNLOAD_PREFIX}linkSample/link_id/${sample.id}/`;
}

/**
 * The storefront path of a sample URL Magento answered (on whichever host its base URL names), or
 * null when it is not a sample's.
 */
export function sampleUrlPath(url: string | null | undefined): string | null {
  if (!url) return null;
  let pathname: string;
  try {
    pathname = new URL(url, "http://storefront.invalid").pathname;
  } catch {
    return null;
  }
  const sample = parseSamplePath(pathname);
  return sample ? samplePath(sample) : null;
}

/** Where the account's purchased files are downloaded (D-177): `/account/downloads/file/<key>`. */
export const PURCHASED_FILE_PREFIX = "/account/downloads/file/";

/**
 * A purchased link's key, Magento's `link_hash`: `strtr(base64_encode(…), '+/=', '-_,')`, so
 * letters of both cases, digits, `-`, `_` and `,`, at most 255 long (its column).
 */
export const PURCHASED_KEY = /^[A-Za-z0-9_,-]{1,255}$/;

/**
 * The key of a purchased-file path, or null for any other path. The key is case-sensitive, so the
 * proxy passes this path on as it is, never case-folded (D-177); a comma may come percent-encoded.
 */
export function purchasedFileKey(pathname: string): string | null {
  if (!pathname.startsWith(PURCHASED_FILE_PREFIX)) return null;
  const key = pathname.slice(PURCHASED_FILE_PREFIX.length).replace(/%2C/gi, ",");
  return PURCHASED_KEY.test(key) ? key : null;
}
