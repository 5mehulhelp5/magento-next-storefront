import { renderToStaticMarkup } from "../support/render";
import { describe, expect, it, vi } from "vitest";

import { ListingStoreProvider } from "@/components/listing/listing-store";
import { ListingTotal, ListingTotalPlaceholder } from "@/components/listing/listing-total";
import { TilePrice } from "@/components/listing/tile-price";
import { DEFAULT_LISTING_PARAMS } from "@/lib/catalog/listing";
import type { ListingSort, ProductTile } from "@/lib/catalog/types";
import { translator } from "@/lib/i18n/messages";
import { en } from "@/messages/en";

vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) => <a {...props} />,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/ui/image", () => ({
  Image: ({ alt, src }: { alt: string; src: string }) => <span data-image={src} data-alt={alt} />,
}));

const { ProductCard } = await import("@/components/listing/product-card");
const { FilterPanel } = await import("@/components/listing/filter-panel");
const { ListingCount } = await import("@/components/listing/listing-store");
const { SortControl } = await import("@/components/listing/sort-control");
const { ActiveFilters } = await import("@/components/listing/active-filters");
const { pageWindow } = await import("@/lib/format/page-window");
const { ListingPagination, pageRange } = await import("@/components/listing/listing-pagination");
const { emptyMessage, ListingEmpty } = await import("@/components/listing/listing-empty");

const t = translator("en-US");
const money = { locale: "en-US", currency: "USD" };
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("TilePrice", () => {
  const render = (minimum: number, maximum: number, regular: number) =>
    text(
      renderToStaticMarkup(<TilePrice price={{ minimum, maximum, regular }} money={money} t={t} />),
    );

  it("shows Magento's price as it is", () => {
    expect(render(25, 25, 25)).toBe("$25.00");
  });

  it("says From when variants differ in price", () => {
    expect(render(50, 55, 50)).toBe(`${en.product.priceFrom} $50.00`);
  });

  it("strikes nothing through on a From price: the regular price may be another variant's", () => {
    const html = renderToStaticMarkup(
      <TilePrice price={{ minimum: 40, maximum: 50, regular: 50 }} money={money} t={t} />,
    );
    expect(html).not.toMatch(/<s[ >]/);
    expect(text(html)).toBe(`${en.product.priceFrom} $40.00`);
  });

  it("strikes the regular price through when the price is reduced", () => {
    const html = renderToStaticMarkup(
      <TilePrice price={{ minimum: 47.4, maximum: 47.4, regular: 79 }} money={money} t={t} />,
    );
    expect(html).toMatch(/<s[^>]*>.*\$79\.00<\/s>/);
    expect(text(html)).toBe(`$47.40 ${en.product.regularPrice} $79.00`);
  });
});

describe("ProductCard", () => {
  const product: ProductTile = {
    uid: "MQ==",
    sku: "E2E-CONFIG",
    name: "E2E Configurable",
    urlKey: "e2e-configurable",
    image: {
      url: "http://api.shop.test:8180/media/catalog/product/a.png",
      label: "E2E Configurable",
    },
    price: { minimum: 50, maximum: 55, regular: 50 },
    attributes: [
      { code: "material", label: "Material", value: "Linen" },
      { code: "fit", label: "Fit", value: "Relaxed" },
    ],
    swatches: {
      label: "Colour",
      values: ["Black", "Tartan", "Sand", "Sky", "Olive", "Rust", "Plum"].map((label, index) => ({
        uid: `u${index}`,
        label,
        color: index === 1 ? null : "#123456",
        image: index === 1 ? "http://api.shop.test:8180/media/attribute/swatch/t.png" : null,
      })),
    },
  };
  const html = renderToStaticMarkup(<ProductCard product={product} money={money} t={t} />);

  it("links the name to the product's URL, once", () => {
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="/e2e-configurable"');
  });

  it("does not repeat the name as the image's alt text", () => {
    expect(html).toMatch(/data-alt=""/);
  });

  it("names its swatches, shows image swatches as dots, and sums up the rest", () => {
    expect(html).toContain('aria-label="Colour"');
    expect(html).toContain("background-color:#123456");
    expect(html).toContain('title="Tartan"');
    expect(html).toContain('data-image="http://api.shop.test:8180/media/attribute/swatch/t.png"');
    expect(text(html)).toContain("Tartan");
    expect(text(html)).toContain(t("listing.moreSwatchesLabel", { count: 2 }));
    expect(text(html)).not.toContain("Plum");
  });
});

describe("ProductCard's attributes", () => {
  const base: ProductTile = {
    uid: "Mg==",
    sku: "E2E-SIMPLE",
    name: "E2E Simple",
    urlKey: "e2e-simple",
    image: null,
    price: { minimum: 25, maximum: 25, regular: 25 },
    attributes: [],
    swatches: null,
  };
  const attribute = (code: string, value: string) => ({ code, label: code, value });
  const details = (product: ProductTile) =>
    renderToStaticMarkup(<ProductCard product={product} money={money} t={t} />).match(
      /<p data-slot="product-card-details"[^>]*>([^<]*)<\/p>/,
    )?.[1] ?? null;

  it("joins the values Magento lists, in its order, as the board draws them", () => {
    const attributes = [attribute("material", "Linen"), attribute("fit", "Relaxed")];
    expect(details({ ...base, attributes })).toBe("Linen · Relaxed");
  });

  it("shows what the product has, and no line when it has none", () => {
    expect(details({ ...base, attributes: [attribute("material", "Leather")] })).toBe("Leather");
    expect(details(base)).toBeNull();
  });

  it("shows no stock badge: tiles are cached, stock is read at request time", () => {
    const markup = renderToStaticMarkup(
      <ProductCard
        product={{ ...base, attributes: [attribute("material", "Linen")] }}
        money={money}
        t={t}
      />,
    );
    expect(markup).not.toMatch(/stock|sold out|in stock/i);
  });
});

describe("filter panel swatches", () => {
  const facets = [
    {
      code: "color",
      label: "Colour",
      options: [
        { label: "Black", value: "4", count: 2, swatch: { color: "#1C1C1C", image: null } },
        {
          label: "Tartan",
          value: "6",
          count: 1,
          swatch: { color: null, image: "http://api.shop.test:8180/media/t.png" },
        },
        { label: "Plain", value: "7", count: 1, swatch: null },
      ],
    },
  ] as const;
  const html = renderToStaticMarkup(
    <ListingStoreProvider
      initial={{ params: DEFAULT_LISTING_PARAMS, totalCount: 4, facets: [...facets] }}
    >
      <FilterPanel money={money} path="/women" />
    </ListingStoreProvider>,
  );

  it("draws a colour or an image beside the option's name, and nothing without one", () => {
    // The colour dot; the image goes through the shop's Image, which the tests replace with a span.
    expect(html.match(/data-slot="facet-swatch"/g)).toHaveLength(1);
    expect(html.match(/data-image=/g)).toHaveLength(1);
    expect(html).toContain("background-color:#1C1C1C");
    expect(html).toContain('data-image="http://api.shop.test:8180/media/t.png"');
    expect(text(html)).toContain("Plain");
  });
});

describe("listing store readers", () => {
  const state = {
    params: DEFAULT_LISTING_PARAMS,
    totalCount: 1,
    facets: [
      { code: "price", label: "Price", options: [{ label: "10-20", value: "10_20", count: 3 }] },
      { code: "color", label: "Colour", options: [{ label: "Black", value: "4", count: 1200 }] },
    ],
  };
  const html = renderToStaticMarkup(
    <ListingStoreProvider initial={state}>
      <ListingCount />
      <FilterPanel money={money} />
    </ListingStoreProvider>,
  );

  it("render the provider's initial state in the server HTML", () => {
    expect(text(html)).toContain(t("listing.countOne", { count: 1 }));
    expect(html).toContain('data-facet="color"');
    expect(text(html)).toContain("Black 1,200");
  });

  it("format the price facet's ranges in the store's currency", () => {
    expect(text(html)).toContain("$10.00 – $20.00");
  });
});

describe("filter panel links", () => {
  const facets = [
    { code: "price", label: "Price", options: [{ label: "10-20", value: "10_20", count: 3 }] },
    {
      code: "color",
      label: "Colour",
      options: [
        { label: "Black", value: "4", count: 2 },
        { label: "White", value: "5", count: 1 },
      ],
    },
  ];
  const render = (filters: Record<string, string[]>, sort: ListingSort | null = null) =>
    renderToStaticMarkup(
      <ListingStoreProvider initial={{ params: { page: 3, sort, filters }, totalCount: 3, facets }}>
        <FilterPanel money={money} path="/women" />
      </ListingStoreProvider>,
    );

  it("adds an option to the current state, back on page 1, keeping the sort", () => {
    const html = render({ color: ["5"] }, { field: "price", direction: "DESC" });
    expect(html).toContain('href="/women?color=4,5&amp;sort=price&amp;dir=desc"');
    expect(html).toContain('href="/women?color=5&amp;price=10-20&amp;sort=price&amp;dir=desc"');
  });

  it("marks an active option and removes it when followed", () => {
    const html = render({ color: ["5"] });
    const active = /<a [^>]*aria-current="true"[^>]*>/.exec(html)?.[0];
    expect(active).toContain('href="/women"');
  });

  it("opens the first five facets, and a later one with an active filter", () => {
    const many = Array.from({ length: 7 }, (_, index) => ({
      code: `f${index}`,
      label: `Facet ${index}`,
      options: [{ label: `Option ${index}`, value: String(index), count: 1 }],
    }));
    const html = renderToStaticMarkup(
      <ListingStoreProvider
        initial={{
          params: { page: 1, sort: null, filters: { f6: ["6"] } },
          totalCount: 1,
          facets: many,
        }}
      >
        <FilterPanel money={money} path="/women" />
      </ListingStoreProvider>,
    );
    const open = [...html.matchAll(/<details([^>]*) data-facet="(f\d)"([^>]*)>/g)].map(
      ([, before, code, after]) => [code, `${before} ${after}`.includes(' open=""')],
    );
    expect(open).toEqual([
      ["f0", true],
      ["f1", true],
      ["f2", true],
      ["f3", true],
      ["f4", true],
      ["f5", false],
      ["f6", true],
    ]);
  });

  it("folds a facet's options past the eighth behind “Show N more”, open when one is active", () => {
    const colours = {
      code: "color",
      label: "Colour",
      options: Array.from({ length: 11 }, (_, index) => ({
        label: `Colour ${index}`,
        value: String(index),
        count: 1,
      })),
    };
    const panel = (filters: Record<string, string[]>) =>
      renderToStaticMarkup(
        <ListingStoreProvider
          initial={{ params: { page: 1, sort: null, filters }, totalCount: 1, facets: [colours] }}
        >
          <FilterPanel money={money} path="/women" />
        </ListingStoreProvider>,
      );
    const closed = panel({});
    expect(text(closed)).toContain(t("listing.facetMore", { count: 3 }));
    expect(closed).toMatch(/<details data-slot="facet-more"(?![^>]* open)[^>]*>/);
    expect(closed.match(/data-slot="filter-option"/g)).toHaveLength(11);
    expect(panel({ color: ["9"] })).toMatch(/<details data-slot="facet-more"[^>]* open/);
  });

  it("are labels without a path", () => {
    const html = renderToStaticMarkup(
      <ListingStoreProvider initial={{ params: DEFAULT_LISTING_PARAMS, totalCount: 3, facets }}>
        <FilterPanel money={money} />
      </ListingStoreProvider>,
    );
    expect(html).not.toContain("<a");
  });
});

describe("SortControl", () => {
  const sorts = [
    { label: "Position", value: "position" },
    { label: "Product Name", value: "name" },
    { label: "Price", value: "price" },
  ];
  const html = renderToStaticMarkup(
    <ListingStoreProvider
      initial={{
        params: { page: 2, sort: { field: "price", direction: "ASC" }, filters: { color: ["4"] } },
        totalCount: 0,
        facets: [],
      }}
    >
      <SortControl sorts={sorts} defaultSort="position" path="/women" />
    </ListingStoreProvider>,
  );

  it("offers the default once and every other field both ways, as links that keep the filters", () => {
    expect(html).toContain('href="/women?color=4"');
    expect(html).toContain('href="/women?color=4&amp;sort=name"');
    expect(html).toContain('href="/women?color=4&amp;sort=name&amp;dir=desc"');
    expect(html).toContain('href="/women?color=4&amp;sort=price&amp;dir=desc"');
    expect(text(html)).toContain(t("listing.sortCurrent", { sort: t("listing.sortPriceAsc") }));
  });

  it("offers a default choice when the listing names no default sort", () => {
    const html = renderToStaticMarkup(
      <ListingStoreProvider initial={{ params: DEFAULT_LISTING_PARAMS, totalCount: 0, facets: [] }}>
        <SortControl sorts={sorts.slice(1)} defaultSort={null} path="/search" query={{ q: "x" }} />
      </ListingStoreProvider>,
    );
    expect(text(html)).toContain(t("listing.sortCurrent", { sort: t("listing.sortDefault") }));
    expect(html).toContain('href="/search?q=x"');
  });

  it("is a disclosure that needs no script", () => {
    // In its place in the toolbar (a box around it, absent with it).
    expect(html).toMatch(/^<div><details/);
  });
});

describe("ActiveFilters", () => {
  const facets = [
    { code: "color", label: "Colour", options: [{ label: "Black", value: "4", count: 2 }] },
  ];
  const html = renderToStaticMarkup(
    <ActiveFilters
      path="/women"
      params={{
        page: 2,
        sort: { field: "name", direction: "ASC" },
        filters: { color: ["4", "9"], price: ["10-20"] },
      }}
      facets={facets}
      money={money}
      t={t}
    />,
  );

  it("links each chip to the listing without it, keeping the rest and the sort", () => {
    expect(html).toContain('href="/women?color=9&amp;price=10-20&amp;sort=name"');
    expect(html).toContain('href="/women?color=4,9&amp;sort=name"');
    expect(html).toContain('aria-label="Remove filter Colour: Black"');
    expect(text(html)).toContain("Colour: Black");
    expect(text(html)).toContain("$10.00 – $20.00");
  });

  it("labels an option no facet lists by its value", () => {
    expect(html).toContain('aria-label="Remove filter Colour: 9"');
  });
});

describe("ListingPagination", () => {
  it("shows the first, the last and the current page's neighbours", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(5, 12)).toEqual([1, null, 4, 5, 6, null, 12]);
    expect(pageWindow(12, 12)).toEqual([1, null, 11, 12]);
  });

  it("links the pages with the current filters and sort", () => {
    const html = renderToStaticMarkup(
      <ListingPagination
        path="/women"
        params={{ page: 2, sort: null, filters: { color: ["4"] } }}
        lastPage={3}
        t={t}
      />,
    );
    expect(html).toContain('href="/women?color=4"');
    expect(html).toContain('href="/women?color=4&amp;p=3"');
    expect(html).toMatch(/aria-current="page"[^>]*>2</);
  });

  it("leads back from a page beyond the last, with no page current (#209)", () => {
    const html = renderToStaticMarkup(
      <ListingPagination
        path="/women"
        params={{ page: 9, sort: null, filters: {} }}
        lastPage={3}
        t={t}
      />,
    );
    expect(html).toContain('href="/women"');
    expect(html).toContain('href="/women?p=3"');
    expect(html).toMatch(/rel="prev"[^>]*href="\/women\?p=3"|href="\/women\?p=3"[^>]*rel="prev"/);
    expect(html).not.toContain("aria-current");
    expect(html).not.toContain('rel="next"');
  });

  it("writes the products a page shows below the links, except beyond the last page", () => {
    expect(pageRange(1, 24, 46)).toEqual({ from: 1, to: 24 });
    expect(pageRange(2, 24, 46)).toEqual({ from: 25, to: 46 });
    expect(pageRange(3, 24, 46)).toBeNull();
    const html = (page: number) =>
      renderToStaticMarkup(
        <ListingPagination
          path="/women"
          params={{ page, sort: null, filters: {} }}
          lastPage={2}
          t={t}
          range={{ total: 1046, pageSize: 24, locale: "en-US" }}
        />,
      );
    expect(html(2)).toMatch(/data-slot="listing-range"[^>]*>25–48 of 1,046</);
    expect(html(9)).not.toContain("listing-range");
  });

  it("renders nothing for one page", () => {
    expect(
      renderToStaticMarkup(
        <ListingPagination path="/women" params={DEFAULT_LISTING_PARAMS} lastPage={1} t={t} />,
      ),
    ).toBe("");
  });
});

describe("ListingEmpty", () => {
  it("states the reason as a heading, with the hint and the way on", () => {
    const html = renderToStaticMarkup(
      <ListingEmpty title={en.listing.noResults} body="Remove a filter.">
        <button type="button">{en.listing.clearAllFilters}</button>
      </ListingEmpty>,
    );
    expect(html).toMatch(
      /<h2 data-slot="listing-empty"[^>]*>No products match these filters\.<\/h2>/,
    );
    expect(html).toContain("Remove a filter.");
    expect(html).toContain(`<button type="button">${en.listing.clearAllFilters}</button>`);
    expect(html).toContain("lucide-search");
  });
});

describe("emptyMessage", () => {
  const params = (page: number, filters: Record<string, string[]> = {}) => ({
    page,
    sort: null,
    filters,
  });

  it("tells filters that match nothing from a page past the last (D-082)", () => {
    expect(emptyMessage(params(1, { color: ["22"] }), 0)).toBe("listing.noResults");
    // Products match: Magento counts 25, the page asked for is past the last.
    expect(emptyMessage(params(9, { color: ["4"] }), 25)).toBe("listing.pageEmpty");
    expect(emptyMessage(params(9), 50)).toBe("listing.pageEmpty");
    expect(emptyMessage(params(1), 0)).toBe("category.empty");
  });
});

describe("ListingTotal's placeholder", () => {
  it("holds the count's box: its line's height and a two-digit count's width (#296)", () => {
    const count = renderToStaticMarkup(<ListingTotal count={46} locale="en-US" t={t} />);
    const placeholder = renderToStaticMarkup(<ListingTotalPlaceholder />);
    // The figure font is monospace: "46 products" is 11 characters, 11ch.
    expect(text(count)).toHaveLength(11);
    expect(count).toContain('class="figure-sm"');
    expect(placeholder).toContain('class="figure-sm inline-block h-lh w-[11ch]"');
    expect(placeholder).toContain('aria-hidden="true"');
  });
});
