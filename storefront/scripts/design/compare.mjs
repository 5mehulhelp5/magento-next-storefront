// Comparing a storefront region with its board (spec 11, sections 5.1, 5.2 and 6).

import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

import { colourDistance, formatOklab } from "./colour.mjs";
import { COLOUR_PROPERTIES } from "./extract.mjs";

/** The tolerances of spec 11 section 6; `maxRegionDiffRatio` is the measured one (DS-5). */
export const TOLERANCE = {
  boxPx: 1,
  colour: 0.004,
  pixelThreshold: 0.1,
  maxRegionDiffRatio: 0.001,
};

/**
 * The text properties: a replaced element (an image or a video) draws no text, so on an image slot
 * they say nothing (spec 11, section 6). The shop's `<img>` is `color: transparent`, as next/image's is, so a broken image's alt text never
 * shows (#337); the board's slot inherits the ink.
 */
const TEXT_PROPERTIES = new Set([
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStretch",
  "lineHeight",
  "letterSpacing",
  "color",
]);
const REPLACED_TAGS = new Set(["img", "video"]);

const BOX_FIELDS = [
  ["width", "width"],
  ["height", "height"],
  ["x", "x"],
  ["y", "y"],
];

function formatValue(property, value) {
  if (value === undefined) return "none";
  if (COLOUR_PROPERTIES.has(property)) return formatOklab(value);
  return String(value);
}

function stylesDiffer(property, board, page, tolerance) {
  if (board === undefined || page === undefined) return board !== page;
  if (COLOUR_PROPERTIES.has(property)) return colourDistance(board, page) > tolerance.colour;
  return board !== page;
}

/**
 * Board elements matched to page elements by key (role and accessible name, with occurrence), or by
 * the manifest's `pairs`. Returns one message per departure, naming the element and the property:
 * `button "Search" height 36 → 40`.
 *
 * - `pairs`: `{ board, page }` keys that belong together where role or name differ.
 * - `extra`: `{ page, reason }` page elements the board does not draw (a skip link).
 * - `waived`: `{ element, property?, reason }`; without `property` the element is not compared.
 * - `stats`: an object that receives the largest box and colour differences seen (for calibration).
 */
/**
 * The vertical shift (px) that puts a page region on its board region's sub-pixel phase (a
 * region's `alignSubpixel`): the fraction of the board's top less the page's, wrapped into
 * [-0.5, 0.5) so the region never moves by more than half a pixel. Both tops are in their own
 * page's coordinates, where a screenshot's pixel grid starts at a whole pixel.
 */
export function subpixelShift(boardY, pageY) {
  const fraction = (value) => value - Math.floor(value);
  const shift = fraction(boardY) - fraction(pageY);
  const wrapped = shift >= 0.5 ? shift - 1 : shift < -0.5 ? shift + 1 : shift;
  return Math.round(wrapped * 1000) / 1000;
}

export function compareLayout(boardLayout, pageLayout, options = {}) {
  const tolerance = { ...TOLERANCE, ...options.tolerance };
  const pairs = options.pairs ?? [];
  // An `extra` key ending in `*` names every page key that starts with the rest (a list's items,
  // whose names are their data).
  const extraKeys = (options.extra ?? []).map((item) => item.page);
  const extra = new Set(extraKeys.filter((key) => !key.endsWith("*")));
  const extraPrefixes = extraKeys.filter((key) => key.endsWith("*")).map((key) => key.slice(0, -1));
  const isExtra = (key) => extra.has(key) || extraPrefixes.some((prefix) => key.startsWith(prefix));
  const waived = options.waived ?? [];
  const isWaived = (key, property) =>
    waived.some(
      (item) => item.element === key && (item.property === undefined || item.property === property),
    );
  const pageByKey = new Map(pageLayout.elements.map((element) => [element.key, element]));
  const pagedTo = new Map(pairs.map((pair) => [pair.board, pair.page]));
  const used = new Set();
  const failures = [];
  const stats = options.stats ?? {};
  stats.maxBoxPx = 0;
  stats.maxColour = 0;

  for (const board of boardLayout.elements) {
    const pageKey = pagedTo.get(board.key) ?? board.key;
    // A waived element is compared on neither side: its page counterpart is not "not on the board".
    if (isWaived(board.key)) {
      used.add(pageKey);
      continue;
    }
    const page = pageByKey.get(pageKey);
    if (!page) {
      failures.push(`${board.key} missing from the page`);
      continue;
    }
    used.add(pageKey);
    for (const [field, label] of BOX_FIELDS) {
      const delta = Math.abs(board.box[field] - page.box[field]);
      stats.maxBoxPx = Math.max(stats.maxBoxPx, delta);
      if (delta > tolerance.boxPx && !isWaived(board.key, label)) {
        failures.push(`${board.key} ${label} ${board.box[field]} → ${page.box[field]}`);
      }
    }
    const properties = new Set([...Object.keys(board.styles), ...Object.keys(page.styles)]);
    // Only an image or video on the page against an image slot (or an image) on the board: a pair
    // that is not one keeps every check, so a misaligned pair still fails on its text.
    const replaced =
      REPLACED_TAGS.has(page.tag) && (board.role === "slot" || REPLACED_TAGS.has(board.tag));
    for (const property of properties) {
      const value = board.styles[property];
      if (isWaived(board.key, property)) continue;
      if (replaced && TEXT_PROPERTIES.has(property)) continue;
      if (
        COLOUR_PROPERTIES.has(property) &&
        value !== undefined &&
        page.styles[property] !== undefined
      ) {
        stats.maxColour = Math.max(stats.maxColour, colourDistance(value, page.styles[property]));
      }
      if (stylesDiffer(property, value, page.styles[property], tolerance)) {
        failures.push(
          `${board.key} ${property} ${formatValue(property, value)} → ${formatValue(property, page.styles[property])}`,
        );
      }
    }
  }
  for (const page of pageLayout.elements) {
    if (used.has(page.key) || isExtra(page.key)) continue;
    failures.push(`${page.key} not on the board`);
  }
  return failures;
}

/** A PNG buffer padded to `width × height` with transparent pixels. */
function padded(png, width, height) {
  if (png.width === width && png.height === height) return png.data;
  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < png.height; y++) {
    png.data.copy(out, y * width * 4, y * png.width * 4, (y + 1) * png.width * 4);
  }
  return out;
}

/**
 * pixelmatch on two crops (spec 11 section 5.1): sizes within the box tolerance, the smaller padded.
 * Returns the count and ratio of differing pixels and the diff image (PNG buffer).
 */
export function compareImages(referenceBuffer, actualBuffer, options = {}) {
  const tolerance = { ...TOLERANCE, ...options.tolerance };
  const reference = PNG.sync.read(referenceBuffer);
  const actual = PNG.sync.read(actualBuffer);
  const sizeDelta = Math.max(
    Math.abs(reference.width - actual.width),
    Math.abs(reference.height - actual.height),
  );
  const width = Math.max(reference.width, actual.width);
  const height = Math.max(reference.height, actual.height);
  const diff = new PNG({ width, height });
  const different = pixelmatch(
    padded(reference, width, height),
    padded(actual, width, height),
    diff.data,
    width,
    height,
    { threshold: tolerance.pixelThreshold, includeAA: false },
  );
  const ratio = different / (width * height);
  return {
    sizeOk: sizeDelta <= tolerance.boxPx,
    size: { reference: [reference.width, reference.height], actual: [actual.width, actual.height] },
    different,
    ratio,
    pass: sizeDelta <= tolerance.boxPx && ratio <= tolerance.maxRegionDiffRatio,
    diff: PNG.sync.write(diff),
  };
}

/**
 * Where a visual comparison's differing pixels are, for a failure message a log can carry (a cloud
 * session cannot download the diff image, #497): the box of all of them and of each cluster
 * (pixels within `gap` px of each other), largest first, in the region's coordinates. Reads
 * pixelmatch's diff image, whose differing pixels are pure red. A diagnostic only: it decides
 * nothing.
 */
export function diffClusters(diffBuffer, { gap = 3, limit = 6 } = {}) {
  const diff = PNG.sync.read(diffBuffer);
  const { width, height, data } = diff;
  const red = new Uint8Array(width * height);
  let total = 0;
  for (let index = 0; index < width * height; index++) {
    const at = index * 4;
    if (data[at] === 255 && data[at + 1] === 0 && data[at + 2] === 0) {
      red[index] = 1;
      total++;
    }
  }
  const seen = new Uint8Array(width * height);
  const clusters = [];
  for (let start = 0; start < width * height; start++) {
    if (!red[start] || seen[start]) continue;
    seen[start] = 1;
    const queue = [start];
    let [left, top, right, bottom, count] = [width, height, -1, -1, 0];
    while (queue.length > 0) {
      const index = queue.pop();
      const x = index % width;
      const y = (index - x) / width;
      count++;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      for (let ny = Math.max(0, y - gap); ny <= Math.min(height - 1, y + gap); ny++) {
        for (let nx = Math.max(0, x - gap); nx <= Math.min(width - 1, x + gap); nx++) {
          const next = ny * width + nx;
          if (red[next] && !seen[next]) {
            seen[next] = 1;
            queue.push(next);
          }
        }
      }
    }
    clusters.push({ x: left, y: top, width: right - left + 1, height: bottom - top + 1, count });
  }
  clusters.sort((a, b) => b.count - a.count);
  const all = clusters.length
    ? {
        x: Math.min(...clusters.map((c) => c.x)),
        y: Math.min(...clusters.map((c) => c.y)),
        width:
          Math.max(...clusters.map((c) => c.x + c.width)) - Math.min(...clusters.map((c) => c.x)),
        height:
          Math.max(...clusters.map((c) => c.y + c.height)) - Math.min(...clusters.map((c) => c.y)),
      }
    : null;
  return {
    total,
    all,
    clusters: clusters.slice(0, limit),
    more: Math.max(0, clusters.length - limit),
  };
}
