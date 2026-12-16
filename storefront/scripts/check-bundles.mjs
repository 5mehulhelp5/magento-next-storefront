#!/usr/bin/env node
// pnpm check:bundles [<build output folder>]   (default: .next)
//
// After `next build`, fails when a browser chunk of any route outside the `(editor)` route group
// holds Puck's editor code or its stylesheet (spec 04, section 6 and check 10; P0-6 S2 and S4). The
// shop renders block trees with Puck's server `<Render>`, which sends nothing to the browser, so no
// shop chunk has a reason to contain Puck.
//
// It also fails when such a chunk holds text of a message catalogue (spec 03, section 8; D-129;
// #386): client components get the client namespaces of the store's own catalogue from the root
// layout, in its RSC payload, so no shop chunk has a reason to hold any catalogue's text: not the
// editor's messages, not another locale's, not the store's own. The one exception is the global
// error page's own English copies (app/global-error.tsx, #375), allowed by their text.
//
// Where the chunks come from: `next build` writes a `<route>_client-reference-manifest.js` per app
// route under `<dist>/server/app/`, listing the route's entry JS and CSS files and the chunks of its
// client components. Each of those files is read, and so is every chunk a read file names (lazy
// chunks of `import()`, which no manifest lists), until no new file turns up. `build-manifest.json`'s
// `rootMainFiles` (the runtime every page loads) count for every route.
//
// What counts as Puck: names from its CSS modules (`_PuckLayout…`, `_PuckCanvas…`), which its JS
// keeps as strings and its stylesheet as class names, its custom properties (`--_puck…`) and its
// canvas layer (`puck-tokens`). The markers are checked against the editor page's own chunks: if
// they are not found there, the check fails, so a Puck upgrade that renames them cannot make it pass
// by finding nothing.
//
// What counts as catalogue text: every message of every `messages/<locale>.ts` long enough not to
// turn up by chance (`isMarker`), searched for as written and as a minifier may escape it (`\"`,
// `\uXXXX`), so a catalogue in another script (Georgian) is seen too. A catalogue file that does not
// parse, holds no exported object literal or gives no marker fails the check rather than dropping
// out of it. The editor's messages are the positive control: the editor route's chunks must hold at
// least one of them. The global error page's copies (the string literals of its `TEXT`) are allowed.

// And it fails when the listing's controls are built twice (#553, D-193). Turbopack builds one chunk
// per set of client modules an entry needs, so the category layout, whose set differed from the
// listing views' by one module, got its own copy of all the shared ones, apart from search's. A cold
// load of a category page, or of a page that fully prefetches one, then downloaded about 6.3 KB more
// script (measured on #603; the bundle stats list one copy per route, a different one for search).
// So the listing routes (`LISTING_ROUTES`) must each load the module that exports `FilterDrawer`
// from exactly one chunk, the same one for all, by their first-load chunks in
// `diagnostics/route-bundle-stats.json`. None found fails too, so a change in Turbopack's output
// that hides the marker cannot pass by finding nothing.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import { parseSync } from "oxc-parser";

export const PUCK_MARKERS = /_Puck(?:Layout|Canvas|Header|Fields)|--_puck|puck-tokens/;

export const EDITOR_ROUTE = "/[store]/(editor)/editor/[type]/[id]/page";

// Turbopack's registration of a module's exports: the listing's controls, which must be built once.
export const LISTING_CONTROLS_MARKER = 'e.s(["FilterDrawer"';
// The routes that load the listing's controls, as `route-bundle-stats.json` names them.
export const LISTING_ROUTES = [
  "/[store]/x-category/[uid]",
  "/[store]/x-category/[uid]/refine",
  "/[store]/search",
];

/**
 * The chunks holding the listing's controls on each listing route's first load, or the problem.
 * @returns {{ byRoute: Map<string, string[]> } | { problem: string }}
 */
export function listingControlChunks(distDir, read) {
  const stats = path.join(distDir, "diagnostics", "route-bundle-stats.json");
  if (!existsSync(stats)) return { problem: `${stats} does not exist: next build writes it` };
  const routes = JSON.parse(readFileSync(stats, "utf8"));
  const byRoute = new Map();
  for (const route of LISTING_ROUTES) {
    const entry = routes.find((candidate) => candidate.route === route);
    if (!entry) return { problem: `no bundle stats for the listing route ${route}` };
    // Paths are written under the build folder's own name (`.next-e2e/static/…`).
    const chunks = entry.firstLoadChunkPaths
      .map((chunk) => chunk.split("/").slice(1).join("/"))
      .filter((chunk) => (read(chunk) ?? "").includes(LISTING_CONTROLS_MARKER));
    byRoute.set(route, chunks);
  }
  return { byRoute };
}

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const CHUNK_REFERENCE = /static\/chunks\/[\w.~%/-]+\.(?:js|css)/g;

/** The namespace whose messages only the editor may load: the positive control. */
export const EDITOR_NAMESPACE = "editor";

const NON_ASCII = /[\u0080-\uffff]/;

/**
 * Whether a message is long enough not to turn up in a chunk by chance: 16 characters with a space
 * in them, or 8 with a character outside ASCII (a script without spaces between words).
 */
export function isMarker(text) {
  if ([...text].some((c) => c.charCodeAt(0) < 0x20)) return false;
  if (NON_ASCII.test(text)) return [...text].length >= 8;
  return text.length >= 16 && text.includes(" ");
}

const escapeNonAscii = (text, hex) =>
  text.replace(
    /[\u0080-\uffff]/g,
    (c) => `\\u${hex(c.charCodeAt(0).toString(16).padStart(4, "0"))}`,
  );

/** The ways a minifier may write a message inside a string literal of a chunk. */
export function markerForms(text) {
  const quoted = text.replace(/[\\"]/g, (c) => `\\${c}`);
  const single = text.replace(/[\\']/g, (c) => `\\${c}`);
  const forms = new Set([text, quoted, single]);
  for (const form of [text, quoted, single]) {
    forms.add(escapeNonAscii(form, (h) => h));
    forms.add(escapeNonAscii(form, (h) => h.toUpperCase()));
  }
  return [...forms];
}

function propertyKey(property) {
  if (property.computed) return null;
  if (property.key.type === "Identifier") return property.key.name;
  return typeof property.key.value === "string" ? property.key.value : null;
}

function leaves(node, prefix, out) {
  for (const property of node.properties ?? []) {
    if (property.type !== "Property") continue;
    const key = propertyKey(property);
    if (key === null) continue;
    const value = property.value;
    if (value.type === "ObjectExpression") leaves(value, `${prefix}${key}.`, out);
    else if (value.type === "Literal" && typeof value.value === "string") {
      out.push([`${prefix}${key}`, value.value]);
    } else if (value.type === "TemplateLiteral" && value.expressions.length === 0) {
      out.push([`${prefix}${key}`, value.quasis.map((q) => q.value.cooked).join("")]);
    }
  }
  return out;
}

function parse(file) {
  const { program, errors } = parseSync(file, readFileSync(file, "utf8"), { astType: "ts" });
  if (errors.length > 0) {
    throw new Error(`${file} does not parse: ${errors.map((e) => e.message).join("; ")}`);
  }
  return program;
}

function unwrap(init) {
  let node = init;
  while (node && (node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression")) {
    node = node.expression;
  }
  return node;
}

/**
 * The messages of a catalogue file: [locale, [key, text][]] per exported object literal. Throws when
 * the file does not parse or exports no object literal, so the check fails rather than missing it.
 */
export function readCatalogue(file) {
  const program = parse(file);
  const catalogues = [];
  for (const statement of program.body) {
    const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : null;
    for (const declarator of declaration?.declarations ?? []) {
      const init = unwrap(declarator.init);
      if (init?.type === "ObjectExpression" && declarator.id.type === "Identifier") {
        catalogues.push([declarator.id.name, leaves(init, "", [])]);
      }
    }
  }
  if (catalogues.length === 0) {
    throw new Error(
      `${file} exports no object literal: write the catalogue as one, so it is checked`,
    );
  }
  return catalogues;
}

/** The global error page's own copies: the string literals of its `TEXT` object. */
export function globalErrorCopies(file) {
  if (!existsSync(file)) return new Set();
  const copies = new Set();
  for (const statement of parse(file).body) {
    const declaration = statement.type === "VariableDeclaration" ? statement : null;
    for (const declarator of declaration?.declarations ?? []) {
      const init = unwrap(declarator.init);
      if (declarator.id.name === "TEXT" && init?.type === "ObjectExpression") {
        for (const [, text] of leaves(init, "", [])) copies.add(text);
      }
    }
  }
  return copies;
}

/**
 * The catalogue text to look for in a build of the app at `appDir`: `shop` maps each marker to the
 * message it comes from (`en:cart.empty`), every catalogue in `messages/` but the global error
 * page's copies; `editor` lists the markers of English's editor namespace. Throws when `messages/`
 * holds no catalogue, or a catalogue gives no marker.
 */
export function messageMarkers(appDir) {
  const dir = path.join(appDir, "messages");
  const allowed = globalErrorCopies(path.join(appDir, "app/global-error.tsx"));
  const shop = new Map();
  const editor = [];
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /\.(?:ts|mts|js)$/.test(f)) : [];
  if (files.length === 0) throw new Error(`no message catalogue in ${dir}`);
  for (const file of files.sort()) {
    for (const [locale, messages] of readCatalogue(path.join(dir, file))) {
      const markers = messages.filter(([, text]) => isMarker(text));
      if (markers.length === 0) throw new Error(`${file}: the catalogue ${locale} gives no marker`);
      for (const [key, text] of markers) {
        if (locale === "en" && key.startsWith(`${EDITOR_NAMESPACE}.`)) editor.push(text);
        if (allowed.has(text) || shop.has(text)) continue;
        shop.set(text, `${locale}:${key}`);
      }
    }
  }
  return { shop, editor };
}

function manifestFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return manifestFiles(full);
    return entry.isFile() && entry.name.endsWith("_client-reference-manifest.js") ? [full] : [];
  });
}

/** Every route's manifest: route → the chunk files it names, relative to `<dist>`. */
export function readRoutes(distDir) {
  const routes = new Map();
  for (const file of manifestFiles(path.join(distDir, "server/app"))) {
    // The manifest is a script that assigns `globalThis.__RSC_MANIFEST[route]`.
    const sandbox = { self: {}, globalThis: {} };
    sandbox.self = sandbox.globalThis;
    vm.runInNewContext(readFileSync(file, "utf8"), sandbox);
    for (const [route, manifest] of Object.entries(sandbox.globalThis.__RSC_MANIFEST ?? {})) {
      const files = new Set();
      for (const list of Object.values(manifest.entryJSFiles ?? {})) {
        for (const chunk of list) files.add(chunk);
      }
      for (const list of Object.values(manifest.entryCSSFiles ?? {})) {
        for (const css of list) files.add(typeof css === "string" ? css : css.path);
      }
      for (const client of Object.values(manifest.clientModules ?? {})) {
        for (const chunk of client.chunks ?? []) files.add(chunk.replace(/^\/_next\//, ""));
      }
      routes.set(route, files);
    }
  }
  return routes;
}

/** The files a route's browser loads or may load: its manifest's, the runtime's, and what they name. */
function reachable(distDir, start, read) {
  const seen = new Set();
  const queue = [...start];
  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const text = read(file);
    if (text === null) continue;
    for (const match of text.matchAll(CHUNK_REFERENCE)) queue.push(match[0]);
  }
  return seen;
}

/**
 * Problems found in a build: shop routes whose browser files hold Puck or catalogue text, or no Puck
 * or no editor message in the editor's (the markers' positive controls). Empty when the build
 * passes. `markers` defaults to this app's catalogues.
 */
export function checkBundles(distDir, given) {
  let markers = given;
  if (markers === undefined) {
    try {
      markers = messageMarkers(APP);
    } catch (error) {
      return [`the message catalogues cannot be read: ${error.message}`];
    }
  }
  const routes = readRoutes(distDir);
  if (routes.size === 0) return [`${distDir}: no client reference manifests; run next build first`];
  const buildManifest = path.join(distDir, "build-manifest.json");
  const runtime = existsSync(buildManifest)
    ? (JSON.parse(readFileSync(buildManifest, "utf8")).rootMainFiles ?? [])
    : [];
  const cache = new Map();
  const read = (file) => {
    if (!cache.has(file)) {
      const full = path.join(distDir, file);
      cache.set(file, existsSync(full) ? readFileSync(full, "utf8") : null);
    }
    return cache.get(file);
  };
  const puck = (file) => PUCK_MARKERS.test(read(file) ?? "");
  const shopForms = [...markers.shop].map(([text, label]) => [markerForms(text), label]);
  const editorForms = markers.editor.flatMap(markerForms);
  const found = new Map();
  /** The catalogue messages a JS file holds, by the message they come from. */
  const messagesIn = (file) => {
    if (!found.has(file)) {
      const text = file.endsWith(".js") ? (read(file) ?? "") : "";
      found.set(
        file,
        shopForms
          .filter(([forms]) => forms.some((form) => text.includes(form)))
          .map(([, label]) => label),
      );
    }
    return found.get(file);
  };
  const holdsEditorText = (file) =>
    file.endsWith(".js") && editorForms.some((form) => (read(file) ?? "").includes(form));

  const problems = [];
  const editor = routes.get(EDITOR_ROUTE);
  if (!editor) {
    problems.push(`no manifest for the editor route ${EDITOR_ROUTE}`);
  } else if (![...reachable(distDir, [...editor, ...runtime], read)].some(puck)) {
    problems.push(
      `the editor route's chunks hold no Puck marker (${PUCK_MARKERS}): update the markers`,
    );
  }
  if (editor) {
    if (markers.editor.length === 0) {
      problems.push(`no ${EDITOR_NAMESPACE} message is long enough to be a marker`);
    } else if (![...reachable(distDir, [...editor, ...runtime], read)].some(holdsEditorText)) {
      problems.push(
        `the editor route's chunks hold none of the ${EDITOR_NAMESPACE} messages: update the markers`,
      );
    }
  }
  const listing = listingControlChunks(distDir, read);
  if ("problem" in listing) {
    problems.push(listing.problem);
  } else {
    for (const [route, chunks] of listing.byRoute) {
      if (chunks.length !== 1) {
        problems.push(
          `${route} loads the listing's controls (${LISTING_CONTROLS_MARKER}) from ${chunks.length} chunks${chunks.length ? `: ${chunks.join(", ")}` : ": update the marker"}`,
        );
      }
    }
    const shared = new Set([...listing.byRoute.values()].flat());
    if (shared.size > 1) {
      const where = [...listing.byRoute].map(([route, chunks]) => `${route}: ${chunks.join(", ")}`);
      problems.push(
        `the listing's controls are built ${shared.size} times (${where.join("; ")}): a route's client modules differ from the others' by one, so Turbopack gave it its own copy (D-193)`,
      );
    }
  }
  for (const [route, files] of routes) {
    if (route.startsWith("/[store]/(editor)/")) continue;
    const loaded = [...reachable(distDir, [...files, ...runtime], read)].sort();
    const withPuck = loaded.filter(puck);
    if (withPuck.length > 0) problems.push(`${route} loads Puck in ${withPuck.join(", ")}`);
    const withText = loaded.filter((file) => messagesIn(file).length > 0);
    if (withText.length > 0) {
      const labels = [...new Set(withText.flatMap(messagesIn))].sort();
      const named = labels.slice(0, 3).join(", ");
      const more = labels.length > 3 ? ` and ${labels.length - 3} more` : "";
      problems.push(`${route} loads catalogue text (${named}${more}) in ${withText.join(", ")}`);
    }
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const distDir = path.resolve(APP, process.argv[2] ?? ".next");
  const problems = checkBundles(distDir);
  for (const problem of problems) console.error(`check:bundles: ${problem}`);
  if (problems.length === 0) {
    console.log(
      `check:bundles: ${readRoutes(distDir).size} routes, no Puck and no catalogue text outside the editor`,
    );
  }
  process.exit(problems.length === 0 ? 0 : 1);
}
