// Which design tests a change needs (spec 11, section 5.8; D-103): the canvas pages whose boards a
// diff can change, and the performance checks whose routes it can change. Used by check:local
// (scripts/check-local.mjs) in every tier; the whole run of every board happens only when asked
// for (`check:local --all-design`, or `test:design` with no page).
//
// The method: each board's route resolves to the app files that render it (the layouts above it and
// its route segment's files, or a test page in tests/e2e/pages/), and the closure of their imports
// (app, components, blocks, lib, messages, …) is what that board depends on. A changed file selects
// every board whose closure holds it. The design tests' own specs are entries too: a change to the
// harness reaches every page through boards.spec.ts, and every performance check through
// performance.spec.ts. Some inputs are not imports and have rules of their own: the manifest (the
// boards whose entries changed), the references (their page), the fixture origin's recordings (the
// file that sends that operation), a route handler (the files that name its path), and the inputs
// of every page (dependencies, the Next.js configuration, the proxy and instrumentation with what
// they import at run time, the build and design scripts, the pinned design source and fonts). A file
// nothing renders (docs, Magento, unit and browser test specs, the build-check scripts, generated
// GraphQL types) selects nothing.
//
// Tailwind scans every source file for class names, so a class first used in a file no page renders
// adds a rule to the shared stylesheet; a rule no element of a page uses does not change that page.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** What builds and serves the design tests' app and browser: with their imports, every page's input. */
const HARNESS_SCRIPTS = [
  "scripts/design.mjs",
  "scripts/e2e.mjs",
  "scripts/design-fonts.mjs",
  "scripts/build-stamp.mjs",
  "tests/fixtures/server.mjs",
];
const HARNESS = ["playwright.config.ts", ...HARNESS_SCRIPTS];
/** The build-check scripts scripts/e2e.mjs imports: they check a build, never render a board. */
const NOT_HARNESS = /^scripts\/check-(bundles|shell-tags)\.mjs$/;
/** What runs in front of every request: with its run-time imports, an input of every page and spec. */
export const PROXY = ["proxy.ts", "instrumentation.ts"];

/** Folders (storefront-relative) whose source files make up the import graph. */
const SOURCE_DIRS = [
  "app",
  "components",
  "blocks",
  "lib",
  "messages",
  "design",
  "scripts",
  "tests/design",
  "tests/e2e",
];
const SOURCE_FILES = ["proxy.ts", "instrumentation.ts", ...HARNESS];
const EXTENSIONS = [".ts", ".tsx", ".mts", ".mjs", ".js", ".cjs", ".json", ".css"];
/** Generated from the documents (codegen): a change here follows a document's change elsewhere. */
export const GENERATED = /^lib\/graphql\//;
/** Never part of the graph: build outputs, pinned copies, references. */
const SKIP = /^(design\/(source|reference|fonts)\/|node_modules\/)/;

/** Inputs of every page and every performance check, with why. */
const EVERY_PAGE = [
  [/^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml)$/, "dependencies"],
  [/^(next\.config\.ts|tsconfig\.json|proxy\.ts|instrumentation\.ts)$/, "the app's configuration"],
  [/^(playwright\.config\.ts|scripts\/(e2e|design|design-fonts|build-stamp)\.mjs)$/, "the harness"],
  [/^tests\/fixtures\/server\.mjs$/, "the fixture origin"],
  [/^design\/(source|fonts)\//, "the pinned design source or fonts"],
  [/^design\/reference\/index\.json$/, "the references' index"],
];
/** Repository paths outside storefront/ that every page depends on. */
const EVERY_PAGE_ROOT = [[/^package\.json$/, "the root package.json"]];

const SPECS = {
  boards: [
    "tests/design/boards.spec.ts",
    "tests/design/interactions.spec.ts",
    "tests/design/fonts.spec.ts",
  ],
  performance: ["tests/design/performance.spec.ts"],
};

function walk(dir, out) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (EXTENSIONS.includes(path.extname(name))) out.push(full);
  }
  return out;
}

const SPECIFIER =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|@import\s+(?:url\()?\s*)["'`]([^"'`]+)["'`]/g;
/** `import type … from` and `export type … from`: erased by the build, never run. */
const TYPE_SPECIFIER = /\b(?:import|export)\s+type\s+[^;]*?\bfrom\s*["'`]([^"'`]+)["'`]/g;

/** The storefront-relative file a specifier names, or null for a package or an unknown path. */
function resolve(app, from, specifier, files) {
  let base;
  if (specifier.startsWith("@/")) base = specifier.slice(2);
  else if (specifier.startsWith(".")) base = path.posix.join(path.posix.dirname(from), specifier);
  else return null;
  for (const candidate of [
    base,
    ...EXTENSIONS.map((ext) => base + ext),
    ...EXTENSIONS.map((ext) => `${base}/index${ext}`),
  ]) {
    if (files.has(candidate)) return candidate;
  }
  return null;
}

/**
 * The import graph of the storefront: storefront-relative file → the files it imports, the files it
 * imports only as types (`typeOnly`), and the text of each file (for the rules that search it).
 */
export function importGraph(app = APP) {
  const list = [
    ...SOURCE_DIRS.flatMap((dir) => walk(path.join(app, dir), [])),
    ...SOURCE_FILES.map((file) => path.join(app, file)).filter(existsSync),
  ]
    .map((file) => path.relative(app, file).split(path.sep).join("/"))
    .filter((file) => !SKIP.test(file));
  const files = new Set(list);
  const imports = new Map();
  const typeOnly = new Map();
  const text = new Map();
  for (const file of list) {
    const source = readFileSync(path.join(app, file), "utf8");
    text.set(file, source);
    const targets = (code, pattern) =>
      new Set(
        [...code.matchAll(pattern)]
          .map(([, specifier]) => resolve(app, file, specifier, files))
          .filter((target) => target && target !== file && !GENERATED.test(target)),
      );
    const deps = targets(source, SPECIFIER);
    // A file imported both as a type and as a value stays a run-time import.
    const values = targets(source.replace(TYPE_SPECIFIER, ""), SPECIFIER);
    imports.set(file, deps);
    typeOnly.set(file, new Set([...deps].filter((target) => !values.has(target))));
  }
  return { imports, typeOnly, text };
}

/** The files `entries` import, directly or not; with `runtime`, leaving out type-only imports. */
export function closure(graph, entries, { runtime = false } = {}) {
  const seen = new Set();
  const stack = entries.filter((entry) => graph.imports.has(entry));
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const skip = runtime ? graph.typeOnly?.get(file) : undefined;
    for (const dep of graph.imports.get(file) ?? [])
      if (!seen.has(dep) && !skip?.has(dep)) stack.push(dep);
  }
  return seen;
}

/**
 * How far each file lies from `entries` in the import graph: 0 for an entry, 1 for what an entry
 * imports, and so on. check:local orders what it runs by it (D-109): the closest first.
 */
export function depths(graph, entries) {
  const depth = new Map();
  let frontier = entries.filter((entry) => graph.imports.has(entry));
  for (const entry of frontier) depth.set(entry, 0);
  for (let level = 1; frontier.length; level++) {
    const next = [];
    for (const file of frontier)
      for (const dep of graph.imports.get(file) ?? [])
        if (!depth.has(dep)) {
          depth.set(dep, level);
          next.push(dep);
        }
    frontier = next;
  }
  return depth;
}

/**
 * What runs in front of every request: the proxy and instrumentation, and what they import at run
 * time (the route resolution, the session, store and search helpers, the Magento client).
 */
export function proxyClosure(graph) {
  return closure(graph, PROXY, { runtime: true });
}

/**
 * Whether `text` names a URL path that `named` (global) matches. A match that continues a module
 * path or a file's path is no naming (#540): `@/lib/customer/account`, `./customer/account`,
 * `app/api/revalidate/` and `app/[store]/(shop)/customer/account/` hold the path after a word
 * character, `.`, `@`, `)` or `]`, in a word that starts with neither `/` nor a scheme. A path
 * after a quote, a space or `}` names it, and so does one in a URL path (`/default/…`,
 * `//host/…`, `http://host:port/default/…`). A URL with a scheme names it only on a local host
 * (`localhost`, `127.0.0.1`, `*.test`, `*.invalid`, the placeholder `host`): the path of a third
 * party's URL (`http://www.sitemaps.org/schemas/sitemap/0.9`) is not the storefront's.
 */
const LOCAL_URL =
  /^[a-z][\w+.-]*:\/\/(?:localhost|127\.0\.0\.1|host|[\w-]+(?:\.[\w-]+)*\.(?:test|invalid|localhost))(?::[^/]*)?(?:\/.*)?$/i;

function names(text, named) {
  for (const match of text.matchAll(named)) {
    if (!/[\w.@)\]]/.test(text[match.index - 1] ?? "")) return true;
    const word = /[^\s"'`(),=<>{}]*$/.exec(text.slice(0, match.index))[0];
    if (word.startsWith("/") || LOCAL_URL.test(word)) return true;
  }
  return false;
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A route file's URL segments, without route groups, parallel-route slots (`@count`) and the store
 * segment; an intercepting segment (`(.)photo`, `(..)photo`) counts as the segment it names.
 */
const urlParts = (file) =>
  file
    .slice(4, file.lastIndexOf("/"))
    .split("/")
    .map((part) => part.replace(/^(?:\(\.{1,3}\))+/, ""))
    .filter(
      (part) => part && !/^\(.*\)$/.test(part) && !part.startsWith("@") && part !== "[store]",
    );

/**
 * What names a handler's path. A static path is named whole: `/customer/account` is not named by
 * `/customer/account/createPassword/`. A path with a dynamic segment (`[key]`, `[...path]`,
 * `[[...link]]`) is named by its static part up to that segment followed by `/` and anything,
 * a run-time value (`/account/downloads/file/${key}`), a placeholder (`…/file/<key>`) or the end of
 * a prefix constant (`PURCHASED_FILE_PREFIX = "/account/downloads/file/"`, which the files using it
 * reach through their imports); an optional catch-all also by the static part alone. A static route
 * beside the dynamic segment wins in Next.js for its own path, so a path that ends with its name
 * (a `/`, a query or a fragment may follow) names that route, not this one
 * (`/customer/account/confirm?key=…` is not `/customer/account/[...path]`); a path that goes on
 * (`…/confirm/extra`, `…/confirm.html`) is the dynamic route's. Static segments after the dynamic
 * one are not checked: the selection is wider, never narrower.
 */
function namedBy(parts, routes) {
  const at = parts.findIndex((part) => part.startsWith("["));
  if (at === -1) return new RegExp(`${escape(`/${parts.join("/")}`)}(?!/?[\\w[-])`, "g");
  // A handler whose first segment is dynamic has no prefix to be named by (none exists today: it
  // would sit beside the store segment).
  if (at === 0) return /(?!)/g;
  const prefix = parts.slice(0, at);
  const siblings = new Set(
    routes
      .filter(
        (route) => route.length === at + 1 && prefix.every((part, index) => route[index] === part),
      )
      .map((route) => route[at])
      .filter((part) => part && !part.startsWith("[")),
  );
  const besides = siblings.size
    ? `(?!(?:${[...siblings].map(escape).join("|")})\\/?(?:$|[\\s"'\`?#),;<>]))`
    : "";
  const own = `/${besides}(?!/)`;
  const optional = parts[at].startsWith("[[");
  return new RegExp(
    `${escape(`/${prefix.join("/")}`)}${optional ? `(?:${own}|(?!/?[\\w[-]))` : own}`,
    "g",
  );
}

/**
 * The route handlers (app/**\/route.ts): each one's URL path (`url`, `[param]` segments as
 * written; `pattern`, with `*` for them), its closure, and the files that name its path (`namers`:
 * a fetch from the browser, a rewrite in the proxy; namedBy() says what names a path).
 */
export function routeHandlers(graph) {
  const routes = [...graph.imports.keys()]
    .filter((file) => /^app\/.*\/(route\.ts|page\.tsx)$/.test(file))
    .map(urlParts);
  return [...graph.imports.keys()]
    .filter((file) => /^app\/.*\/route\.ts$/.test(file))
    .map((file) => {
      const parts = urlParts(file);
      const url = `/${parts.join("/")}`;
      const named = namedBy(parts, routes);
      return {
        file,
        url,
        pattern: `/${parts.map((part) => (part.startsWith("[") ? "*" : part)).join("/")}`,
        files: closure(graph, [file]),
        namers: [...graph.text]
          .filter(([source, text]) => source !== file && names(text, named))
          .map(([source]) => source),
      };
    });
}

export const SHOP = "app/[store]/(shop)";
export const LAYOUTS = ["app/[store]/layout.tsx", `${SHOP}/layout.tsx`];
/**
 * What renders around every shop page: the layouts, and the error and not-found boundaries, whose
 * client code ships with every route under them (spec 11 section 5.7: one import in the error page
 * added 12 KB to every route).
 */
const FRAME = [
  ...LAYOUTS,
  `${SHOP}/error.tsx`,
  `${SHOP}/not-found.tsx`,
  "app/[store]/not-found.tsx",
  "app/global-error.tsx",
];
/** The route segment folders behind Magento's URL space, by canvas page (proxy.ts rewrites to them). */
const MAGENTO_SEGMENTS = {
  category: `${SHOP}/x-category`,
  product: `${SHOP}/x-product`,
  content: `${SHOP}/x-cms`,
};

export function filesUnder(graph, dir) {
  return [...graph.imports.keys()].filter((file) => file.startsWith(`${dir}/`));
}

/**
 * The app files that render `route` (a board's or a performance check's), `page` being its canvas
 * page. Throws for a route it cannot place, so a new kind of board route updates this table.
 */
export function routeEntries(graph, route, page) {
  const pathname = route.split("?")[0];
  const test = pathname.match(/^\/default\/e2e\/([^/]+)/);
  if (test) return [...FRAME, ...filesUnder(graph, `tests/e2e/pages/${test[1]}`)];
  // An e-mail's board (P6-16): the HTML Magento sent, no file of the app.
  if (pathname.startsWith("/e2e-email/")) return ["tests/design/support/emails.ts"];
  // Unknown URLs: the proxy's 404, which global-not-found.tsx renders with its own <html> (#232).
  if (pathname.startsWith("/e2e-no-such-page"))
    return ["app/global-not-found.tsx", "app/global-error.tsx"];
  if (pathname === "/") return [...FRAME, `${SHOP}/page.tsx`];
  if (pathname === "/search" || pathname.startsWith("/search/"))
    return [...FRAME, ...filesUnder(graph, `${SHOP}/search`)];
  if (pathname === "/cart") return [...FRAME, ...filesUnder(graph, `${SHOP}/cart`)];
  // The cart drawer's boards open the drawer from a product page's buy box (P5-1): one URL key.
  if (page === "cart" && /^\/[^/]+$/.test(pathname))
    return [...FRAME, ...filesUnder(graph, MAGENTO_SEGMENTS.product)];
  const segment = MAGENTO_SEGMENTS[page];
  if (segment) return [...FRAME, ...filesUnder(graph, segment)];
  // A code-owned route with its own folder (the account's pages, P5-2): `/sign-in`, or an e-mail
  // link's path such as `/customer/account/createPassword/`.
  const own = filesUnder(graph, `${SHOP}${pathname.replace(/\/$/, "")}`);
  if (pathname !== "/" && own.length > 0) return [...FRAME, ...own];
  // One with a dynamic last segment (an order's number, P5-4): its parent's folder holds `[name]`.
  const parent = pathname.replace(/\/$/, "").replace(/\/[^/]+$/, "");
  const dynamic = filesUnder(graph, `${SHOP}${parent}`).filter((file) =>
    file.startsWith(`${SHOP}${parent}/[`),
  );
  if (parent !== "" && dynamic.length > 0) return [...FRAME, ...dynamic];
  throw new Error(`design targets: no app files known for route ${route} (page ${page})`);
}

/**
 * Each canvas page's main board: the smoke set a shared foundation selects in the pull request
 * check, light scheme only (D-109). A page not listed here uses its first runnable board.
 */
export const MAIN_BOARDS = {
  home: "Main.dc.html",
  cart: "CartPage-filled.dc.html",
  checkout: "Checkout.dc.html",
  account: "SignIn.dc.html",
  category: "Category.dc.html",
  product: "Product.dc.html",
  search: "Search.dc.html",
  content: "CmsPage.dc.html",
  shell: "Header.dc.html",
  emails: "Email-order.dc.html",
};

/** The main board of every page with a runnable board. */
export function mainBoards(boards) {
  const list = runnable(boards);
  const pages = [...new Set(list.map((entry) => entry.page))];
  return pages.map(
    (page) =>
      list.find((entry) => entry.page === page && entry.board === MAIN_BOARDS[page]) ??
      list.find((entry) => entry.page === page),
  );
}

/** The app files a board starts from: its route's (and its interactions' routes') and the specs. */
export function boardRoots(graph, entry) {
  return [
    ...(entry.status === "active" && entry.route
      ? routeEntries(graph, entry.route, entry.page)
      : []),
    ...(entry.interactions ?? []).flatMap((i) => routeEntries(graph, i.route, entry.page)),
    ...SPECS.boards,
  ];
}

/** The app files a performance check starts from. */
export function checkRoots(graph, check) {
  return [...routeEntries(graph, check.route, check.name), ...SPECS.performance];
}

/** Boards with something to run: active boards, and boards that list interactions. */
export function runnable(boards) {
  return boards.filter((entry) => entry.status === "active" || entry.interactions?.length);
}

/** The manifest's changes between two of its modules: boards, performance checks, everything. */
export function manifestChanges(before, after) {
  const key = (value) => JSON.stringify(value ?? null);
  const boards = new Map();
  const byFile = (module) => new Map((module?.BOARDS ?? []).map((entry) => [entry.board, entry]));
  const [old, now] = [byFile(before), byFile(after)];
  for (const file of new Set([...old.keys(), ...now.keys()])) {
    if (key(old.get(file)) !== key(now.get(file)))
      boards.set(file, (now.get(file) ?? old.get(file)).page);
  }
  const checks = new Set();
  const perf = (module) => new Map((module?.PERFORMANCE ?? []).map((c) => [c.name, c]));
  const [oldPerf, nowPerf] = [perf(before), perf(after)];
  for (const name of new Set([...oldPerf.keys(), ...nowPerf.keys()])) {
    if (key(oldPerf.get(name)) !== key(nowPerf.get(name))) checks.add(name);
  }
  const allPerformance =
    key(before?.BUDGETS) !== key(after?.BUDGETS) || key(before?.LAB) !== key(after?.LAB);
  const image = key(before?.DESIGN_IMAGE) !== key(after?.DESIGN_IMAGE);
  return { boards, checks, allPerformance, image };
}

/**
 * The design tests `changes` (repository paths) need. `manifest` is the head's manifest module
 * ({ BOARDS, PERFORMANCE }), `manifestDiff` the result of manifestChanges() when the diff changes
 * design/manifest.ts. Returns the canvas pages and performance checks to run, each with why (the
 * first changed file or rule that selected it), and `every` when an input of every page changed.
 */
export function designTargets(
  changes,
  { manifest, manifestDiff, graph = importGraph(), warn = (message) => console.warn(message) },
) {
  const pages = new Map();
  const performance = new Map();
  const selectedBoards = new Map();
  // The pages each changed file selects: a file that selects every page is a shared foundation.
  const byChange = new Map();
  let current = null;
  const boards = runnable(manifest.BOARDS);
  // The e-mails (P6-16) are no pages of the app: a file every page of the app reaches is a shared
  // foundation whether or not it reaches them.
  const allPages = [...new Set(boards.filter((entry) => !entry.email).map((entry) => entry.page))];
  const allChecks = manifest.PERFORMANCE.map((check) => check.name);
  const add = (map, name, why) => {
    const list = map.get(name) ?? [];
    if (!list.includes(why)) list.push(why);
    map.set(name, list);
    if (map === pages && current) {
      const set = byChange.get(current) ?? new Set();
      set.add(name);
      byChange.set(current, set);
    }
  };
  const addBoard = (entry, why) => {
    const selection = selectedBoards.get(entry.board) ?? {
      board: entry.board,
      page: entry.page,
      why: [],
      changes: new Set(),
    };
    if (!selection.why.includes(why)) selection.why.push(why);
    if (current) selection.changes.add(current);
    selectedBoards.set(entry.board, selection);
    add(pages, entry.page, why);
  };
  const every = [];
  const everyPage = (why) => {
    every.push(why);
    for (const entry of boards) addBoard(entry, why);
    for (const name of allChecks) add(performance, name, why);
  };

  // A route this table cannot place does not stop the run: that board or check depends on every
  // file, so any change selects it, with a warning to add its route to routeEntries().
  const everything = new Set(graph.imports.keys());
  const safely = (label, entries) => {
    try {
      return closure(graph, entries());
    } catch (error) {
      warn(`${label}: ${error.message}; any change selects it`);
      return everything;
    }
  };
  const closures = boards.map((entry) => ({
    entry,
    // A pending board runs only its interactions, each on its own route.
    files: safely(entry.board, () => boardRoots(graph, entry)),
  }));
  const checkClosures = manifest.PERFORMANCE.map((check) => ({
    check,
    files: safely(`performance ${check.name}`, () => checkRoots(graph, check)),
  }));
  // A route handler is reached by the files that name its path (a fetch from the browser): a change
  // to the handler or to anything it imports reaches what those files reach.
  const handlers = routeHandlers(graph);
  const direct = (file, why) => {
    for (const { entry, files } of closures) if (files.has(file)) addBoard(entry, why);
    for (const { check, files } of checkClosures)
      if (files.has(file)) add(performance, check.name, why);
  };
  const reach = (file, why = file) => {
    direct(file, why);
    for (const handler of handlers)
      if (handler.files.has(file))
        for (const namer of handler.namers)
          direct(namer, `${why} (through ${handler.file}, named in ${namer})`);
  };
  const harness = new Set([...closure(graph, HARNESS)].filter((file) => !NOT_HARNESS.test(file)));
  const proxy = proxyClosure(graph);

  for (const change of changes) {
    current = change;
    const rootRule = EVERY_PAGE_ROOT.find(([pattern]) => pattern.test(change));
    if (rootRule) {
      everyPage(rootRule[1]);
      continue;
    }
    if (!change.startsWith("storefront/")) continue;
    const file = change.slice("storefront/".length);
    const rule = EVERY_PAGE.find(([pattern]) => pattern.test(file));
    if (rule) {
      everyPage(`${rule[1]} (${file})`);
      continue;
    }
    if (file === "design/manifest.ts") {
      const diff = manifestDiff ?? { boards: new Map(), checks: new Set() };
      if (diff.image) everyPage("the design image (design/manifest.ts)");
      for (const [board] of diff.boards) {
        const entry = boards.find((candidate) => candidate.board === board);
        if (entry) addBoard(entry, `manifest: ${board}`);
      }
      for (const name of diff.allPerformance ? allChecks : diff.checks)
        if (allChecks.includes(name)) add(performance, name, "manifest: performance");
      continue;
    }
    const reference = file.match(/^design\/reference\/([^/]+)\/(?:([^/]+)\/)?/);
    if (reference) {
      const [, page, dir] = reference;
      const own = boards.filter(
        (entry) => entry.page === page && (!dir || entry.board === `${dir}.dc.html`),
      );
      for (const entry of own.length ? own : boards.filter((e) => e.page === page))
        addBoard(entry, `references of ${page}${dir ? `/${dir}` : ""}`);
      continue;
    }
    const email = file.match(/^tests\/fixtures\/emails\/([^/]+)\.html$/);
    if (email) {
      for (const entry of boards)
        if (entry.email === email[1]) addBoard(entry, `the e-mail ${email[1]}`);
      continue;
    }
    const recording = file.match(/^tests\/fixtures\/origin\/([^/]+)\//);
    if (recording) {
      const operation = new RegExp(`\\b(query|mutation)\\s+${recording[1]}\\b`);
      const senders = [...graph.text].filter(
        ([source, text]) => !GENERATED.test(source) && operation.test(text),
      );
      if (!senders.length) everyPage(`a recording of an operation no file names (${file})`);
      for (const [source] of senders)
        if (proxy.has(source)) everyPage(`recording ${recording[1]} (the proxy's ${source})`);
        else reach(source, `recording ${recording[1]} (${source})`);
      continue;
    }
    if (harness.has(file)) {
      everyPage(`the harness (${file})`);
      continue;
    }
    if (proxy.has(file)) {
      everyPage(`the proxy's imports (${file})`);
      continue;
    }
    reach(file);
  }
  current = null;
  return {
    every: [...new Set(every)],
    boards: [...selectedBoards.values()]
      .map(({ changes, ...selection }) => ({ ...selection, changes: [...changes] }))
      .sort((a, b) => a.board.localeCompare(b.board)),
    // Changed files that select every page with a runnable board: shared foundations (D-109).
    foundation:
      allPages.length > 1
        ? [...byChange]
            .filter(([, set]) => allPages.every((page) => set.has(page)))
            .map(([file]) => file)
        : [],
    pages: [...pages]
      .map(([page, why]) => ({ page, why }))
      .sort((a, b) => a.page.localeCompare(b.page)),
    performance: [...performance].map(([name, why]) => ({ name, why })),
  };
}

/** One line per selection for the check table: "category (components/x.tsx, +2 more)". */
export function describeTargets(targets) {
  const item = (name, why) =>
    `${name} (${why[0]}${why.length > 1 ? `, +${why.length - 1} more` : ""})`;
  const pages = targets.pages.map(({ page, why }) => item(page, why));
  const checks = targets.performance.map(({ name, why }) => item(name, why));
  return [
    pages.length ? `pages: ${pages.join("; ")}` : "",
    checks.length ? `performance: ${checks.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join(". ");
}
