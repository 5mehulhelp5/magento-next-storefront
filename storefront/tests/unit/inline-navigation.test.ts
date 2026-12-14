import { beforeEach, describe, expect, it, vi } from "vitest";

import { getInlineNavigation } from "@/lib/catalog/server";
import { storeFromCode } from "@/lib/store/request";

// #571: the footer's category column reads the menu in place, in the static shell, so a failure must
// not make the read a dynamic hole in a prerender (a zero lifetime would, and fail the shell).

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

describe("getInlineNavigation", () => {
  it("answers null for a transient failure, kept briefly enough to be part of a prerender", async () => {
    transient.mockReturnValue(true);
    magento.mockRejectedValueOnce(new Error("Magento unavailable"));
    await expect(getInlineNavigation(store)).resolves.toBeNull();
    expect(cacheLife).toHaveBeenLastCalledWith({ stale: 300, revalidate: 60, expire: 300 });
    expect(cacheTag.mock.calls.flat()).toContain("nav:default");
  });

  it("throws what is not a transient failure, as every cached read does", async () => {
    magento.mockRejectedValueOnce(new TypeError("a bug"));
    await expect(getInlineNavigation(store)).rejects.toThrow("a bug");
  });
});
