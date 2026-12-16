import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CategoryListing, NavCategory, ProductTile } from "@/lib/catalog/types";
import type { StoreContext } from "@/lib/store/request";
import type { WarmUpUrls } from "@/lib/warm-up/types";

// The warm-up's lists themselves (#553, D-198), with the cached reads they call mocked: the menu
// and its first rows first, then the store's other categories and products, a fallback when the
// store's list cannot be read, and only the entries outside the menu checked again.

const reads = vi.hoisted(() => ({
  getNavigation: vi.fn(),
  getCategoryListing: vi.fn(),
  getProduct: vi.fn(),
  getProductPrices: vi.fn(),
  getProductRails: vi.fn(),
  getWarmUpCategoryUrls: vi.fn(),
  getWarmUpProductUrls: vi.fn(),
}));

vi.mock("@/lib/catalog/server", () => ({
  getNavigation: reads.getNavigation,
  getCategoryListing: reads.getCategoryListing,
  getProduct: reads.getProduct,
  getProductPrices: reads.getProductPrices,
  getProductRails: reads.getProductRails,
}));
vi.mock("@/lib/cms/server", () => ({ getCmsPage: vi.fn() }));
vi.mock("@/lib/sitemap/server", () => ({ getCmsSitemap: vi.fn() }));
vi.mock("@/lib/warm-up/server", () => ({
  getWarmUpCategoryUrls: reads.getWarmUpCategoryUrls,
  getWarmUpProductUrls: reads.getWarmUpProductUrls,
}));

const { warmUpCategoryUids, warmUpProductUrlKeys } = await import("@/lib/warm-up/lists");

const store = { code: "default" } as StoreContext;

function nav(uid: string, children: NavCategory[] = []): NavCategory {
  return { uid, name: uid, path: `/${uid}`, children };
}

function listing(uid: string, urlKeys: string[]): CategoryListing {
  return {
    uid,
    listing: { products: urlKeys.map((urlKey) => ({ urlKey }) as ProductTile) },
  } as unknown as CategoryListing;
}

function urls(entries: Array<[uid: string, path: string]>, productUrlSuffix = ""): WarmUpUrls {
  return { urls: entries.map(([uid, path]) => ({ uid, path })), productUrlSuffix };
}

const listings: Record<string, string[]> = {
  menuA: ["a1", "a2", "a3", "a4", "a5"],
  menuB: ["b1", "a1"],
  other: ["o1"],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  reads.getNavigation.mockResolvedValue([nav("menuA"), nav("menuB")]);
  reads.getCategoryListing.mockImplementation(async (_store: StoreContext, uid: string) => {
    const keys = listings[uid];
    if (!keys) throw new Error(`no listing for ${uid}`);
    return listing(uid, keys);
  });
  reads.getProduct.mockImplementation(async (_store: StoreContext, urlKey: string) => {
    if (urlKey === "broken") throw new Error("product read failed");
    return { sku: urlKey };
  });
  reads.getProductPrices.mockResolvedValue({});
  reads.getProductRails.mockResolvedValue({});
});

describe("warmUpCategoryUids", () => {
  it("lists the menu's categories first, then the store's others whose listing answers", async () => {
    reads.getWarmUpCategoryUrls.mockResolvedValue(
      urls([
        ["other", "other"],
        ["menuB", "menu-b"],
        ["gone", "gone"],
      ]),
    );

    expect(await warmUpCategoryUids(store)).toEqual(["menuA", "menuB", "other"]);
    // Only the categories outside the menu are read again: the menu's were read for the menu.
    const checked = reads.getCategoryListing.mock.calls.map(([, uid]) => uid);
    expect(checked.filter((uid) => uid === "menuB")).toHaveLength(1);
    expect(checked).toContain("gone");
  });

  it("falls back to the menu when the store's list cannot be read, naming the store", async () => {
    reads.getWarmUpCategoryUrls.mockRejectedValue(new Error("storefrontUrls failed"));

    expect(await warmUpCategoryUids(store)).toEqual(["menuA", "menuB"]);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("only the menu and its first rows"),
      expect.objectContaining({ store: "default", kind: "category" }),
    );
  });
});

describe("warmUpProductUrlKeys", () => {
  it("lists the menu's first rows first, then the store's other products, by URL key", async () => {
    reads.getWarmUpProductUrls.mockResolvedValue(
      urls(
        [
          ["p-o1", "o1.html"],
          ["p-a1", "a1.html"],
          ["p-a5", "a5.html"],
          ["p-nested", "a/b.html"],
          ["p-broken", "broken.html"],
        ],
        ".html",
      ),
    );

    // menuA's first row is four cards, so a5 comes from the store's list, after the first rows.
    expect(await warmUpProductUrlKeys(store)).toEqual(["a1", "a2", "a3", "a4", "b1", "o1", "a5"]);
  });

  it("falls back to the first rows when the store's list cannot be read", async () => {
    reads.getWarmUpProductUrls.mockRejectedValue(new Error("storefrontUrls failed"));

    expect(await warmUpProductUrlKeys(store)).toEqual(["a1", "a2", "a3", "a4", "b1"]);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("only the menu and its first rows"),
      expect.objectContaining({ store: "default", kind: "product" }),
    );
  });
});
