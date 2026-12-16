import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { NavCategory, ProductTile } from "@/lib/catalog/types";
import {
  cmsIdentifierSegments,
  firstRowUrlKeys,
  firstThenRest,
  isPathSafe,
  menuCategoryUids,
  productUrlKey,
} from "@/lib/warm-up/select";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { PLACEHOLDER_PARAM, warmUpParams } = await import("@/components/shell/static-params");
const { categoryParam, categoryUid } = await import("@/lib/catalog/request");

function nav(uid: string, children: NavCategory[] = []): NavCategory {
  return { uid, name: uid, path: `/${uid}`, children };
}

function tile(urlKey: string): ProductTile {
  return { urlKey } as ProductTile;
}

describe("menuCategoryUids", () => {
  const menu = [
    nav("women", [nav("women-clothing", [nav("dresses")]), nav("women-shoes")]),
    nav("men", [nav("men-clothing")]),
    nav("sale"),
  ];

  it("lists the top level first, then each level in menu order", () => {
    expect(menuCategoryUids(menu, 10)).toEqual([
      "women",
      "men",
      "sale",
      "women-clothing",
      "women-shoes",
      "men-clothing",
      "dresses",
    ]);
  });

  it("stops at the limit", () => {
    expect(menuCategoryUids(menu, 4)).toEqual(["women", "men", "sale", "women-clothing"]);
    expect(menuCategoryUids(menu, 0)).toEqual([]);
  });

  it("lists a category that appears twice once", () => {
    expect(menuCategoryUids([nav("a", [nav("b")]), nav("b")], 10)).toEqual(["a", "b"]);
  });
});

describe("firstRowUrlKeys", () => {
  const listings = [
    ["a", "b", "c", "d", "e"].map(tile),
    ["b", "f", "g", "h", "i"].map(tile),
    [],
    ["j"].map(tile),
  ];

  it("takes each listing's first row in order, each product once", () => {
    expect(firstRowUrlKeys(listings, 4, 100)).toEqual(["a", "b", "c", "d", "f", "g", "h", "j"]);
  });

  it("stops at the limit", () => {
    expect(firstRowUrlKeys(listings, 4, 5)).toEqual(["a", "b", "c", "d", "f"]);
  });

  it("skips a product without a URL key", () => {
    expect(firstRowUrlKeys([[tile(""), tile("a")]], 4, 10)).toEqual(["a"]);
  });
});

describe("cmsIdentifierSegments", () => {
  it("leaves out the home page and splits nested identifiers into segments", () => {
    const entries = [
      { path: "", lastmod: null },
      { path: "about-us", lastmod: null },
      { path: "help/returns", lastmod: "2026-11-21T06:42:43Z" },
    ];
    expect(cmsIdentifierSegments(entries, 10)).toEqual([["about-us"], ["help", "returns"]]);
    expect(cmsIdentifierSegments(entries, 1)).toEqual([["about-us"]]);
  });
});

describe("warmUpParams", () => {
  const parent = { params: { store: "default" } };
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it("returns the list, read for the parent's store", async () => {
    const list = vi.fn(async (store: { code: string }) => [`${store.code}-a`, "b"]);
    await expect(warmUpParams("product", parent, list, PLACEHOLDER_PARAM)).resolves.toEqual([
      "default-a",
      "b",
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("falls back to the placeholder when the list cannot be read", async () => {
    const list = async () => {
      throw new Error("Magento unreachable");
    };
    await expect(warmUpParams("category", parent, list, PLACEHOLDER_PARAM)).resolves.toEqual([
      PLACEHOLDER_PARAM,
    ]);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("falls back to the placeholder for an empty list", async () => {
    await expect(warmUpParams("cms", parent, async () => [], [PLACEHOLDER_PARAM])).resolves.toEqual(
      [[PLACEHOLDER_PARAM]],
    );
  });

  it("falls back to the placeholder for a store code that is not this deployment's", async () => {
    const list = vi.fn(async () => ["a"]);
    await expect(
      warmUpParams("product", { params: { store: "nope" } }, list, PLACEHOLDER_PARAM),
    ).resolves.toEqual([PLACEHOLDER_PARAM]);
    expect(list).not.toHaveBeenCalled();
  });
});

describe("categoryParam and categoryUid", () => {
  it("write a base64 UID without padding, in base64url, and read it back", () => {
    for (const [uid, param] of [
      ["Mw==", "Mw"],
      ["MTA=", "MTA"],
      ["MTAw", "MTAw"],
      ["a+b/cA==", "a-b_cA"],
    ]) {
      expect(categoryParam(uid)).toBe(param);
      expect(categoryUid(param)).toBe(uid);
    }
  });

  it("escape any other UID behind a marker, so every UID reads back as it was", () => {
    for (const uid of [PLACEHOLDER_PARAM, "a_b", "Mw", "not base64!", "~x", "a%b"]) {
      expect(categoryParam(uid).startsWith("~")).toBe(true);
      expect(categoryUid(categoryParam(uid))).toBe(uid);
    }
    expect(categoryParam("not base64!")).toBe("~not%20base64!");
  });
});

describe("isPathSafe", () => {
  it("accepts only values that need no escaping in a path", () => {
    expect(isPathSafe("linen-wrap-dress")).toBe(true);
    expect(isPathSafe("about-us.html")).toBe(true);
    expect(isPathSafe("50%-off")).toBe(false);
    expect(isPathSafe("café")).toBe(false);
    expect(isPathSafe("")).toBe(false);
  });

  it("keeps unsafe URL keys and CMS paths out of the lists", () => {
    expect(firstRowUrlKeys([[tile("a"), tile("50%-off"), tile("b")]], 4, 10)).toEqual(["a", "b"]);
    const entries = [
      { path: "about-us", lastmod: null },
      { path: "help/50%-off", lastmod: null },
    ];
    expect(cmsIdentifierSegments(entries, 10)).toEqual([["about-us"]]);
  });
});

describe("productUrlKey (#553)", () => {
  it("takes the store's suffix off a product's path", () => {
    expect(productUrlKey("wool-mini-skirt", "")).toBe("wool-mini-skirt");
    expect(productUrlKey("wool-mini-skirt.html", ".html")).toBe("wool-mini-skirt");
    // A suffix the path does not end with is not removed from it.
    expect(productUrlKey("wool-mini-skirt", ".html")).toBe("wool-mini-skirt");
  });

  it("refuses a path that is not a plain key, or one that needs escaping (D-080)", () => {
    expect(productUrlKey("women/wool-mini-skirt.html", ".html")).toBeNull();
    expect(productUrlKey("café-skirt", "")).toBeNull();
    expect(productUrlKey("", "")).toBeNull();
    expect(productUrlKey(".html", ".html")).toBeNull();
  });
});

describe("firstThenRest (#553)", () => {
  it("keeps the first list's order, then adds the rest's new values in order, each once", () => {
    expect(firstThenRest(["b", "a"], ["a", "c", "b", "d"], 10)).toEqual(["b", "a", "c", "d"]);
  });

  it("stops at the limit, the first list before the rest", () => {
    expect(firstThenRest(["b", "a"], ["c", "d"], 3)).toEqual(["b", "a", "c"]);
    expect(firstThenRest(["b", "a", "e"], ["c"], 2)).toEqual(["b", "a"]);
  });
});
