import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCategoryBlock, getCmsBlock, getCmsPage, getSlotBlock } from "@/lib/cms/server";
import { MagentoGraphQLError } from "@/lib/magento/magento";
import { storeFromCode } from "@/lib/store/request";

// getCmsPage's entry carries cms_p_<id> once Magento sends page_id (Shubo_ContentGraphQl, P3-2), so
// a publish of the page, which sends that tag only, refreshes it.

const cacheTag = vi.hoisted(() => vi.fn());
const cacheLife = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ cacheTag, cacheLife }));
const transient = vi.hoisted(() => vi.fn(() => false));
const magento = vi.hoisted(() => vi.fn());
vi.mock("@/lib/magento/magento", async (actual) => ({
  ...(await actual<typeof import("@/lib/magento/magento")>()),
  magento,
  isTransientMagentoError: transient,
}));

const store = storeFromCode("default");

beforeEach(() => {
  cacheTag.mockReset();
  cacheLife.mockReset();
  transient.mockReset().mockReturnValue(false);
  magento.mockReset();
  vi.stubEnv("MAGENTO_MEDIA_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("STOREFRONT_ORIGIN", "http://shop.test:3000");
});

describe("getCmsPage", () => {
  it("tags the page's own cms_p_<id>, the bare tag and magento:all", async () => {
    magento.mockResolvedValueOnce({
      data: { cmsPage: { page_id: 5, identifier: "about-us", title: "About us" } },
      errors: [],
    });
    expect((await getCmsPage(store, "about-us")).id).toBe(5);
    expect(cacheTag.mock.calls).toEqual([["cms_p_5", "cms_p", "magento:all"]]);
  });

  it("tags only the bare tag when the page is missing", async () => {
    magento.mockResolvedValueOnce({ data: { cmsPage: null }, errors: [] });
    await expect(getCmsPage(store, "nope")).rejects.toMatchObject({ name: "NotFoundError" });
    expect(cacheTag.mock.calls).toEqual([["cms_p", "magento:all"]]);
  });

  it("reads the published tree and its schema version, or none", async () => {
    const json = '{"root":{"props":{}},"content":[]}';
    magento.mockResolvedValueOnce({
      data: {
        cmsPage: {
          page_id: 6,
          identifier: "landing",
          title: "Landing",
          blocks_json: json,
          blocks_version: 1,
        },
      },
      errors: [],
    });
    expect((await getCmsPage(store, "landing")).content).toEqual({ json, schemaVersion: 1 });
    magento.mockResolvedValueOnce({
      data: { cmsPage: { page_id: 7, identifier: "text", title: "Text", blocks_json: null } },
      errors: [],
    });
    expect((await getCmsPage(store, "text")).content).toBeNull();
  });
});

describe("Magento's HTML (D-114)", () => {
  it("is never read: the shop shows CMS pages and blocks only from their published tree", async () => {
    magento.mockResolvedValueOnce({
      data: {
        cmsPage: { page_id: 8, identifier: "about-us", title: "About us", blocks_json: null },
      },
      errors: [],
    });
    const page = await getCmsPage(store, "about-us");
    expect(page.content).toBeNull();
    expect(page).not.toHaveProperty("html");
    magento.mockResolvedValueOnce({
      data: { cmsBlocks: { items: [{ block_id: 1, identifier: "old", blocks_json: null }] } },
      errors: [],
    });
    const block = await getCmsBlock(store, "old");
    expect(block?.content).toBeNull();
    expect(block).not.toHaveProperty("html");
    for (const [document] of magento.mock.calls) {
      expect(String(document)).not.toMatch(/^\s*content\s*$/m);
    }
  });
});

describe("getCmsBlock", () => {
  it("reads an active block's tree and tags cms_b_<id>, cms_b_<identifier>, cms_b and magento:all", async () => {
    magento.mockResolvedValueOnce({
      data: {
        cmsBlocks: {
          items: [
            {
              block_id: 12,
              identifier: "storefront-footer",
              blocks_json: '{"root":{"props":{}},"content":[]}',
              blocks_version: 1,
              content: "",
            },
          ],
        },
      },
      errors: [],
    });
    const block = await getCmsBlock(store, "storefront-footer");
    expect(block).toMatchObject({ id: 12, identifier: "storefront-footer" });
    expect(block?.content).toEqual({
      json: '{"root":{"props":{}},"content":[]}',
      schemaVersion: 1,
    });
    expect(magento.mock.calls[0]?.[1]).toEqual({ identifier: "storefront-footer" });
    expect(magento.mock.calls[0]?.[2]).toMatchObject({ method: "GET" });
    expect(cacheTag.mock.calls).toEqual([
      ["cms_b_12", "cms_b_storefront-footer", "cms_b", "magento:all"],
    ]);
  });

  it("answers null for a block the store does not have, tagged by its identifier", async () => {
    magento.mockRejectedValueOnce(
      new MagentoGraphQLError("Partial data", { operation: "CmsBlock" }, [
        {
          message: 'The CMS block with the "nope" ID doesn\'t exist.',
          category: "graphql-no-such-entity",
        },
      ]),
    );
    expect(await getCmsBlock(store, "nope")).toBeNull();
    expect(cacheTag.mock.calls).toEqual([["cms_b_nope", "cms_b", "magento:all"]]);
  });

  it("reads a block by ID (a category's) and tags it with its identifier once found", async () => {
    magento.mockResolvedValueOnce({
      data: {
        cmsBlocks: {
          items: [{ block_id: 2, identifier: "sale-landing", blocks_json: null }],
        },
      },
      errors: [],
    });
    expect((await getCmsBlock(store, "2"))?.identifier).toBe("sale-landing");
    expect(cacheTag.mock.calls).toEqual([
      ["cms_b_2", "cms_b_sale-landing", "cms_b", "magento:all"],
    ]);
  });

  it("throws other errors", async () => {
    magento.mockRejectedValueOnce(
      new MagentoGraphQLError("Bad", { operation: "CmsBlock" }, [
        { message: "Field missing", category: "graphql-input" },
      ]),
    );
    await expect(getCmsBlock(store, "storefront-footer")).rejects.toThrow("Bad");
  });
});

// D-123: a category's block is read with the category, so its failure must not make the read a
// dynamic hole in a prerender (a zero lifetime would, and take the category's frame with it).
describe("getCategoryBlock", () => {
  it("answers null for a transient failure, kept briefly enough to be part of a prerender", async () => {
    transient.mockReturnValue(true);
    magento.mockRejectedValueOnce(new Error("Magento unavailable"));
    await expect(getCategoryBlock(store, "e2e-category-block")).resolves.toBeNull();
    expect(cacheLife).toHaveBeenLastCalledWith({ stale: 300, revalidate: 60, expire: 300 });
    expect(cacheTag.mock.calls.flat()).toContain("cms_b_e2e-category-block");
  });

  it("throws what is not a transient failure, as every cached read does", async () => {
    magento.mockRejectedValueOnce(new TypeError("a bug"));
    await expect(getCategoryBlock(store, "e2e-category-block")).rejects.toThrow("a bug");
  });
});

// #577: the delivery note and the contact details are rendered inline with their page, read the
// same way, so a failure is no block and stays part of the prerender.
describe("getSlotBlock", () => {
  it("answers null for a transient failure, kept briefly enough to be part of a prerender", async () => {
    transient.mockReturnValue(true);
    magento.mockRejectedValueOnce(new Error("Magento unavailable"));
    await expect(getSlotBlock(store, "storefront-delivery-note")).resolves.toBeNull();
    expect(cacheLife).toHaveBeenLastCalledWith({ stale: 300, revalidate: 60, expire: 300 });
    expect(cacheTag.mock.calls.flat()).toContain("cms_b_storefront-delivery-note");
  });

  it("throws what is not a transient failure, as every cached read does", async () => {
    magento.mockRejectedValueOnce(new TypeError("a bug"));
    await expect(getSlotBlock(store, "storefront-contact")).rejects.toThrow("a bug");
  });
});
