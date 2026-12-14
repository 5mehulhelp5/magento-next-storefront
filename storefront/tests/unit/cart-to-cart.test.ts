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
