import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CmsBlock } from "@/lib/cms/types";
import { storeFromCode } from "@/lib/store/request";

// The delivery note and the contact details are rendered inline with the product and the contact
// page, with no hole of their own (#577), so their reads must never reject: a failure there shows
// no note and no box, and leaves the product and the form as they are (spec 00 rule 21).

const getSlotBlock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/cms/server", () => ({ getSlotBlock }));
const getProductsBySku = vi.hoisted(() => vi.fn());
vi.mock("@/lib/catalog/server", () => ({ getProductsBySku, getCategoriesByUid: vi.fn() }));
const unstableRethrow = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ unstable_rethrow: unstableRethrow }));
vi.mock("@/lib/config/env", () => ({
  env: { magentoMediaOrigin: "https://media.example", storefrontOrigin: "https://shop.example" },
  currentDeployment: () => "local",
}));

const { readDeliveryNote, DeliveryNote } = await import("@/components/product/delivery-note");
const { readContactDetails } = await import("@/components/contact/contact-details");

const store = storeFromCode("default");

function block(content: { type: string; props: Record<string, unknown> }[]): CmsBlock {
  return {
    id: 8,
    identifier: "storefront-test",
    content: { json: JSON.stringify({ root: { props: {} }, content }), schemaVersion: 1 },
  };
}

const NOTE = block([
  {
    type: "Notice",
    props: {
      id: "delivery-note",
      text: "Free shipping on orders over $100.",
      action: {
        label: "Delivery",
        link: { kind: "product", sku: "E2E-SIMPLE", id: 1, name: "E2E Simple" },
      },
    },
  },
]);

beforeEach(() => {
  getSlotBlock.mockReset();
  getProductsBySku.mockReset();
  unstableRethrow.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("readDeliveryNote", () => {
  it("reads the note's text and resolved link", async () => {
    getSlotBlock.mockResolvedValueOnce(NOTE);
    getProductsBySku.mockResolvedValueOnce([{ urlKey: "e2e-simple" }]);
    await expect(readDeliveryNote(store)).resolves.toEqual({
      text: "Free shipping on orders over $100.",
      action: { label: "Delivery", href: "/e2e-simple" },
    });
    expect(getSlotBlock).toHaveBeenCalledWith(store, "storefront-delivery-note");
  });

  it("is no note when the block's read rejects", async () => {
    const error = new TypeError("a bug");
    getSlotBlock.mockRejectedValueOnce(error);
    await expect(readDeliveryNote(store)).resolves.toBeNull();
    expect(unstableRethrow).toHaveBeenCalledWith(error);
  });

  it("is no note when its link's read rejects", async () => {
    getSlotBlock.mockResolvedValueOnce(NOTE);
    getProductsBySku.mockRejectedValueOnce(new Error("Magento unavailable"));
    await expect(readDeliveryNote(store)).resolves.toBeNull();
  });

  it("passes Next.js's own signals on", async () => {
    const signal = new Error("NEXT_PRERENDER_INTERRUPTED");
    getSlotBlock.mockRejectedValueOnce(signal);
    unstableRethrow.mockImplementationOnce((error: unknown) => {
      throw error;
    });
    await expect(readDeliveryNote(store)).rejects.toBe(signal);
  });

  it("renders nothing without a note", async () => {
    await expect(DeliveryNote({ notice: Promise.resolve(null) })).resolves.toBeNull();
  });
});

describe("readContactDetails", () => {
  it("reads the slot's rich text", async () => {
    getSlotBlock.mockResolvedValueOnce(
      block([{ type: "RichText", props: { id: "contact", body: "<p>Call us</p>" } }]),
    );
    await expect(readContactDetails(store)).resolves.toEqual(["<p>Call us</p>"]);
    expect(getSlotBlock).toHaveBeenCalledWith(store, "storefront-contact");
  });

  it("is no details when the block's read rejects", async () => {
    const error = new TypeError("a bug");
    getSlotBlock.mockRejectedValueOnce(error);
    await expect(readContactDetails(store)).resolves.toEqual([]);
    expect(unstableRethrow).toHaveBeenCalledWith(error);
  });
});
