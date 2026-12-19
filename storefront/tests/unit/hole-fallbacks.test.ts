import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

// The hole inventory of the loading check (spec 11 section 5.3.1, D-113, D-123; DS-12): every
// fallback of a `Hole` or `Suspense` in the shop's code is a view on the pair page
// (`tests/e2e/pages/placeholders.test/`, its pairs' `fallbacks`), one of the content-shaped
// placeholders of an unknown count that the reveal check covers (`SHAPED`), or nothing (an optional
// slot, spec 04 section 4.6). Never the general loader's grey box (the owner, D-123). The editor (`app/[store]/(editor)/`) is outside the
// shop's loading rules (spec 07 section 4.1). Here rather than in the browser test, so every commit
// runs it, whichever file gained a hole.

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SOURCES = ["app/[store]/(shop)", "app/[store]/(checkout)", "components", "blocks"];
const PAIR_PAGE = "tests/e2e/pages/placeholders.test/page.tsx";
/** `Hole` itself, whose `Suspense` passes its caller's fallback on. */
const HOLE = "components/shell/hole.tsx";

/**
 * A fallback given as a variable is the view's own markup, passed in: the lazy blocks' `frame` (the
 * server's markup until their code arrives), the variant price's `range` (the price before a variant
 * is chosen), the gallery's `shell` (its first image's markup).
 */
const VIEW_VARIABLES = new Set(["frame", "range", "shell"]);

/**
 * Placeholders drawn in their content's own layout where the content's count is not known (D-123):
 * a page of cards (with the chips' row kept free on a filtered refine view, #577), a frame, unknown
 * facets, a rail, the checkout's steps before the quote. Their items may number otherwise than the
 * content's, so the reveal check (`tests/e2e/reveal.spec.ts`) checks them: nothing above or beside
 * them moves. `FilterPanel` without `money` is the panel itself, its price labels placeholders.
 */
const SHAPED = new Set([
  "ListingGridPlaceholder",
  "RefineGridPlaceholder",
  "ActiveFiltersSpace",
  "FilterPanelPlaceholder",
  "FilterPanel",
  "SearchFramePlaceholder",
  "ProductRailsPlaceholder",
  "CheckoutFallback",
]);

type Fallback = { file: string; line: number; name: string };

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return full.endsWith(".tsx") ? [full] : [];
  });
}

/** The component a fallback renders, `null`, or the variable it passes. */
function fallbackName(expression: string): string {
  if (expression === "null") return "null";
  const element = /^<\s*([A-Z][\w.]*)/.exec(expression);
  if (element) return element[1]!;
  const variable = /^([a-z]\w*)$/.exec(expression);
  if (variable) return `variable:${variable[1]}`;
  return `expression:${expression}`;
}

/** The source with its comments blanked out, newlines kept, so a tag in a comment is not read. */
function withoutComments(source: string): string {
  const blank = (text: string) => text.replace(/[^\n]/g, " ");
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (comment, offset: number) =>
    // `//` inside a string (a URL) is not a comment.
    comment.startsWith("//") &&
    /["'`][^"'`\n]*$/.test(source.slice(source.lastIndexOf("\n", offset) + 1, offset))
      ? comment
      : blank(comment),
  );
}

/**
 * The end of the opening tag that starts at `from` (the index after its `>`): attributes are read
 * with their braces balanced, so a `>` inside an expression (an element passed as a prop) is not
 * the tag's.
 */
function openingTagEnd(source: string, from: number): number {
  let depth = 0;
  for (let at = from; at < source.length; at++) {
    const char = source[at];
    if (char === "{") depth++;
    else if (char === "}") depth--;
    else if (char === ">" && depth === 0) return at + 1;
  }
  throw new Error("an opening tag without its end");
}

/** The fallback of each `<Hole` and `<Suspense` (the expression in its own `fallback={…}`). */
function holeFallbacks(app = APP): Fallback[] {
  const found: Fallback[] = [];
  for (const file of SOURCES.flatMap((dir) => sourceFiles(path.join(app, dir)))) {
    const relative = path.relative(app, file);
    if (relative === HOLE) continue;
    const source = withoutComments(readFileSync(file, "utf8"));
    for (const tag of source.matchAll(/<(Hole|Suspense)\b/g)) {
      const line = source.slice(0, tag.index).split("\n").length;
      const opening = source.slice(tag.index, openingTagEnd(source, tag.index + tag[0].length));
      const start = opening.search(/\sfallback=\{/);
      if (start === -1) {
        // A `Suspense` without one falls back to nothing; a `Hole` always names its fallback.
        if (tag[1] === "Hole") throw new Error(`${relative}:${line}: a Hole without a fallback`);
        found.push({ file: relative, line, name: "null" });
        continue;
      }
      const open = opening.indexOf("{", start);
      let depth = 0;
      let end = open;
      for (; end < opening.length; end++) {
        if (opening[end] === "{") depth++;
        else if (opening[end] === "}" && --depth === 0) break;
      }
      found.push({ file: relative, line, name: fallbackName(opening.slice(open + 1, end).trim()) });
    }
  }
  return found;
}

/** The names in the pair page's `fallbacks={[…]}` props. */
function pairedFallbacks(): Set<string> {
  const source = readFileSync(path.join(APP, PAIR_PAGE), "utf8");
  const names = new Set<string>();
  for (const list of source.matchAll(/fallbacks=\{\[([^\]]*)\]\}/g)) {
    for (const name of list[1]!.matchAll(/"(\w+)"/g)) names.add(name[1]!);
  }
  return names;
}

describe("the hole inventory (spec 11 section 5.3.1)", () => {
  const found = holeFallbacks();
  const paired = pairedFallbacks();

  it("finds the shop's holes and the pair page's views", () => {
    expect(found.length).toBeGreaterThan(30);
    expect(paired).toContain("BuyBoxView");
  });

  it("every fallback is a view on the pair page, a shaped placeholder or nothing", () => {
    const wrong = found
      .filter(
        ({ name }) =>
          name !== "null" &&
          !SHAPED.has(name) &&
          !paired.has(name) &&
          !(name.startsWith("variable:") && VIEW_VARIABLES.has(name.slice("variable:".length))),
      )
      .map(({ file, line, name }) => `${file}:${line} ${name}`);
    expect(wrong).toEqual([]);
  });
});
