#!/usr/bin/env node
// pnpm check:shell-tags [<build output folder>]   (default: .next)
//
// Counts the cache tags on each prerendered route's static shell after `next build`, and fails above
// Vercel's 128 tags per cached response (spec 01, section 4; #157). `pnpm check:rules` bounds each
// 'use cache: remote' entry on its own; a shell carries the tags of every entry rendered into it, so
// only the build output can count it.
//
// Where the count comes from: `next build` writes one `<route>.meta` per prerendered route under
// `<dist>/server/app/`, whose `headers["x-next-cache-tags"]` is the comma-separated list of the
// shell's tags. It is the header Next.js indexes an APP_PAGE entry by (the self-hosting guide,
// "Index entries by tag"). For partially static routes the prerender manifest's `initialHeaders`
// do not carry it, so the `.meta` files are read. The count is the number of distinct tags in the
// header, Next.js's own `_N_T_` path tags included, because the header is what the platform gets.
//
// The check also fails when a route kind of REQUIRED_ROUTES has no shell of a concrete URL (only its
// fallback shell, with `[param]` in the path, which carries no entity tags), so a build whose
// warm-up lists nothing cannot pass by checking nothing.
//
// And it fails when a concrete shell of a route kind of IN_PLACE_ROUTES does not hold its page's
// heading written in place: inside its `<main data-template>`, before any segment React writes out of
// place (`<div hidden id="S:…">`, shown only after its batched reveal, never without JavaScript).
// Those routes are blocking (`instant = false`, D-193), which turns off `next build`'s own check of
// their static shell (spec 00 rule 8's build half): a request-time read outside a boundary there
// would leave the shell empty and still build.
//
// `scripts/e2e.mjs` runs it on its own build (`.next-e2e`) right after `next build`, so CI's
// `test:e2e --origin=fixtures` checks the shells built from the fixture origin without a second
// build.

import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Vercel's limit per cached response; the same number as MAX_TAGS_PER_ENTRY in lib/cache/tag-names.ts
// (a unit test keeps them equal).
export const MAX_TAGS_PER_SHELL = 128;

// The route kinds that must have at least one shell of a concrete URL, by their source route (the
// app folder's page). The home page with CMS product blocks (P3-9) and CMS pages with product blocks
// stay under the same source routes; add a case here when a new page type gets a prerendered shell.
export const REQUIRED_ROUTES = {
  home: "/[store]/(shop)/page",
  category: "/[store]/(shop)/x-category/[uid]/page",
  product: "/[store]/(shop)/x-product/[urlKey]/page",
  search: "/[store]/(shop)/search/page",
  cms: "/[store]/(shop)/x-cms/[...identifier]/page",
  // app/global-not-found.tsx, prerendered whole with the shop's header, footer and menu (#232).
  notFound: "/_not-found/page",
};

// The route kinds whose frame is written in place in the static shell (#553, D-193), with their
// page's `data-template`.
export const IN_PLACE_ROUTES = { category: "category", product: "product" };

const TAGS_HEADER = "x-next-cache-tags";
const SOFT_TAG = "_N_T_";

function metaFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return metaFiles(full);
    return entry.isFile() && entry.name.endsWith(".meta") ? [full] : [];
  });
}

// The page a shell was rendered from: the `.meta`'s route-cache owner, or else the leaf `_N_T_` tag
// of the app folder (`_N_T_/[store]/(shop)/page`), which Next.js adds to every page's tags.
function sourceRoute(meta, tags) {
  const owner = meta.routeCache?.owner?.sourceRoute;
  if (typeof owner === "string") return owner;
  const leaf = tags.find((tag) => tag.startsWith(`${SOFT_TAG}/`) && /\/(page|route)$/.test(tag));
  return leaf ? leaf.slice(SOFT_TAG.length) : null;
}

/**
 * Reads every prerendered shell of a build output folder.
 * @param {string} distDir the build output folder (`.next`, `.next-e2e`)
 * @returns {{ shells: { path: string, file: string, sourceRoute: string | null, tags: string[] }[], errors: string[] }}
 */
export function readShells(distDir) {
  const root = path.join(distDir, "server", "app");
  const errors = [];
  if (!statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    return { shells: [], errors: [`${root} does not exist; run next build first`] };
  }
  const shells = [];
  for (const file of metaFiles(root).sort()) {
    const rel = path.relative(root, file).split(path.sep).join("/");
    let meta;
    try {
      meta = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      errors.push(`${rel}: not readable as JSON (${error.message})`);
      continue;
    }
    const header = meta?.headers?.[TAGS_HEADER];
    if (header === undefined) continue;
    if (typeof header !== "string") {
      errors.push(`${rel}: ${TAGS_HEADER} is not a string`);
      continue;
    }
    const tags = [...new Set(header.split(",").filter(Boolean))];
    shells.push({
      path: `/${rel.replace(/\.meta$/, "")}`,
      file,
      sourceRoute: sourceRoute(meta, tags),
      tags,
    });
  }
  return { shells, errors };
}

/**
 * Whether a shell's HTML holds its page's heading written in place: an `<h1` after its
 * `<main data-template="…">` and before the first out-of-place segment.
 * @param {string} html
 * @param {string} template
 */
export function headingInPlace(html, template) {
  const main = html.indexOf(`<main data-template="${template}"`);
  if (main < 0) return false;
  const hidden = html.indexOf('<div hidden id="S:');
  const heading = html.indexOf("<h1", main);
  return heading >= 0 && (hidden < 0 || heading < hidden);
}

/**
 * Checks the shells against the limit and the required route kinds.
 * @param {ReturnType<typeof readShells>["shells"]} shells
 * @param {{ limit?: number, required?: Record<string, string>, inPlace?: Record<string, string> }} [options]
 * @returns {string[]} the failures, empty when the build passes
 */
export function checkShells(
  shells,
  { limit = MAX_TAGS_PER_SHELL, required = REQUIRED_ROUTES, inPlace = IN_PLACE_ROUTES } = {},
) {
  const errors = [];
  for (const shell of shells) {
    if (shell.tags.length > limit) {
      errors.push(
        `${shell.path} (${shell.sourceRoute ?? "unknown route"}): ${shell.tags.length} cache tags on its static shell, above ${limit}`,
      );
    }
  }
  for (const [kind, route] of Object.entries(required)) {
    const concrete = shells.some(
      (shell) => shell.sourceRoute === route && !shell.path.includes("["),
    );
    if (!concrete)
      errors.push(`no prerendered shell of a ${kind} page (${route}) in the build output`);
  }
  for (const [kind, template] of Object.entries(inPlace)) {
    const route = required[kind];
    for (const shell of shells) {
      if (shell.sourceRoute !== route || shell.path.includes("[")) continue;
      const file = shell.file.replace(/\.meta$/, ".html");
      const html = statSync(file, { throwIfNoEntry: false })?.isFile()
        ? readFileSync(file, "utf8")
        : "";
      if (!headingInPlace(html, template))
        errors.push(
          `${shell.path} (${route}): its static shell does not hold the ${kind} heading in place (D-193)`,
        );
    }
  }
  return errors;
}

/** One line per source route: how many shells, the largest count and where. */
export function summarize(shells) {
  const byRoute = new Map();
  for (const shell of shells) {
    const key = shell.sourceRoute ?? "unknown route";
    const entry = byRoute.get(key) ?? { count: 0, largest: shell };
    entry.count += 1;
    if (shell.tags.length > entry.largest.tags.length) entry.largest = shell;
    byRoute.set(key, entry);
  }
  return [...byRoute.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([route, { count, largest }]) =>
        `  ${route}: ${count} shell(s), at most ${largest.tags.length} tags (${largest.path})`,
    );
}

/**
 * Reads and checks a build output folder and prints the result.
 * @returns {boolean} whether it passed
 */
export function checkShellTags(distDir) {
  const { shells, errors } = readShells(distDir);
  errors.push(...checkShells(shells));
  console.log(`static-shell cache tags (${path.basename(distDir)}, limit ${MAX_TAGS_PER_SHELL}):`);
  for (const line of summarize(shells)) console.log(line);
  for (const error of errors) console.error(`shell tags: ${error}`);
  return errors.length === 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const distDir = path.resolve(app, process.argv[2] ?? ".next");
  process.exit(checkShellTags(distDir) ? 0 : 1);
}
