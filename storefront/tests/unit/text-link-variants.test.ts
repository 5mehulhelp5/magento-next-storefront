import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { TEXT_LINK_SIZES, textLinkVariants } from "@/components/ui/text-link-variants";

// The boards' text link (`wf-link`, #397): one definition, `cva`'s (D-120), joined without
// tailwind-merge, so the module imports only `cva` (spec 07 section 4).

/** The classes of each size: a change to the module that changes one is seen. */
const TODAY = {
  default:
    "underline underline-offset-3 outline-none not-disabled:not-aria-disabled:cursor-pointer not-disabled:not-aria-disabled:hover:decoration-2 focus-visible:focus-ring disabled:opacity-50 aria-disabled:opacity-50",
  sm: "underline underline-offset-3 outline-none not-disabled:not-aria-disabled:cursor-pointer not-disabled:not-aria-disabled:hover:decoration-2 focus-visible:focus-ring disabled:opacity-50 aria-disabled:opacity-50 text-[13px]",
};

describe("textLinkVariants", () => {
  it("gives each size its classes, the default with no size of its own", () => {
    expect(textLinkVariants()).toBe(TODAY.default);
    for (const size of TEXT_LINK_SIZES) expect(textLinkVariants({ size })).toBe(TODAY[size]);
  });

  it("draws the boards' link: underlined 3 px below, no box, no weight, no colour", () => {
    for (const size of TEXT_LINK_SIZES) {
      const tokens = textLinkVariants({ size }).split(" ");
      expect(tokens).toContain("underline");
      expect(tokens).toContain("underline-offset-3");
      expect(tokens.length).toBe(new Set(tokens).size);
      for (const token of tokens) {
        expect(token).not.toMatch(
          /^(inline-flex|flex|border|rounded|min-h-|px-|py-|font-|text-(foreground|center)|leading-)/,
        );
      }
    }
  });

  it("appends a caller's classes as they are", () => {
    expect(textLinkVariants({ size: "sm", className: "ml-auto" })).toBe(`${TODAY.sm} ml-auto`);
    expect(textLinkVariants({ className: "figure font-medium" })).toBe(
      `${TODAY.default} figure font-medium`,
    );
  });

  it("imports only cva, so the menu drawer every shop route loads can use it", () => {
    const source = readFileSync(
      join(__dirname, "../../components/ui/text-link-variants.ts"),
      "utf8",
    );
    const imports = [...source.matchAll(/^\s*import\s.*?from\s+"([^"]+)"/gm)].map((m) => m[1]);
    expect(imports).toEqual(["class-variance-authority"]);
  });
});
