import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BUTTON_SIZES, BUTTON_VARIANTS, buttonVariants } from "@/components/ui/button-variants";

import TODAY from "./button-variants.classes.json";

// The one set of button classes (#347): `cva`'s variants (D-120), joined without tailwind-merge, so
// no two parts may set the same property, and the module imports only `cva` (spec 07 sections 4
// and 7).

/** The property group a utility sets, by its prefix, for the groups the parts could collide on. */
const GROUPS: [string, RegExp][] = [
  ["background", /^bg-(?!clip)/],
  ["text colour", /^text-(?!xs|sm|base|lg|\[\d|left|center|right)/],
  ["font size", /^text-(xs|sm|base|lg|\[\d)/],
  ["alignment", /^text-(left|center|right)$/],
  ["weight", /^font-(normal|medium|semibold|bold)$/],
  // `border` alone and its widths and sides (`border-2`, `border-x`, `border-t-0`) are not colours.
  ["edge colour", /^border-(?!(?:[xytblrse](?:-|$)|\d|\[\d))/],
  ["radius", /^rounded/],
  ["height", /^(min-h-|h-|size-)/],
  ["padding x", /^(px-|p-)/],
  ["padding y", /^(py-|p-)/],
  ["gap", /^gap-/],
  ["line height", /^leading-/],
  ["icon size", /^\[&_svg:not/],
];

function groups(classes: string): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const token of classes.split(/\s+/)) {
    for (const [name, pattern] of GROUPS) {
      if (!pattern.test(token)) continue;
      found.set(name, [...(found.get(name) ?? []), token]);
    }
  }
  return found;
}

describe("the property groups", () => {
  it("catches a part set twice, colours that start like a side included", () => {
    for (const twice of [
      "border-transparent border-background",
      "border-input border-transparent",
      "bg-primary bg-secondary",
      "px-2 px-3",
    ]) {
      expect(
        [...groups(twice).values()].some((tokens) => tokens.length > 1),
        twice,
      ).toBe(true);
    }
    for (const once of [
      "border border-input",
      "border-x border-transparent",
      "border-t-0 border-b",
    ]) {
      expect(groups(once).get("edge colour") ?? [], once).toHaveLength(
        once === "border-t-0 border-b" ? 0 : 1,
      );
    }
  });
});

describe("buttonVariants", () => {
  it("sets each property once in every variant and size", () => {
    for (const variant of BUTTON_VARIANTS) {
      for (const size of BUTTON_SIZES) {
        const classes = buttonVariants({ variant, size });
        for (const [name, tokens] of groups(classes)) {
          expect(tokens, `${variant}/${size}: ${name}`).toHaveLength(1);
        }
        expect(classes.split(/\s+/).length).toBe(new Set(classes.split(/\s+/)).size);
      }
    }
  });

  it("draws the design system's sizes and the default variant", () => {
    expect(buttonVariants()).toBe(buttonVariants({ variant: "default", size: "default" }));
    expect(buttonVariants()).toContain("bg-primary");
    expect(buttonVariants({ size: "sm" })).toContain("min-h-8");
    expect(buttonVariants()).toContain("min-h-9");
    expect(buttonVariants({ size: "lg" })).toContain("min-h-11");
    expect(buttonVariants({ size: "icon" })).toContain("size-9");
    expect(buttonVariants({ size: "icon-sm" })).toContain("size-7");
    for (const variant of BUTTON_VARIANTS) {
      expect(buttonVariants({ variant })).toContain("rounded-md");
      expect(buttonVariants({ variant })).toContain("wrap-label");
    }
  });

  it("gives the filter chip weight 400, start-aligned, and every other variant weight 500", () => {
    const chip = buttonVariants({ variant: "filter", size: "sm" });
    expect(chip).toContain("font-normal");
    expect(chip).toContain("text-left");
    expect(chip).toContain("border-input");
    for (const variant of BUTTON_VARIANTS.filter((name) => name !== "filter")) {
      expect(buttonVariants({ variant })).toContain("font-medium");
    }
  });

  it("draws the ghost button in foreground and the link with no padding at the sides", () => {
    expect(buttonVariants({ variant: "ghost" })).toContain("text-foreground");
    const link = buttonVariants({ variant: "link" });
    expect(link).toContain("underline-offset-3");
    expect(link).not.toMatch(/(^|\s)px-/);
    expect(buttonVariants({ variant: "outline" })).toContain("px-3.5");
  });

  it("appends a caller's classes as they are", () => {
    expect(buttonVariants({ size: "lg", className: "w-full" })).toBe(
      `${buttonVariants({ size: "lg" })} w-full`,
    );
  });

  it("gives every variant and size exactly the classes of the hand-written version (#349)", () => {
    // `button-variants.classes.json` holds #347's output for every combination, the defaults
    // included, so the move to `cva` changes no page. Since then: the destructive tint is mixed into
    // the page, as the design system's (#71).
    const now: Record<string, string> = {};
    for (const variant of [undefined, ...BUTTON_VARIANTS]) {
      for (const size of [undefined, ...BUTTON_SIZES]) {
        now[`${variant ?? "-"}/${size ?? "-"}`] = buttonVariants({ variant, size });
      }
    }
    expect(now).toEqual(TODAY);
  });

  it("imports only cva, so the light modules can use it without tailwind-merge", () => {
    const source = readFileSync(join(__dirname, "../../components/ui/button-variants.ts"), "utf8");
    const imports = [...source.matchAll(/^\s*import\s.*?from\s+"([^"]+)"/gm)].map((m) => m[1]);
    expect(imports).toEqual(["class-variance-authority"]);
    expect(source).not.toMatch(/\brequire\(/);
  });
});
