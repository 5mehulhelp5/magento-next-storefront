import { describe, expect, it, vi } from "vitest";

import { customOptionUpdates } from "@/lib/cart/input";
import { initialBundleChoice, initialSelection, sameChoice } from "@/lib/cart/line-edit";
import { lineEditing } from "@/lib/cart/line-editing";
import { NO_CHOICE } from "@/lib/cart/types";
import type { CartLine } from "@/lib/cart/types";
import type { BundleOptions, ConfigurableOptions } from "@/lib/catalog/types";

vi.mock("server-only", () => ({}));

// A cart line's editor (#547): where it starts from the line, when Save may go, and how a simple
// line's custom options go to `updateCartItems`.

function line(kind: CartLine["kind"], custom: CartLine["choice"]["custom"] = {}): CartLine {
  return {
    uid: "MQ==",
    sku: "SKU",
    variantSku: null,
    name: "Name",
    urlKey: "name",
    image: null,
    options: [],
    kind,
    choice: { ...NO_CHOICE, custom },
    quantity: 1,
    unitPrice: 1,
    rowTotal: 1,
    errors: [],
  };
}

describe("lineEditing", () => {
  it("edits a configurable line in both views", () => {
    expect(lineEditing(line("configurable"), true)).toBe("editor");
    expect(lineEditing(line("configurable"), false)).toBe("editor");
  });

  it("edits a downloadable line only for links bought one by one or custom options", () => {
    expect(lineEditing(line("downloadable"), true)).toBeNull();
    expect(
      lineEditing({ ...line("downloadable"), choice: { ...NO_CHOICE, links: ["l1"] } }, true),
    ).toBe("editor");
    expect(lineEditing(line("downloadable", { o: "AB" }), false)).toBe("editor");
  });

  it("edits a bundle on the cart page and sends the drawer's Edit to its product page", () => {
    expect(lineEditing(line("bundle"), false)).toBe("editor");
    expect(lineEditing(line("bundle"), true)).toBe("product");
  });

  it("edits a simple line only for the custom options it holds", () => {
    expect(lineEditing(line("simple"), true)).toBeNull();
    expect(lineEditing(line("simple", { o: "AB" }), true)).toBe("editor");
  });
});

const DRESS: ConfigurableOptions = {
  kind: "configurable",
  options: [
    {
      code: "color",
      label: "Colour",
      values: [
        { id: "10", uid: "c-olive", label: "Olive" },
        { id: "11", uid: "c-sand", label: "Sand" },
      ],
    },
    {
      code: "size",
      label: "Size",
      values: [
        { id: "31", uid: "s-s", label: "S" },
        { id: "32", uid: "s-m", label: "M" },
      ],
    },
  ],
  variants: [],
} as unknown as ConfigurableOptions;

describe("initialSelection", () => {
  it("is the line's values by attribute code", () => {
    expect(initialSelection(DRESS, { ...NO_CHOICE, selected: ["c-sand", "s-s"] })).toEqual({
      color: "11",
      size: "31",
    });
  });
});

describe("initialBundleChoice", () => {
  it("matches the cart's selections to the product's whatever their quantities", () => {
    const options = {
      kind: "bundle",
      items: [
        {
          uid: "item-1",
          selections: [
            { uid: btoa("bundle/1/5/1"), canChangeQuantity: true },
            { uid: btoa("bundle/1/6/1"), canChangeQuantity: true },
          ],
        },
        { uid: "item-2", selections: [{ uid: btoa("bundle/2/9/1"), canChangeQuantity: false }] },
      ],
    } as unknown as BundleOptions;
    const choice = initialBundleChoice(options, {
      ...NO_CHOICE,
      bundle: [
        { option: "o1", values: [{ uid: btoa("bundle/1/6/3"), quantity: 3 }] },
        { option: "o2", values: [{ uid: btoa("bundle/2/9/1"), quantity: 1 }] },
      ],
    });
    expect(choice).toEqual({
      selected: { "item-1": [btoa("bundle/1/6/1")], "item-2": [btoa("bundle/2/9/1")] },
      quantities: { [btoa("bundle/1/6/1")]: "3" },
    });
  });
});

describe("sameChoice", () => {
  const base = { kind: "configurable", sku: "SKU", selected: ["a", "b"] } as const;
  it("ignores the order of the values", () => {
    expect(sameChoice({ ...base, selected: ["a", "b"] }, { ...base, selected: ["b", "a"] })).toBe(
      true,
    );
  });
  it("tells another value apart", () => {
    expect(sameChoice({ ...base, selected: ["a", "b"] }, { ...base, selected: ["a", "c"] })).toBe(
      false,
    );
  });
  it("counts no custom options as none", () => {
    expect(
      sameChoice(
        { ...base, selected: ["a"] },
        { ...base, selected: ["a"], custom: { selected: [], entered: [] } },
      ),
    ).toBe(true);
  });
  it("tells typed text apart", () => {
    const typed = (value: string) => ({
      kind: "simple" as const,
      sku: "SKU",
      custom: { selected: [], entered: [{ uid: "o", value }] },
    });
    expect(sameChoice(typed("AB"), typed("AC"))).toBe(false);
  });
});

describe("customOptionUpdates", () => {
  it("groups a choice's values by option, comma-separated", () => {
    expect(
      customOptionUpdates({
        selected: [btoa("custom-option/8/21"), btoa("custom-option/8/22")],
        entered: [{ uid: btoa("custom-option/7"), value: "AB" }],
      }),
    ).toEqual([
      { id: 8, value_string: "[21,22]" },
      { id: 7, value_string: "AB" },
    ]);
  });
  it("leaves a date, and a UID that is not a custom option's, to an add and a remove", () => {
    expect(
      customOptionUpdates({
        selected: [],
        entered: [{ uid: btoa("custom-option/9"), value: "2027-01-31 00:00:00" }],
      }),
    ).toBeNull();
    expect(customOptionUpdates({ selected: [btoa("configurable/1/2")], entered: [] })).toBeNull();
  });
});
