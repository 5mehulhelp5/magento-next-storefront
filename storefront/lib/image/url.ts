// Image URLs for the resizer on the Magento host (spec 03, section 7). Pure and environment-free:
// the image loader runs in the browser too, and the HTML sanitiser (spec 04, section 9) calls
// imageUrl on the server, where loader.ts, a 'use client' module, cannot be called.

/** The width ladder. `edge` resizes to these widths only (magento/docker/edge/default.conf). */
export const IMAGE_WIDTHS = [160, 320, 640, 960, 1280, 1920] as const;

export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

/** The smallest of `images.deviceSizes`: next/image's widths for `sizes` start from a share of it. */
const SMALLEST_DEVICE_SIZE = 640;

/**
 * The ladder as next.config's `images.deviceSizes` and `images.imageSizes` (the steps below the
 * smallest device size, as next/image expects). The one list: next.config passes it to next/image,
 * and the shop's Image reads it directly (`lib/image/props.ts`, D-110).
 */
export const IMAGE_CONFIG_SIZES = {
  deviceSizes: IMAGE_WIDTHS.filter((width) => width >= SMALLEST_DEVICE_SIZE),
  imageSizes: IMAGE_WIDTHS.filter((width) => width < SMALLEST_DEVICE_SIZE),
} as const;

/** The one quality; `edge` fixes it, so it is not part of the URL. */
export const IMAGE_QUALITY = 75;

const LARGEST: ImageWidth = IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1];

// Magento's GraphQL returns product images as copies in its image cache,
// /media/catalog/product/cache/<32 hex>/<path>; the resizer reads the original at <path>.
const PRODUCT_CACHE = /^catalog\/product\/cache\/[0-9a-f]{32}\//;

// What edge's /img/ location accepts (magento/docker/edge/default.conf; keep the two the same): the
// public media folders, image extensions, and characters that need no escaping. Anything else is
// served as the original (spec 03, section 7, option 3) rather than answered 400 by edge.
const RESIZABLE = /^(?:catalog|wysiwyg|attribute)\/[A-Za-z0-9_./-]+\.(?:jpe?g|png|gif|webp)$/i;

/** The ladder width at or above `width`; the largest step for anything wider. */
export function ladderWidth(width: number): ImageWidth {
  return IMAGE_WIDTHS.find((step) => step >= width) ?? LARGEST;
}

function resizablePath(src: string): { origin: string; path: string } | null {
  if (!src.startsWith("https://") && !src.startsWith("http://")) return null;
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return null;
  }
  if (!url.pathname.startsWith("/media/")) return null;
  const path = url.pathname.slice("/media/".length).replace(PRODUCT_CACHE, "catalog/product/");
  return RESIZABLE.test(path) ? { origin: url.origin, path } : null;
}

/**
 * The resized URL of a Magento media image the resizer accepts:
 * `<origin>/img/<ladder width>/<path under /media/>` on the image's own host, without its query
 * string. Any other `src` (another media folder or format, a file name with escaped characters, a
 * file in `public/`, a static asset, a data URL) is returned unchanged.
 */
export function imageUrl(src: string, width: number): string {
  const resizable = resizablePath(src);
  if (resizable === null) return src;
  return `${resizable.origin}/img/${ladderWidth(width)}/${resizable.path}`;
}

/**
 * Whether two Magento image URLs name the same file: the same original under `/media/`, whatever
 * copy in Magento's image cache each points at (a product's image roles can carry different cache
 * hashes for one file). Any other URL is compared as it is.
 */
export function sameImageFile(a: string, b: string): boolean {
  return imageUrl(a, LARGEST) === imageUrl(b, LARGEST);
}
