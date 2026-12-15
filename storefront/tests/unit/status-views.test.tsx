import { renderToStaticMarkup } from "../support/render";
import { describe, expect, it, vi } from "vitest";

import type { NavCategory } from "@/lib/catalog/types";
import { en } from "@/messages/en";

// The 404 and error views of #232 (canvas page "Search and errors"): what each renders, server-side.
// The pages themselves (status codes, header and footer, the static shell) are browser-tested in
// tests/e2e/status-pages.spec.ts.

vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) => <a {...props} />,
}));
vi.mock("next/form", () => ({
  default: (props: Record<string, unknown>) => <form {...props} />,
}));
vi.mock("@/lib/catalog/server", () => ({ getNavigation: vi.fn() }));
vi.mock("@/lib/store/root", () => ({ storeLocale: vi.fn() }));

const { ErrorView } = await import("@/components/shell/error-view");
const { RegionErrorView } = await import("@/components/shell/hole-boundary");
const { TopCategoryLinks } = await import("@/components/shell/not-found-view");
const { SearchForm } = await import("@/components/search/search-form");
const { NotFoundMessage } = await import("@/components/shell/not-found-message");

const LONG = "Kundenzufriedenheitsgarantieversicherung";
const categories: NavCategory[] = [
  { uid: "w", name: "Women", path: "/women", children: [] },
  { uid: "l", name: LONG, path: "/long", children: [] },
];

describe("TopCategoryLinks", () => {
  const html = renderToStaticMarkup(<TopCategoryLinks categories={categories} label="Shop" />);

  it("is a labelled navigation landmark with a link per top category", () => {
    expect(html).toMatch(/<nav[^>]*aria-label="Shop"/);
    expect(html).toMatch(/<a[^>]*href="\/women"[^>]*>Women<\/a>/);
    expect(html).toContain('href="/long"');
  });

  it("draws each link as the design system's small outline button, its edge in input", () => {
    expect(html).toContain("border-input");
    expect(html).toContain("min-h-8");
    expect(html).not.toContain("border-transparent");
  });

  it("lets long names wrap", () => {
    expect(html).toContain(LONG);
    expect(html).toContain("wrap-label");
  });

  it("has no lead-in line: the 404 board draws the links straight under the search box", () => {
    expect(html).not.toContain("<p>");
  });

  it("renders nothing without categories", () => {
    expect(renderToStaticMarkup(<TopCategoryLinks categories={[]} label="Shop" />)).toBe("");
  });
});

describe("SearchForm on the not-found page", () => {
  const html = renderToStaticMarkup(<SearchForm variant="notFound" />);

  it("is a GET search form to /search?q= that works without the bundle", () => {
    expect(html).toMatch(/<form[^>]*role="search"/);
    expect(html).toMatch(/<form[^>]*action="\/search"/);
    expect(html).toMatch(/<input[^>]*name="q"/);
    expect(html).toContain(`>${en.search.label}</label>`);
  });

  it("uses the secondary button and the board's placeholder, as the canvas draws it", () => {
    expect(html).toContain("bg-secondary");
    expect(html).not.toContain("bg-primary");
    expect(html).toContain(`placeholder="${en.notFound.searchPlaceholder}"`);
  });
});

describe("NotFoundMessage, the route boundaries' body", () => {
  const html = renderToStaticMarkup(<NotFoundMessage />);

  it("has the heading, the text and the search box", () => {
    expect(html).toContain(`>${en.notFound.title}</h1>`);
    expect(html).toContain(en.notFound.body);
    expect(html).toMatch(/<form[^>]*role="search"/);
  });

  it("shows no status figure, since the response can be a 200, and no category list", () => {
    expect(html).not.toContain(`>${en.notFound.status}<`);
    expect(html).not.toContain("<nav");
  });
});

describe("ErrorView", () => {
  const html = renderToStaticMarkup(<ErrorView retry={() => {}} />);

  it("has a neutral label hidden from assistive technology, no status, the title, a retry and a link home", () => {
    expect(html).toMatch(new RegExp(`<p aria-hidden="true"[^>]*>${en.error.label}</p>`));
    expect(html).not.toContain(">500<");
    expect(html).toContain(`>${en.error.title}</h1>`);
    expect(html).toContain(en.error.body);
    expect(html).toMatch(new RegExp(`<button[^>]*type="button"[^>]*>${en.error.retry}</button>`));
    expect(html).toMatch(new RegExp(`<a[^>]*href="/"[^>]*>${en.error.home}</a>`));
  });
});

describe("RegionErrorView", () => {
  it("shows the region's error and its own retry", () => {
    const html = renderToStaticMarkup(<RegionErrorView unavailable={false} retry={() => {}} />);
    expect(html).toContain('data-region-error="error"');
    expect(html).toContain(en.error.region);
    expect(html).toMatch(new RegExp(`<button[^>]*>${en.error.retry}</button>`));
    expect(html).toContain('aria-hidden="true"');
  });

  it("in a narrow row, shows the icon and the retry, the message for screen readers only", () => {
    const html = renderToStaticMarkup(
      <RegionErrorView unavailable={false} retry={() => {}} compact />,
    );
    expect(html).toContain(`<span class="sr-only">${en.error.region}</span>`);
    expect(html).toMatch(new RegExp(`<button[^>]*>${en.error.retry}</button>`));
    expect(html).toMatch(/^<div data-region-error="error" class="flex shrink-0 /);
  });

  it("says when Magento is unavailable", () => {
    const html = renderToStaticMarkup(<RegionErrorView unavailable retry={() => {}} />);
    expect(html).toContain('data-region-error="unavailable"');
    expect(html).toContain(en.unavailable.region);
  });
});
