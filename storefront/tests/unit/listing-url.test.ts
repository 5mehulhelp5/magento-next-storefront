import { describe, expect, it, vi } from "vitest";

import {
  DEFAULT_LISTING_PARAMS,
  facetCountParams,
  panelFacets,
  readFacetCounts,
} from "@/lib/catalog/listing";
import {
  buildListingUrl,
  filterValue,
  hasFilterParams,
  isRefined,
  lastListingPage,
  parseListingParams,
  priceRange,
  removeFilter,
  toggleFilter,
  toMagentoFilter,
  toMagentoSort,
} from "@/lib/catalog/listing-url";
import { hasListingParams } from "@/lib/catalog/request";

const codes = ["price", "color", "size", "category_uid"];
const options = { sorts: ["position", "name", "price"], defaultSort: "position" };
const parse = (query: string) => parseListingParams(new URLSearchParams(query), codes, options);

describe("parseListingParams", () => {
  it("reads page, sort, direction and filters", () => {
    expect(parse("color=17,4&p=2&sort=price&dir=desc&price=10-20")).toEqual({
      page: 2,
      sort: { field: "price", direction: "DESC" },
      filters: { color: ["17", "4"], price: ["10-20"] },
    });
  });

  it("drops parameters that are not filters of the listing, and unknown sorts", () => {
    expect(parse("foo=1&brand=3&utm_source=x&sort=rating")).toEqual({
      page: 1,
      sort: null,
      filters: {},
    });
  });

  it("treats the default sort, in either direction, as no sort", () => {
    expect(parse("sort=position").sort).toBeNull();
    expect(parse("sort=position&dir=desc").sort).toBeNull();
  });

  it("keeps only the allowed values of a restricted filter", () => {
    const params = parseListingParams(
      new URLSearchParams("category_uid=NA%3D%3D,OTk%3D&color=99"),
      codes,
      { allowedValues: { category_uid: ["NA=="] } },
    );
    expect(params.filters).toEqual({ category_uid: ["NA=="], color: ["99"] });
  });

  it("falls back to page 1 for a page that is not a positive integer", () => {
    for (const p of ["0", "-1", "abc", "1.5", "99999999"]) expect(parse(`p=${p}`).page).toBe(1);
  });

  it("orders and deduplicates option values, and drops malformed ones", () => {
    expect(parse("color=9,4,9,&color=<x>&size=31").filters).toEqual({
      color: ["4", "9"],
      size: ["31"],
    });
  });

  it("keeps one well-formed price range", () => {
    expect(parse("price=abc").filters).toEqual({});
    expect(parse("price=-").filters).toEqual({});
    expect(parse("price=100-").filters).toEqual({ price: ["100-"] });
    expect(parse("price=10-20,30-40").filters).toEqual({ price: ["30-40"] });
  });

  it("accepts category uids, which are base64", () => {
    expect(parse("category_uid=NA%3D%3D").filters).toEqual({ category_uid: ["NA=="] });
  });

  it("reads a page's resolved searchParams too", () => {
    expect(parseListingParams({ color: ["4", "5"], p: "2" }, codes, options)).toEqual({
      page: 2,
      sort: null,
      filters: { color: ["4", "5"] },
    });
  });
});

describe("buildListingUrl", () => {
  it("writes filters by code, then sort, direction and page, in one order", () => {
    expect(
      buildListingUrl("/women", {
        page: 3,
        sort: { field: "price", direction: "DESC" },
        filters: { size: ["31"], color: ["4", "17"] },
      }),
    ).toBe("/women?color=4,17&size=31&sort=price&dir=desc&p=3");
  });

  it("leaves page 1, the ascending direction and empty filters out", () => {
    expect(
      buildListingUrl("/women", {
        page: 1,
        sort: { field: "name", direction: "ASC" },
        filters: { color: [] },
      }),
    ).toBe("/women?sort=name");
    expect(buildListingUrl("/women", { page: 1, sort: null, filters: {} })).toBe("/women");
  });

  it("keeps the listing's own parameters first", () => {
    expect(
      buildListingUrl("/search", { page: 2, sort: null, filters: {} }, { q: "red dress" }),
    ).toBe("/search?q=red%20dress&p=2");
  });

  it("encodes values", () => {
    expect(
      buildListingUrl("/women", { page: 1, sort: null, filters: { category_uid: ["NA=="] } }),
    ).toBe("/women?category_uid=NA%3D%3D");
  });

  it("round-trips through the parser to the same URL", () => {
    const url = "/women?category_uid=NA%3D%3D&color=4,9&price=10-20&sort=name&dir=desc&p=2";
    const query = url.split("?")[1] ?? "";
    expect(buildListingUrl("/women", parse(query))).toBe(url);
    expect(
      buildListingUrl(
        "/women",
        parse("p=2&dir=desc&color=9,4&sort=name&price=10-20&category_uid=NA%3D%3D"),
      ),
    ).toBe(url);
  });
});

describe("state changes", () => {
  const params = { page: 4, sort: null, filters: { color: ["4"] } };

  it("toggle a value on and off, back on page 1", () => {
    expect(toggleFilter(params, "color", "9")).toEqual({
      page: 1,
      sort: null,
      filters: { color: ["4", "9"] },
    });
    expect(toggleFilter(params, "color", "4")).toEqual({ page: 1, sort: null, filters: {} });
  });

  it("replace the price range", () => {
    const priced = { ...params, filters: { price: ["10-20"] } };
    expect(toggleFilter(priced, "price", "20-30").filters).toEqual({ price: ["20-30"] });
  });

  it("remove one value", () => {
    expect(
      removeFilter({ ...params, filters: { color: ["4", "9"] } }, "color", "4").filters,
    ).toEqual({
      color: ["9"],
    });
  });

  it("write Magento's price option as a URL range", () => {
    expect(filterValue("price", { value: "10_20" })).toBe("10-20");
    expect(filterValue("color", { value: "4" })).toBe("4");
  });
});

describe("Magento input", () => {
  it("ends a closed price range just below its upper bound, as Magento's buckets are half-open", () => {
    expect(toMagentoFilter({ page: 1, sort: null, filters: { price: ["10-20"] } })).toEqual({
      price: { from: "10", to: "19.999" },
    });
    expect(toMagentoFilter({ page: 1, sort: null, filters: { price: ["-20"] } })).toEqual({
      price: { to: "20" },
    });
  });

  it("maps options to eq or in, and price to a range, on top of the category", () => {
    expect(
      toMagentoFilter(
        { page: 1, sort: null, filters: { color: ["4", "9"], size: ["31"], price: ["10-"] } },
        { category_uid: { eq: "Mw==" } },
      ),
    ).toEqual({
      category_uid: { eq: "Mw==" },
      color: { in: ["4", "9"] },
      size: { eq: "31" },
      price: { from: "10" },
    });
  });

  it("narrows the category to a subcategory filter", () => {
    expect(
      toMagentoFilter(
        { page: 1, sort: null, filters: { category_uid: ["NA=="] } },
        { category_uid: { eq: "Mw==" } },
      ),
    ).toEqual({ category_uid: { eq: "NA==" } });
  });

  it("parses price ranges", () => {
    expect(priceRange("10-20")).toEqual({ from: "10", to: "20" });
    expect(priceRange("-20")).toEqual({ to: "20" });
    expect(priceRange("-")).toBeNull();
    expect(priceRange("x")).toBeNull();
  });

  it("sorts by the state's sort, else the fallback", () => {
    const fallback = { field: "position", direction: "ASC" } as const;
    expect(toMagentoSort(null, fallback)).toEqual({ position: "ASC" });
    expect(toMagentoSort({ field: "price", direction: "DESC" }, fallback)).toEqual({
      price: "DESC",
    });
  });
});

describe("panelFacets", () => {
  const colour = (counts: [string, number][]) => ({
    code: "color",
    label: "Colour",
    options: counts.map(([value, count]) => ({ label: value, value, count })),
  });
  const size = (count: number) => ({
    code: "size",
    label: "Size",
    options: [{ label: "M", value: "32", count }],
  });
  const defaults = [
    colour([
      ["4", 25],
      ["5", 25],
    ]),
    size(50),
  ];
  const refined = [colour([["4", 25]]), size(25)];

  it("lists a facet whose filter is the only one with the default options, so a second value can be chosen", () => {
    const params = { page: 1, sort: null, filters: { color: ["4"] } };
    expect(panelFacets(defaults, refined, params)).toEqual([defaults[0], refined[1]]);
  });

  it("keeps the default panel when nothing matches, each option of a facet without a filter counting 0", () => {
    const params = { page: 1, sort: null, filters: { color: ["4"] } };
    expect(panelFacets(defaults, [], params)).toEqual([defaults[0], size(0)]);
  });

  it("lists two chosen values in their default order, each counting itself with the other filters", () => {
    const params = { page: 1, sort: null, filters: { color: ["4", "5"], size: ["32"] } };
    const withSize = [
      colour([
        ["5", 8],
        ["4", 10],
      ]),
      size(18),
    ];
    expect(
      panelFacets(
        defaults,
        [
          colour([
            ["4", 10],
            ["5", 8],
          ]),
          size(18),
        ],
        params,
        {
          color: withSize,
          size: [
            colour([
              ["4", 25],
              ["5", 25],
            ]),
            size(50),
          ],
        },
      ),
    ).toEqual([
      colour([
        ["4", 10],
        ["5", 8],
      ]),
      size(50),
    ]);
  });

  it("shows the default facets for the default listing", () => {
    expect(panelFacets(defaults, defaults, DEFAULT_LISTING_PARAMS)).toEqual(defaults);
  });
});

// #552, from staging's Studio: Sewing patterns (2: 18.00 and a downloadable at 0.00 its index puts
// at 12) and Services (35.00 and 90.00), all of one brand. Magento's aggregations as it answered them.
describe("panelFacets with two active filter codes (#552)", () => {
  const facet = (code: string, options: [string, string, number][]) => ({
    code,
    label: code,
    options: options.map(([label, value, count]) => ({ label, value, count })),
  });
  const studio = [
    facet("price", [
      ["10-20", "10_20", 2],
      ["30-40", "30_40", 1],
      ["90-100", "90_100", 1],
    ]),
    facet("category_uid", [
      ["Sewing patterns", "Mjg=", 2],
      ["Services", "Mjk=", 2],
    ]),
    facet("brand", [["Atelier Vale", "57", 4]]),
  ];
  // `price=30-40` alone, and `price=30-40` with `brand=57`.
  const at30to40 = [
    facet("price", [["30-40", "30_40", 1]]),
    facet("category_uid", [["Services", "Mjk=", 1]]),
    facet("brand", [["Atelier Vale", "57", 1]]),
  ];
  // `category_uid=Mjk=` (it replaces Studio, so Magento lists no subcategories), with `price=30-40`.
  const servicesAt30to40 = [
    facet("price", [["30-40", "30_40", 1]]),
    facet("brand", [["Atelier Vale", "57", 1]]),
  ];
  const services = [
    facet("price", [
      ["30-40", "30_40", 1],
      ["90-100", "90_100", 1],
    ]),
    facet("brand", [["Atelier Vale", "57", 2]]),
  ];

  it("reads each active facet without its own filter, page 1 and no sort", () => {
    const params = {
      page: 3,
      sort: { field: "name", direction: "DESC" } as const,
      filters: { category_uid: ["Mjk="], price: ["30-40"] },
    };
    expect(facetCountParams(params, "price")).toEqual({
      page: 1,
      sort: null,
      filters: { category_uid: ["Mjk="] },
    });
    expect(facetCountParams(params, "category_uid")).toEqual({
      page: 1,
      sort: null,
      filters: { price: ["30-40"] },
    });
    expect(facetCountParams({ ...params, filters: { price: ["30-40"] } }, "price")).toBeNull();
  });

  it("reads nothing more for a single active filter code, one read per code otherwise", async () => {
    const read = vi.fn(async () => studio);
    expect(
      await readFacetCounts({ page: 1, sort: null, filters: { price: ["30-40"] } }, read),
    ).toEqual({});
    expect(read).not.toHaveBeenCalled();
    const counts = await readFacetCounts(
      { page: 1, sort: null, filters: { brand: ["57"], category_uid: ["Mjk="], price: ["30-40"] } },
      read,
    );
    expect(Object.keys(counts).sort()).toEqual(["brand", "category_uid", "price"]);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("Services chosen at 30–40: the subcategories as the price filter leaves them, not Studio's", () => {
    const params = { page: 1, sort: null, filters: { category_uid: ["Mjk="], price: ["30-40"] } };
    expect(
      panelFacets(studio, servicesAt30to40, params, { category_uid: at30to40, price: services }),
    ).toEqual([
      facet("price", [
        ["30-40", "30_40", 1],
        ["90-100", "90_100", 1],
      ]),
      facet("category_uid", [["Services", "Mjk=", 1]]),
      facet("brand", [["Atelier Vale", "57", 1]]),
    ]);
  });

  it("Atelier Vale chosen at 30–40: its count is the one product the listing shows", () => {
    const params = { page: 1, sort: null, filters: { brand: ["57"], price: ["30-40"] } };
    const panel = panelFacets(studio, at30to40, params, { brand: at30to40, price: studio });
    expect(panel.find((entry) => entry.code === "brand")).toEqual(
      facet("brand", [["Atelier Vale", "57", 1]]),
    );
    expect(panel.find((entry) => entry.code === "price")).toEqual(studio[0]);
  });

  it("counts an active price range the answer buckets differently with the listing's own total", () => {
    // Staging's Belts at price=0-100: without the price filter Magento buckets them by 10, so the
    // default panel's 100-200 cannot be counted and is not offered; its 0-100 counts the page.
    const params = { page: 1, sort: null, filters: { category_uid: ["MjQ="], price: ["0-100"] } };
    const belts = [
      facet("price", [
        ["30-40", "30_40", 1],
        ["40-50", "40_50", 3],
      ]),
    ];
    const accessories = [
      facet("price", [
        ["0-100", "0_100", 13],
        ["100-200", "100_200", 3],
      ]),
    ];
    expect(
      panelFacets(
        accessories,
        [facet("price", [["0-100", "0_100", 4]])],
        params,
        { price: belts },
        4,
      ),
    ).toEqual([facet("price", [["0-100", "0_100", 4]])]);
  });

  it("does not offer a range the URL names that the default panel does not list, as before", () => {
    const params = { page: 1, sort: null, filters: { price: ["35-45"] } };
    const accessories = [facet("price", [["0-100", "0_100", 16]])];
    expect(
      panelFacets(accessories, [facet("price", [["30-40", "30_40", 1]])], params, {}, 1),
    ).toEqual(accessories);
  });

  it("keeps an active value the other filters leave nothing for, with 0, where the default panel has it", () => {
    const params = { page: 1, sort: null, filters: { category_uid: ["Mjg="], price: ["30-40"] } };
    const sewingPatterns = [facet("price", [["10-20", "10_20", 2]])];
    const panel = panelFacets(studio, [], params, {
      category_uid: at30to40,
      price: sewingPatterns,
    });
    expect(panel).toEqual([
      facet("price", [
        ["10-20", "10_20", 2],
        ["30-40", "30_40", 0],
      ]),
      facet("category_uid", [
        ["Sewing patterns", "Mjg=", 0],
        ["Services", "Mjk=", 1],
      ]),
      facet("brand", [["Atelier Vale", "57", 0]]),
    ]);
  });
});

describe("indexing and pages", () => {
  it("counts a filter or a sort as refined, not a page", () => {
    expect(isRefined({ page: 2, sort: null, filters: {} })).toBe(false);
    expect(isRefined({ page: 1, sort: { field: "name", direction: "ASC" }, filters: {} })).toBe(
      true,
    );
  });

  it("caps the last page at Magento's 10,000 results", () => {
    expect(lastListingPage(0, 24)).toBe(1);
    expect(lastListingPage(49, 24)).toBe(3);
    expect(lastListingPage(50_000, 24)).toBe(417);
  });
});

// #577: the refine view's placeholder reserves the chips' row from the URL's names alone.
describe("hasFilterParams", () => {
  it("is false for a page, a sort and tracking parameters, which the proxy still sends to refine", () => {
    const sorted = buildListingUrl("/c", {
      page: 2,
      sort: { field: "name", direction: "DESC" },
      filters: {},
    });
    const search = new URL(`${sorted}&utm_source=x&gclid=1`, "https://shop.example").searchParams;
    expect(hasFilterParams(search)).toBe(false);
    expect(hasListingParams(search)).toBe(true);
  });

  it("is true for any filter buildListingUrl writes", () => {
    const filtered = buildListingUrl("/c", { ...parse("color=4&sort=name"), page: 3 });
    expect(hasFilterParams(new URL(filtered, "https://shop.example").searchParams)).toBe(true);
  });

  it("ignores the listing's own parameters, such as the search's q (#592)", () => {
    expect(hasFilterParams(new URLSearchParams("q=paging&p=2"), ["q"])).toBe(false);
    expect(hasFilterParams(new URLSearchParams("q=paging&color=4"), ["q"])).toBe(true);
    expect(hasFilterParams(new URLSearchParams("q=paging"))).toBe(true);
  });

  it("is false for tracking alone, which is the static view", () => {
    const search = new URLSearchParams(
      "utm_source=x&fbclid=1&srsltid=a&gbraid=b&wbraid=c&_gl=d&dclid=e&ttclid=f&twclid=g&yclid=h&igshid=i" +
        "&gad_campaignid=j&_hsenc=k&_hsmi=l&mkt_tok=m&epik=n&li_fat_id=o",
    );
    expect(hasFilterParams(search)).toBe(false);
    expect(hasListingParams(search)).toBe(false);
  });
});
