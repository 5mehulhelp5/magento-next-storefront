import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  checkBundles,
  EDITOR_ROUTE,
  isMarker,
  LISTING_CONTROLS_MARKER,
  LISTING_ROUTES,
  markerForms,
  messageMarkers,
} from "../../scripts/check-bundles.mjs";

// scripts/check-bundles.mjs (spec 04 check 10) on a build folder laid out as `next build` writes one:
// a client reference manifest per route, chunks under static/chunks/.

const SHOP_ROUTE = "/[store]/(shop)/x-cms/[...identifier]/page";
const EDITOR_TEXT = "Open the editor again from Magento admin.";
const PUCK_JS = `var s={PuckLayout:"_PuckLayout_abc"},m="${EDITOR_TEXT}";`;
const PUCK_CSS = "._PuckLayout_abc{--_puck-color:red}";

// The catalogue text a build is checked for (messageMarkers' result), written out here.
const MARKERS = {
  shop: new Map([
    [EDITOR_TEXT, "en:editor.used"],
    ["Your cart is empty for now", "en:cart.empty"],
    ["Ihr Warenkorb ist leer", "de:cart.empty"],
    ["კალათა ცარიელია", "ka:cart.empty"],
  ]),
  editor: [EDITOR_TEXT],
};

describe("scripts/check-bundles.mjs", () => {
  let dist: string;
  const check = () => checkBundles(dist, MARKERS);

  beforeEach(() => {
    dist = mkdtempSync(path.join(tmpdir(), "check-bundles-"));
    mkdirSync(path.join(dist, "static/chunks"), { recursive: true });
    writeFileSync(path.join(dist, "build-manifest.json"), JSON.stringify({ rootMainFiles: [] }));
    // The listing's controls in one chunk, shared by every listing route: as a sound build has them.
    chunk("listing.js", `${LISTING_CONTROLS_MARKER},0,function(){}]);`);
    stats(Object.fromEntries(LISTING_ROUTES.map((name) => [name, ["shared.js", "listing.js"]])));
  });
  afterEach(() => rmSync(dist, { recursive: true, force: true }));

  function chunk(name: string, text: string) {
    writeFileSync(path.join(dist, "static/chunks", name), text);
  }

  // diagnostics/route-bundle-stats.json, its paths under the build folder's own name.
  function stats(routes: Record<string, string[]>) {
    mkdirSync(path.join(dist, "diagnostics"), { recursive: true });
    writeFileSync(
      path.join(dist, "diagnostics/route-bundle-stats.json"),
      JSON.stringify(
        Object.entries(routes).map(([name, files]) => ({
          route: name,
          firstLoadChunkPaths: files.map((f) => `.next/static/chunks/${f}`),
        })),
      ),
    );
  }

  function route(name: string, js: string[], css: string[] = [], client: string[] = []) {
    const dir = path.join(dist, "server/app", name.replace(/\/page$/, ""));
    mkdirSync(dir, { recursive: true });
    const manifest = {
      entryJSFiles: { "[project]/app/layout": js.map((f) => `static/chunks/${f}`) },
      entryCSSFiles: {
        "[project]/app/layout": css.map((f) => ({ path: `static/chunks/${f}`, inlined: false })),
      },
      clientModules: Object.fromEntries(
        client.map((f, i) => [`m${i}`, { chunks: [`/_next/static/chunks/${f}`] }]),
      ),
    };
    writeFileSync(
      path.join(dir, "page_client-reference-manifest.js"),
      `globalThis.__RSC_MANIFEST=(globalThis.__RSC_MANIFEST||{});globalThis.__RSC_MANIFEST[${JSON.stringify(name)}]=${JSON.stringify(manifest)};`,
    );
  }

  it("passes when Puck is only in the editor's chunks", () => {
    chunk("shop.js", "console.log(1)");
    chunk("shop.css", ".a{color:red}");
    chunk("editor.js", PUCK_JS);
    chunk("editor.css", PUCK_CSS);
    route(SHOP_ROUTE, ["shop.js"], ["shop.css"]);
    route(EDITOR_ROUTE, ["shop.js"], ["editor.css"], ["editor.js"]);
    expect(check()).toEqual([]);
  });

  it("fails for a shop route that loads Puck's JS, CSS or a lazy chunk naming it", () => {
    chunk("editor.js", PUCK_JS);
    chunk("editor.css", PUCK_CSS);
    chunk("lazy-loader.js", 'import("/_next/static/chunks/editor.js")');
    route(EDITOR_ROUTE, ["editor.js"]);
    route("/[store]/(shop)/page", ["lazy-loader.js"]);
    route(SHOP_ROUTE, [], ["editor.css"]);
    expect(check()).toEqual([
      "/[store]/(shop)/page loads Puck in static/chunks/editor.js",
      "/[store]/(shop)/page loads catalogue text (en:editor.used) in static/chunks/editor.js",
      `${SHOP_ROUTE} loads Puck in static/chunks/editor.css`,
    ]);
  });

  it("fails when the markers are not found in the editor's own chunks", () => {
    chunk("editor.js", `renamed();"${EDITOR_TEXT}"`);
    route(EDITOR_ROUTE, ["editor.js"]);
    expect(check()).toEqual([
      expect.stringContaining("the editor route's chunks hold no Puck marker"),
    ]);
  });

  it("fails for a shop route whose JS holds catalogue text, naming the messages", () => {
    chunk("editor.js", PUCK_JS);
    chunk(
      "cart.js",
      'x={a:"Your cart is empty for now",b:"Ihr Warenkorb ist leer",c:"\\u10d9\\u10d0\\u10da\\u10d0\\u10d7\\u10d0 \\u10ea\\u10d0\\u10e0\\u10d8\\u10d4\\u10da\\u10d8\\u10d0"}',
    );
    chunk("shop.css", '.a::after{content:"Your cart is empty for now"}');
    route(EDITOR_ROUTE, ["editor.js"]);
    route("/[store]/(shop)/cart/page", ["cart.js"], ["shop.css"]);
    route(SHOP_ROUTE, [], ["shop.css"], ["editor.js"]);
    expect(check()).toEqual([
      "/[store]/(shop)/cart/page loads catalogue text (de:cart.empty, en:cart.empty, ka:cart.empty) in static/chunks/cart.js",
      `${SHOP_ROUTE} loads Puck in static/chunks/editor.js`,
      `${SHOP_ROUTE} loads catalogue text (en:editor.used) in static/chunks/editor.js`,
    ]);
  });

  it("fails when the editor's messages are not found in its own chunks", () => {
    chunk("editor.js", 'var s={PuckLayout:"_PuckLayout_abc"};');
    route(EDITOR_ROUTE, ["editor.js"]);
    expect(check()).toEqual([
      expect.stringContaining("the editor route's chunks hold none of the editor messages"),
    ]);
  });

  it("fails when the listing's controls are built twice, naming each route's chunk (D-193)", () => {
    chunk("layout-copy.js", `${LISTING_CONTROLS_MARKER},0,function(){}]);`);
    stats({
      [LISTING_ROUTES[0]!]: ["layout-copy.js"],
      [LISTING_ROUTES[1]!]: ["layout-copy.js"],
      [LISTING_ROUTES[2]!]: ["listing.js"],
    });
    route(SHOP_ROUTE, []);
    route(EDITOR_ROUTE, [], [], ["editor.js"]);
    chunk("editor.js", PUCK_JS);
    expect(check()).toEqual([
      expect.stringMatching(
        /the listing's controls are built 2 times .*layout-copy\.js.*listing\.js/,
      ),
    ]);
  });

  it("fails when a listing route loads them from two chunks, or from none", () => {
    chunk("layout-copy.js", `${LISTING_CONTROLS_MARKER},0,function(){}]);`);
    stats({
      [LISTING_ROUTES[0]!]: ["listing.js", "layout-copy.js"],
      [LISTING_ROUTES[1]!]: ["listing.js"],
      [LISTING_ROUTES[2]!]: ["shared.js"],
    });
    route(SHOP_ROUTE, []);
    route(EDITOR_ROUTE, [], [], ["editor.js"]);
    chunk("editor.js", PUCK_JS);
    expect(check()).toEqual([
      expect.stringContaining(`${LISTING_ROUTES[0]} loads the listing's controls`),
      expect.stringContaining(
        `${LISTING_ROUTES[2]} loads the listing's controls (${LISTING_CONTROLS_MARKER}) from 0 chunks: update the marker`,
      ),
      expect.stringContaining("the listing's controls are built 2 times"),
    ]);
  });

  it("fails without the bundle stats or a listing route in them", () => {
    route(SHOP_ROUTE, []);
    route(EDITOR_ROUTE, [], [], ["editor.js"]);
    chunk("editor.js", PUCK_JS);
    stats({ [LISTING_ROUTES[0]!]: ["listing.js"] });
    expect(check()).toEqual([
      expect.stringContaining(`no bundle stats for the listing route ${LISTING_ROUTES[1]}`),
    ]);
    rmSync(path.join(dist, "diagnostics"), { recursive: true });
    expect(check()).toEqual([expect.stringContaining("route-bundle-stats.json does not exist")]);
  });

  it("fails without a build", () => {
    rmSync(dist, { recursive: true, force: true });
    expect(check()).toEqual([expect.stringContaining("run next build first")]);
  });
});

describe("messageMarkers", () => {
  let app: string;

  beforeEach(() => {
    app = mkdtempSync(path.join(tmpdir(), "check-bundles-app-"));
    mkdirSync(path.join(app, "messages"));
    mkdirSync(path.join(app, "app"));
  });
  afterEach(() => rmSync(app, { recursive: true, force: true }));

  it("reads every catalogue's long messages, leaving out the global error page's copies", () => {
    writeFileSync(
      path.join(app, "messages/en.ts"),
      `export const en = {
        cart: { empty: "Your cart is empty for now", short: "Cart" },
        editor: { used: "Open the editor again from Magento admin.", nested: { deep: \`Template text with no values\` } },
        error: { title: "Something went wrong here" },
      } as const;`,
    );
    writeFileSync(
      path.join(app, "messages/de.ts"),
      'export const de = { cart: { empty: "Ihr Warenkorb ist leer" } } as const satisfies object;',
    );
    writeFileSync(
      path.join(app, "messages/ka.ts"),
      'export const ka = { cart: { empty: "კალათა ცარიელია" } } as const;',
    );
    writeFileSync(
      path.join(app, "app/global-error.tsx"),
      `// A comment that quotes "Your cart is empty for now" exempts nothing.
      const TEXT = { title: "Something went wrong here" };`,
    );
    const markers = messageMarkers(app);
    expect([...markers.shop]).toEqual([
      ["Ihr Warenkorb ist leer", "de:cart.empty"],
      ["Your cart is empty for now", "en:cart.empty"],
      ["Open the editor again from Magento admin.", "en:editor.used"],
      ["Template text with no values", "en:editor.nested.deep"],
      ["კალათა ცარიელია", "ka:cart.empty"],
    ]);
    expect(markers.editor).toEqual([
      "Open the editor again from Magento admin.",
      "Template text with no values",
    ]);
  });

  it.each([
    ["does not parse", "export const de = { cart: { empty: "],
    ["exports no object literal", "export const de = build();"],
    ["gives no marker", 'export const de = { cart: { empty: "Leer" } } as const;'],
  ])("throws for a catalogue that %s, so it cannot drop out of the check", (_, source) => {
    writeFileSync(path.join(app, "messages/de.ts"), source);
    expect(() => messageMarkers(app)).toThrow(/de\.ts/);
  });

  it("throws without any catalogue", () => {
    expect(() => messageMarkers(app)).toThrow(/no message catalogue/);
  });

  it("finds the app's own catalogue", () => {
    const markers = messageMarkers(path.resolve(import.meta.dirname, "../.."));
    expect(markers.shop.size).toBeGreaterThan(100);
    expect(markers.editor.length).toBeGreaterThan(20);
  });
});

describe("isMarker", () => {
  it.each([
    ["Your cart is empty for now", true],
    ["Enter your account's email.", true],
    ["Cart", false],
    ["Longtextwithoutanyspace", false],
    ["Loading the content…", true],
    ['The attribute "brand" is set', true],
    ["კალათა ცარიელია", true],
    ["ცარიელი", false],
  ])("%j → %s", (text, expected) => {
    expect(isMarker(text)).toBe(expected);
  });
});

describe("markerForms", () => {
  it("adds the escaped forms a minifier may write", () => {
    expect(markerForms("Loading the content…")).toEqual([
      "Loading the content…",
      "Loading the content\\u2026",
    ]);
    expect(markerForms('Say "hi" to me')).toContain('Say \\"hi\\" to me');
    expect(markerForms("კა")).toContain("\\u10d9\\u10d0");
    expect(markerForms("კა")).toContain("\\u10D9\\u10D0");
  });
});
