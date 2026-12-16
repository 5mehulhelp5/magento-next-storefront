import { describe, expect, it } from "vitest";

import { toCart } from "@/lib/cart/to-cart";
import type { CartFieldsFragment } from "@/lib/graphql/graphql";

type Item = { errors: Array<{ message: string }> | null; not_available_message?: string | null };

function cart(item: Item): CartFieldsFragment {
  return {
    total_quantity: 1,
    applied_coupons: null,
    itemsV2: {
      items: [
        {
          __typename: "SimpleCartItem",
          uid: "MQ==",
          quantity: 1,
          product: {
            sku: "E2E-BACKORDER",
            name: "E2E Backorder",
            url_key: "e2e-backorder",
            small_image: null,
          },
          prices: { price_including_tax: { value: 22 }, row_total_including_tax: { value: 22 } },
          customizable_options: [],
          ...item,
        },
      ],
    },
    prices: {
      subtotal_including_tax: { value: 22 },
      discounts: null,
      grand_total: { value: 22 },
    },
  } as unknown as CartFieldsFragment;
}

// #550, D-183: a line's messages are the quote's own validation (`errors`), which `placeOrder`
// enforces. Magento 2.4.9's `not_available_message` comes from the legacy stock quantity alone, and
// says "Not enough items for sale" for a product on backorder that Magento sells.
describe("toCart: a line's messages", () => {
  it("are Magento's errors", () => {
    const { lines } = toCart(cart({ errors: [{ message: "Not enough items for sale" }] }));
    expect(lines[0]?.errors).toEqual(["Not enough items for sale"]);
  });

  it("ignore not_available_message, should an answer carry it", () => {
    const { lines } = toCart(
      cart({ errors: null, not_available_message: "Not enough items for sale" }),
    );
    expect(lines[0]?.errors).toEqual([]);
  });
});

function cartWith(item: Record<string, unknown>): CartFieldsFragment {
  return {
    total_quantity: 1,
    applied_coupons: null,
    itemsV2: {
      items: [
        {
          uid: "MQ==",
          quantity: 1,
          errors: null,
          product: { sku: "SKU", name: "Name", url_key: "name", small_image: null },
          prices: { price_including_tax: { value: 1 }, row_total_including_tax: { value: 1 } },
          ...item,
        },
      ],
    },
    prices: null,
  } as unknown as CartFieldsFragment;
}

// #547: what a line holds, by Magento's UIDs, is where its editor starts.
describe("toCart: a line's kind and choice", () => {
  it("are a configurable line's chosen values", () => {
    const line = toCart(
      cartWith({
        configurable_options: [
          {
            configurable_product_option_value_uid: "c1",
            option_label: "Colour",
            value_label: "Olive",
          },
          { configurable_product_option_value_uid: "s1", option_label: "Size", value_label: "S" },
        ],
        configured_variant: { sku: "SKU-OLIVE-S", small_image: null },
        customizable_options: [],
      }),
    ).lines[0]!;
    expect(line.kind).toBe("configurable");
    expect(line.choice).toEqual({ selected: ["c1", "s1"], bundle: [], links: [], custom: {} });
  });

  it("are a bundle line's selections with their quantities", () => {
    const line = toCart(
      cartWith({
        bundle_options: [
          { uid: "b1", label: "Socks", values: [{ uid: "v1", label: "Merino", quantity: 2 }] },
        ],
        customizable_options: [],
      }),
    ).lines[0]!;
    expect(line.kind).toBe("bundle");
    expect(line.choice.bundle).toEqual([{ option: "b1", values: [{ uid: "v1", quantity: 2 }] }]);
  });

  it("are a downloadable line's links, when they are bought one by one", () => {
    const item = (separately: number) =>
      cartWith({
        product: {
          sku: "SKU",
          name: "Name",
          url_key: "name",
          small_image: null,
          links_purchased_separately: separately,
        },
        links: [{ uid: "l1", title: "Track 1" }],
        customizable_options: [],
      });
    const line = toCart(item(1)).lines[0]!;
    expect(line.kind).toBe("downloadable");
    expect(line.choice.links).toEqual(["l1"]);
    expect(toCart(item(0)).lines[0]!.choice.links).toEqual([]);
  });

  it("are a line's custom options as the product form keeps them", () => {
    const line = toCart(
      cartWith({
        customizable_options: [
          {
            customizable_option_uid: "o-text",
            label: "Monogram",
            type: "field",
            values: [{ customizable_option_value_uid: "o-text", label: "", value: "AB" }],
          },
          {
            customizable_option_uid: "o-pick",
            label: "Gift wrap",
            type: "checkbox",
            values: [
              { customizable_option_value_uid: "v-a", label: "Paper", value: "1" },
              { customizable_option_value_uid: "v-b", label: "Ribbon", value: "2" },
            ],
          },
          {
            customizable_option_uid: "o-date",
            label: "Delivery",
            type: "date",
            values: [{ customizable_option_value_uid: "o-date", label: "", value: "Jan 31, 2027" }],
          },
        ],
      }),
    ).lines[0]!;
    expect(line.kind).toBe("simple");
    // A date Magento formatted is not the form's `YYYY-MM-DD`: the editor asks for it again.
    expect(line.choice.custom).toEqual({ "o-text": "AB", "o-pick": ["v-a", "v-b"] });
  });
});
