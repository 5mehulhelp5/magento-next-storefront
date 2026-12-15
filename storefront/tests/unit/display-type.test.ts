import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { cn } from "cn";
import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";

// The display type step (D-196, spec 07 section 3): `text-display` (64/64) and `text-display-sm`
// (40/44), from the design system's type scale. `cn` 0.5.2 does not know the two names as font
// sizes and reads them as a colour, so beside a text colour one of the two is dropped. The step is
// written as a plain class string, never passed through `cn()`. Telling `cn` about the sizes would
// take a configured instance (`cn/config`'s `createCn`) in place of the plain `cn` that 64 files
// import, on every route; until then these tests hold the rule.

const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const css = readFileSync(path.join(APP, "app/styles/tokens.css"), "utf8");
const SOURCE_ROOTS = ["app", "blocks", "components", "lib"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

type Node = { type?: string; start?: number; end?: number; [key: string]: unknown };

/** Every `cn(…)` call in a file whose arguments name a display size, as `file:offset`. */
function displayInCn(file: string): string[] {
  return displayInCnText(file, readFileSync(file, "utf8"));
}

function displayInCnText(file: string, text: string): string[] {
  if (!text.includes("text-display")) return [];
  const { program } = parseSync(file, text);
  const found: string[] = [];
  const visit = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    const current = node as Node;
    const callee = current.callee as Node | undefined;
    if (
      current.type === "CallExpression" &&
      callee?.type === "Identifier" &&
      callee.name === "cn" &&
      text.slice(current.start, current.end).includes("text-display")
    ) {
      found.push(`${path.relative(APP, file)}:${current.start}`);
    }
    for (const value of Object.values(current)) visit(value);
  };
  visit(program);
  return found;
}

/** The finder itself: a call over several lines is found, a plain class string is not. */
const SAMPLE = `const a = cn(\n  "heading",\n  "text-display-sm md:text-display",\n);\nconst b = "heading text-display";`;

describe("the display type step (D-196)", () => {
  it("is in the generated type scale, so Tailwind makes the two utilities", () => {
    expect(css).toMatch(/--text-display:\s*4rem;\s*--text-display--line-height:\s*4rem;/);
    expect(css).toMatch(
      /--text-display-sm:\s*2\.5rem;\s*--text-display-sm--line-height:\s*2\.75rem;/,
    );
  });

  it("is read as a colour by cn 0.5.2, which drops it or the colour beside it", () => {
    // When a cn upgrade keeps both classes, it knows the sizes: drop the rule in spec 07 and D-196
    // and this test with it.
    expect(cn("text-display-sm text-foreground")).toBe("text-foreground");
    expect(cn("text-muted-foreground text-display")).toBe("text-display");
  });

  it("finds a cn() call that names the step, and leaves a plain class string alone", () => {
    const { program } = parseSync("sample.tsx", SAMPLE);
    expect(program.body).toHaveLength(2);
    const file = path.join(APP, "tests/unit/__display-sample__.tsx");
    expect(displayInCnText(file, SAMPLE)).toHaveLength(1);
  });

  it("is never passed through cn() in the shop's code", () => {
    const calls = SOURCE_ROOTS.flatMap((root) => sourceFiles(path.join(APP, root))).flatMap(
      displayInCn,
    );
    expect(calls).toEqual([]);
  });
});
