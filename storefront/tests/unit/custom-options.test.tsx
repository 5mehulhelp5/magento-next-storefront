import { renderToStaticMarkup } from "../support/render";
import { describe, expect, it, vi } from "vitest";

import { customOptionProblems, customOptionsChoice } from "@/lib/catalog/custom-options";
import { toCustomOptionPrices, toCustomOptions } from "@/lib/catalog/product";
import type { CustomOption, Product } from "@/lib/catalog/types";
import { toCart } from "@/lib/cart/to-cart";
import type { CartFieldsFragment } from "@/lib/graphql/graphql";
import { translator } from "@/lib/i18n/messages";
import { storeFromCode } from "@/lib/store/request";
import { en } from "@/messages/en";

vi.mock("@/lib/magento/magento", () => ({ magento: vi.fn() }));

const { ProductPurchase } = await import("@/components/product/product-purchase");
const { CustomOptionsProvider } = await import("@/components/product/custom-options-context");
const { CustomOptionsForm } = await import("@/components/product/custom-options-form");

// A product's custom options (P5-10, spec 05 section 4.4, D-150), from Magento's answer to the
// line in the cart. The UIDs are Magento's: base64 of `custom-option/<option>` for a typed option
// and `custom-option/<option>/<value>` for a value, as Shubo_E2eFixtures' E2E-CUSTOM has them.

const t = translator("en-US");
const money = { locale: "en-US", currency: "USD" };

/** E2E-CUSTOM as Magento 2.4.9 answers it, in another order than its sort order. */
const magentoOptions = [
  {
    __typename: "CustomizableDropDownOption",
    uid: "wrap",
    title: "Gift wrap",
    required: false,
    sort_order: 3,
    choices: [
      { uid: "wrap-linen", title: "Linen pouch", sort_order: 2 },
      { uid: "wrap-paper", title: "Paper", sort_order: 1 },
    ],
  },
  {
    __typename: "CustomizableFieldOption",
    uid: "monogram",
    title: " Monogram ",
    required: true,
    sort_order: 1,
    value: { uid: "monogram", max_characters: 3 },
  },
  {
    __typename: "CustomizableAreaOption",
    uid: "note",
    title: "Gift note",
    required: false,
    sort_order: 2,
    value: { uid: "note", max_characters: 0 },
  },
  {
    __typename: "CustomizableRadioOption",
    uid: "lining",
    title: "Lining",
    required: false,
    sort_order: 4,
    choices: [
      { uid: "lining-cotton", title: "Cotton", sort_order: 1 },
      { uid: "lining-silk", title: "Silk", sort_order: 2 },
    ],
  },
  {
    __typename: "CustomizableCheckboxOption",
    uid: "extras",
    title: "Extras",
    required: false,
    sort_order: 5,
    choices: [
      { uid: "extras-strap", title: "Spare strap", sort_order: 1 },
      { uid: "extras-bag", title: "Dust bag", sort_order: 2 },
    ],
  },
  {
    __typename: "CustomizableMultipleOption",
    uid: "charms",
    title: "Charms",
    required: false,
    sort_order: 6,
    choices: [
      { uid: "charms-star", title: "Star", sort_order: 1 },
      { uid: "charms-moon", title: "Moon", sort_order: 2 },
    ],
  },
  {
    __typename: "CustomizableDateOption",
    uid: "date",
    title: "Delivery date",
    required: false,
    sort_order: 7,
    value: { uid: "date", type: "DATE" },
  },
];

const options = toCustomOptions(magentoOptions).customOptions;
const byTitle = (title: string) => options.find((o) => o.title === title) as CustomOption;

describe("toCustomOptions", () => {
  it("keeps Magento's sort order, inputs, limits and values", () => {
    expect(options.map((o) => [o.title, o.input, o.required])).toEqual([
      ["Monogram", "field", true],
      ["Gift note", "area", false],
      ["Gift wrap", "select", false],
      ["Lining", "radio", false],
      ["Extras", "checkbox", false],
      ["Charms", "multi", false],
      ["Delivery date", "date", false],
    ]);
    expect(byTitle("Monogram")).toEqual({
      uid: "monogram",
      title: "Monogram",
      required: true,
      input: "field",
      maxCharacters: 3,
      values: [],
    });
    expect(byTitle("Gift wrap").values).toEqual([
      { uid: "wrap-paper", title: "Paper" },
      { uid: "wrap-linen", title: "Linen pouch" },
    ]);
    expect(toCustomOptions(magentoOptions).unsupportedOption).toBe(false);
    expect(toCustomOptions(null)).toEqual({ customOptions: [], unsupportedOption: false });
  });

  it("leaves out an optional file, time or date-and-time option; a required one makes the product unsellable", () => {
    const file = {
      __typename: "CustomizableFileOption",
      uid: "artwork",
      title: "Artwork",
      required: false,
      sort_order: 1,
      value: { uid: "artwork" },
    };
    const time = {
      __typename: "CustomizableDateOption",
      uid: "time",
      title: "Pick-up time",
      required: false,
      sort_order: 2,
      value: { uid: "time", type: "TIME" },
    };
    expect(toCustomOptions([file, time])).toEqual({ customOptions: [], unsupportedOption: false });
    expect(toCustomOptions([{ ...file, required: true }]).unsupportedOption).toBe(true);
    expect(
      toCustomOptions([{ ...time, required: true, value: { uid: "t", type: "DATE_TIME" } }])
        .unsupportedOption,
    ).toBe(true);
    // A required option without a title, or a typed one without a uid, could never be sent.
    expect(toCustomOptions([{ ...magentoOptions[1], title: " " }]).unsupportedOption).toBe(true);
    expect(
      toCustomOptions([{ ...magentoOptions[1], value: { uid: "", max_characters: 3 } }])
        .unsupportedOption,
    ).toBe(true);
    expect(toCustomOptions([{ ...magentoOptions[2], title: "" }]).unsupportedOption).toBe(false);
    // A required choice without a value could never be filled in.
    expect(
      toCustomOptions([{ ...magentoOptions[0], required: true, choices: [] }]).unsupportedOption,
    ).toBe(true);
  });

  it("lists the prices Magento gives for options and values, fixed or in percent", () => {
    expect(
      toCustomOptionPrices([
        { value: { uid: "monogram", price: 5, price_type: "FIXED" } },
        {
          choices: [
            { uid: "wrap-paper", price: 2, price_type: "FIXED" },
            { uid: "wrap-linen", price: 10, price_type: "PERCENT" },
            { uid: "wrap-none", price: null, price_type: "FIXED" },
          ],
        },
        null,
      ]),
    ).toEqual([
      { uid: "monogram", kind: "amount", value: 5 },
      { uid: "wrap-paper", kind: "amount", value: 2 },
      { uid: "wrap-linen", kind: "percent", value: 10 },
    ]);
  });
});

describe("customOptionsChoice", () => {
  it("sends each input type as Magento's GraphQL takes it, with the line's labels", () => {
    expect(
      customOptionsChoice(
        options,
        {
          monogram: " ABC ",
          note: "Happy birthday",
          wrap: "wrap-linen",
          lining: "lining-silk",
          extras: ["extras-bag", "extras-strap"],
          charms: ["charms-moon"],
          date: "2026-12-24",
        },
        "en-US",
      ),
    ).toEqual({
      input: {
        // In the options' and values' order, whatever order they were chosen in.
        selected: ["wrap-linen", "lining-silk", "extras-strap", "extras-bag", "charms-moon"],
        entered: [
          { uid: "monogram", value: "ABC" },
          { uid: "note", value: "Happy birthday" },
          { uid: "date", value: "2026-12-24 00:00:00" },
        ],
      },
      labels: [
        { label: "Monogram", value: "ABC" },
        { label: "Gift note", value: "Happy birthday" },
        { label: "Gift wrap", value: "Linen pouch" },
        { label: "Lining", value: "Silk" },
        { label: "Extras", value: "Spare strap, Dust bag" },
        { label: "Charms", value: "Moon" },
        { label: "Delivery date", value: "Dec 24, 2026" },
      ],
    });
  });

  it("leaves out optional options left empty, and values that are not the option's", () => {
    expect(
      customOptionsChoice(options, { monogram: "AB", wrap: "", extras: ["other"] }, "en-US"),
    ).toEqual({
      input: { selected: [], entered: [{ uid: "monogram", value: "AB" }] },
      labels: [{ label: "Monogram", value: "AB" }],
    });
  });

  it("is null, naming each problem, while a required option is empty, text is too long or a date is not one", () => {
    expect(customOptionsChoice(options, { monogram: "   " }, "en-US")).toBeNull();
    expect([...customOptionProblems(options, { monogram: " " })]).toEqual([
      ["monogram", "required"],
    ]);
    expect([...customOptionProblems(options, { monogram: "ABCD", date: "24/12/2026" })]).toEqual([
      ["monogram", "too-long"],
      ["date", "date"],
    ]);
    const requiredChoice = { ...byTitle("Extras"), required: true };
    expect([...customOptionProblems([requiredChoice], { extras: [] })]).toEqual([
      ["extras", "required"],
    ]);
    expect(customOptionProblems([requiredChoice], { extras: ["extras-bag"] }).size).toBe(0);
  });
});

describe("CustomOptionsForm", () => {
  const html = renderToStaticMarkup(
    <CustomOptionsProvider options={options}>
      <CustomOptionsForm
        prices={[
          { uid: "monogram", kind: "amount", value: 5 },
          { uid: "wrap-linen", kind: "amount", value: 6 },
          { uid: "extras-strap", kind: "amount", value: 8 },
        ]}
        money={money}
      />
    </CustomOptionsProvider>,
  );

  it("renders each option by its input, named required or optional, with Magento's listed prices", () => {
    expect(html).toContain("Monogram · required");
    expect(html).toContain("+$5.00");
    expect(html).toMatch(/<input[^>]*type="text"[^>]*maxLength="3"|maxLength="3"[^>]*type="text"/);
    expect(html).toContain(en.product.optionCharacters.replace("{max}", "3"));
    expect(html).toMatch(/<textarea/);
    expect(html).toContain("Linen pouch, +$6.00");
    expect(html).toMatch(/type="radio"[^>]*value="lining-silk"/);
    expect(html).toContain("Extras · optional, choose any");
    expect(html).toMatch(/type="checkbox"[^>]*value="extras-strap"/);
    expect(html).toMatch(/<select[^>]*multiple=""/);
    expect(html).toMatch(/type="date"/);
    // Nothing is refused before Add to cart is pressed.
    expect(html).not.toContain('aria-invalid="true"');
  });
});

describe("ProductPurchase with custom options", () => {
  const product = (overrides: Partial<Product>): Product => ({
    uid: "MQ==",
    sku: "E2E-CUSTOM",
    name: "E2E Custom options",
    urlKey: "e2e-custom",
    type: "simple",
    image: null,
    gallery: [],
    description: "" as Product["description"],
    shortDescription: "" as Product["shortDescription"],
    metaTitle: null,
    summary: "",
    stockStatus: null,
    breadcrumbs: [],
    attributes: [],
    options: null,
    customOptions: options,
    unsupportedOption: false,
    contentBlock: null,
    ...overrides,
  });

  it("shows the options above the buy box", () => {
    const html = renderToStaticMarkup(
      <ProductPurchase
        store={storeFromCode("default")}
        product={product({})}
        locale="en-US"
        t={t}
      />,
    );
    expect(html.indexOf('data-slot="custom-options"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-slot="custom-options"')).toBeLessThan(
      html.indexOf('data-slot="buy-box"'),
    );
    expect(html).not.toContain(en.product.notAvailable);
  });

  it("shows the not-available state for a required option the storefront does not take", () => {
    const html = renderToStaticMarkup(
      <ProductPurchase
        store={storeFromCode("default")}
        product={product({ customOptions: [], unsupportedOption: true })}
        locale="en-US"
        t={t}
      />,
    );
    expect(html).toContain(en.product.notAvailable);
    expect(html).not.toContain('data-slot="buy-box"');
  });
});

describe("toCart", () => {
  const line = (item: Record<string, unknown>) =>
    toCart({
      total_quantity: 1,
      applied_coupons: null,
      itemsV2: {
        items: [
          {
            uid: "MQ==",
            quantity: 1,
            errors: null,
            product: { sku: "E2E-CUSTOM", name: "E2E Custom options", url_key: "e2e-custom" },
            prices: null,
            ...item,
          },
        ],
      },
      prices: null,
    } as unknown as CartFieldsFragment).lines[0]!.options;

  const customizable = [
    { label: "Monogram", values: [{ label: "", value: "ABC" }] },
    {
      label: "Extras",
      values: [
        { label: "Spare strap", value: "11" },
        { label: "Dust bag", value: "12" },
      ],
    },
    { label: "Delivery date", values: [{ label: "", value: "Dec 24, 2026" }] },
    { label: "Empty", values: [] },
  ];

  it("shows a line's custom options: typed text, values' labels, Magento's date", () => {
    expect(line({ __typename: "SimpleCartItem", customizable_options: customizable })).toEqual([
      { label: "Monogram", value: "ABC" },
      { label: "Extras", value: "Spare strap, Dust bag" },
      { label: "Delivery date", value: "Dec 24, 2026" },
    ]);
  });

  it("shows them after a configurable line's chosen values", () => {
    expect(
      line({
        __typename: "ConfigurableCartItem",
        configurable_options: [{ option_label: "Size", value_label: "M" }],
        configured_variant: null,
        customizable_options: customizable.slice(0, 1),
      }),
    ).toEqual([
      { label: "Size", value: "M" },
      { label: "Monogram", value: "ABC" },
    ]);
  });
});
