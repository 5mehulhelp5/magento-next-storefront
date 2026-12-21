import { readFile } from "node:fs/promises";

import { renderToStaticMarkup } from "react-dom/server";
import { parseSync } from "oxc-parser";
import { describe, expect, it, vi } from "vitest";

import { UNAVAILABLE_DIGEST_PREFIX } from "@/components/shell/unavailable-digest";
import { STATUS_HEADING, STATUS_MAIN, STATUS_SECTION } from "@/components/shell/status-frame";
import { buttonVariants } from "@/components/ui/button-variants";
import { en } from "@/messages/en";

// app/global-error.tsx imports only its stylesheet and two shell modules that import nothing, so it
// stays a small chunk on every page (#375): it repeats the catalogue's English strings and the
// button classes. This checks each copy against its source, and the imports.

vi.mock("@/app/styles/tokens.css", () => ({}));
const { default: GlobalError } = await import("@/app/global-error");

/**
 * Every module a file loads, parsed with oxc (as `check:rules` parses): import and `export … from`
 * declarations however they are wrapped, `import()`, `require()` and `import x = require()`.
 */
async function specifiers(relative: string): Promise<string[]> {
  const path = new URL(`../../${relative}`, import.meta.url);
  const { program, errors } = parseSync(relative, await readFile(path, "utf8"), {
    astType: "ts",
  });
  expect(errors).toEqual([]);
  const found: string[] = [];
  const text = (node: unknown) =>
    typeof node === "object" && node !== null && "value" in node ? String(node.value) : "?";
  const visit = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (typeof node !== "object" || node === null) return;
    const n = node as Record<string, unknown> & { type?: string };
    if (
      (n.type === "ImportDeclaration" ||
        n.type === "ExportNamedDeclaration" ||
        n.type === "ExportAllDeclaration") &&
      n.source
    ) {
      found.push(text(n.source));
    } else if (n.type === "ImportExpression") {
      found.push(text(n.source));
    } else if (n.type === "TSExternalModuleReference") {
      found.push(text(n.expression));
    } else if (
      n.type === "CallExpression" &&
      (n.callee as { type?: string; name?: string })?.name === "require"
    ) {
      found.push(text((n.arguments as unknown[])[0]));
    }
    for (const [key, value] of Object.entries(n)) {
      if (key !== "parent") visit(value);
    }
  };
  visit(program);
  return found;
}

const tokens = (value: string) => [...new Set(value.split(/\s+/).filter(Boolean))].toSorted();
const classOf = (html: string, pattern: RegExp) => {
  const match = html.match(pattern);
  if (!match?.[1]) throw new Error(`no element matches ${pattern}`);
  return tokens(match[1].replaceAll("&amp;", "&").replaceAll("&#x27;", "'"));
};

describe("GlobalError", () => {
  const html = renderToStaticMarkup(<GlobalError error={new Error("boom")} retry={() => {}} />);

  it("imports only its stylesheet and the two shell modules", async () => {
    expect((await specifiers("app/global-error.tsx")).toSorted()).toEqual([
      "./styles/tokens.css",
      "@/components/shell/status-frame",
      "@/components/shell/unavailable-digest",
    ]);
  });

  it("imports shell modules that themselves import nothing", async () => {
    expect(await specifiers("components/shell/status-frame.ts")).toEqual([]);
    expect(await specifiers("components/shell/unavailable-digest.ts")).toEqual([]);
  });

  it("shows the error view's English strings", () => {
    expect(html).toContain('<html lang="en">');
    expect(html).toContain(`<title>${en.error.title}</title>`);
    expect(html).toContain(`>${en.error.label}</p>`);
    expect(html).toContain(`>${en.error.title}</h1>`);
    expect(html).toContain(`>${en.error.body}</p>`);
    expect(html).toContain(`>${en.error.retry}</button>`);
    expect(html).toMatch(new RegExp(`<a href="/"[^>]*>${en.error.home}</a>`));
  });

  it("draws the status frame of status-frame.ts", () => {
    expect(classOf(html, /<main data-template="error" class="([^"]+)"/)).toEqual(
      tokens(STATUS_MAIN),
    );
    expect(classOf(html, /<section class="([^"]+)"/)).toEqual(tokens(STATUS_SECTION));
    expect(classOf(html, /<h1 class="([^"]+)"/)).toEqual(tokens(STATUS_HEADING));
  });

  it("draws the retry and home buttons as buttonVariants' secondary and ghost", () => {
    expect(classOf(html, /<button type="button" class="([^"]+)"/)).toEqual(
      tokens(buttonVariants({ variant: "secondary" })),
    );
    expect(classOf(html, /<a href="\/" class="([^"]+)"/)).toEqual(
      tokens(buttonVariants({ variant: "ghost" })),
    );
  });

  it("shows the unavailable view for an error with the unavailable digest", () => {
    const error = Object.assign(new Error("down"), { digest: `${UNAVAILABLE_DIGEST_PREFIX}x` });
    const view = renderToStaticMarkup(<GlobalError error={error} retry={() => {}} />);
    expect(view).toContain(`<title>${en.unavailable.title}</title>`);
    expect(view).toContain('<main data-template="unavailable"');
    expect(view).toContain(`>${en.unavailable.title}</h1>`);
    expect(view).toContain(`>${en.unavailable.body}</p>`);
    expect(view).toContain(`>${en.error.retry}</button>`);
    expect(view).not.toContain("<a ");
  });
});
