import { renderToStaticMarkup } from "../support/render";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  labelAttributes,
  productBrand,
  toAttributeInputs,
  toGallery,
  toProductType,
  toStockState,
} from "@/lib/catalog/product";
import { magentoHtmlOptions } from "@/lib/html/options";
import type { SafeHtml } from "@/lib/html/sanitize";
import type { AttributeMetadata, Product, ProductAttributeInput } from "@/lib/catalog/types";
import { translator } from "@/lib/i18n/messages";
import { NotFoundError } from "@/lib/magento/not-found";
import { storeFromCode } from "@/lib/store/request";
import { en } from "@/messages/en";

const magento = vi.hoisted(() => vi.fn());
vi.mock("@/lib/magento/magento", () => ({ magento }));
vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) => <a {...props} />,
}));
vi.mock("@/components/ui/image", () => ({
  Image: ({ alt, src, preload }: { alt: string; src: string; preload?: boolean }) => (
    <span data-image={src} data-alt={alt} data-preload={preload ? "" : undefined} />
  ),
}));

const { fetchProduct, fetchProductPrices, fetchProductRails, fetchProductStock } =
  await import("@/lib/catalog/operations");
const { BuyBoxView } = await import("@/components/product/buy-box-view");
const { ProductPriceView } = await import("@/components/product/product-price-view");
const { SpecTable } = await import("@/components/product/spec-table");
const { ProductPurchase } = await import("@/components/product/product-purchase");
const { ProductGallery } = await import("@/components/product/product-gallery");

const store = () => storeFromCode("default");
const t = translator("en-US");
const money = { locale: "en-US", currency: "USD" };
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function answer(data: unknown) {
  magento.mockResolvedValueOnce({ data, errors: [] });
}

beforeEach(() => {
  magento.mockReset();
  vi.stubEnv("STORE_CURRENCY", "USD");
  vi.stubEnv("MAGENTO_MEDIA_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("STOREFRONT_ORIGIN", "http://shop.test:3000");
});

const media = (name: string) =>
  `http://api.shop.test:8180/media/catalog/product/cache/0c40cc075c35680261029fa6d255feee/p/-/${name}.png`;

const metadata: AttributeMetadata[] = [
  { code: "color", label: "Colour", input: "SELECT" },
  { code: "season", label: "Season", input: "MULTISELECT" },
  { code: "sustainable", label: "Sustainable", input: "BOOLEAN" },
  { code: "care", label: "Care", input: "TEXT" },
  { code: "msrp", label: "Manufacturer's price", input: "PRICE" },
];

describe("toProductType", () => {
  it("maps Magento's type names and calls anything else other", () => {
    expect(toProductType("SimpleProduct")).toBe("simple");
    expect(toProductType("ConfigurableProduct")).toBe("configurable");
    expect(toProductType("BundleProduct")).toBe("bundle");
    expect(toProductType("GiftCardProduct")).toBe("other");
  });
});

describe("toGallery", () => {
  const entry = (name: string, position: number, more: Record<string, unknown> = {}) => ({
    __typename: "ProductImage",
    url: media(name),
    label: name,
    position,
    disabled: false,
    ...more,
  });

  it("lists enabled images by position, each URL once, no videos, the base image first", () => {
    const gallery = toGallery(
      { url: media("front"), label: "Front" },
      [
        entry("detail", 3, { label: "" }),
        entry("back", 1),
        { ...entry("video", 2), __typename: "ProductVideo" },
        entry("hidden", 4, { disabled: true }),
        entry("front", 2),
        entry("back", 5),
      ],
      "Leather Tote",
    );
    expect(gallery).toEqual([
      { url: media("front"), label: "front" },
      { url: media("back"), label: "back" },
      { url: media("detail"), label: "Leather Tote" },
    ]);
  });

  it("leaves out a base image hidden from the product page", () => {
    const gallery = toGallery(
      { url: media("front"), label: "Front" },
      [entry("front", 1, { disabled: true }), entry("back", 2)],
      "Name",
    );
    expect(gallery.map((image) => image.label)).toEqual(["back"]);
  });

  it("does not put Magento's placeholder before real images", () => {
    const placeholder =
      "http://api.shop.test:8180/static/version1/frontend/Magento/luma/en_US/Magento_Catalog/images/product/placeholder/image.jpg";
    const gallery = toGallery({ url: placeholder, label: "" }, [entry("back", 1)], "Name");
    expect(gallery.map((image) => image.url)).toEqual([media("back")]);
  });

  it("shows the base image (or its placeholder) alone when there are no enabled images", () => {
    expect(toGallery({ url: media("front"), label: "" }, [], "Name")).toEqual([
      { url: media("front"), label: "Name" },
    ]);
    expect(toGallery(null, null, "Name")).toEqual([]);
  });
});

describe("toAttributeInputs and labelAttributes", () => {
  const html = () => magentoHtmlOptions();
  const textInput = (code: string, raw: string): ProductAttributeInput => ({
    code,
    value: { kind: "text", raw, html: raw as SafeHtml },
  });

  it("keeps option labels and sanitises text values as HTML", () => {
    expect(
      toAttributeInputs(
        [
          { code: "season", selected_options: [{ label: "Spring" }, null, { label: " " }] },
          { code: "care", value: ' <p onclick="x()">Machine wash <strong>cold</strong></p> ' },
          { code: "empty", value: "  " },
          { code: "none", selected_options: [] },
          null,
        ],
        html(),
      ),
    ).toEqual([
      { code: "season", value: { kind: "options", labels: ["Spring"] } },
      {
        code: "care",
        value: {
          kind: "text",
          raw: '<p onclick="x()">Machine wash <strong>cold</strong></p>',
          html: "<p>Machine wash <strong>cold</strong></p>",
        },
      },
    ]);
  });

  it("labels the visible attributes from the metadata, in Magento's order", () => {
    expect(
      labelAttributes(
        [
          { code: "season", value: { kind: "options", labels: ["Spring", "Summer"] } },
          textInput("sustainable", "0"),
          textInput("care", "Wipe clean."),
          textInput("launched", "2025-03-01 00:00:00"),
        ],
        [...metadata, { code: "launched", label: "Launched", input: "DATE" }],
      ),
    ).toEqual([
      { code: "season", label: "Season", value: { kind: "options", labels: ["Spring", "Summer"] } },
      { code: "sustainable", label: "Sustainable", value: { kind: "boolean", value: false } },
      { code: "care", label: "Care", value: { kind: "html", html: "Wipe clean." } },
      { code: "launched", label: "Launched", value: { kind: "date", date: "2025-03-01" } },
    ]);
  });

  it("leaves out prices, unreadable dates and codes the metadata does not list", () => {
    expect(
      labelAttributes(
        [
          textInput("msrp", "120.0000"),
          textInput("internal_note", "Not for shoppers"),
          textInput("launched", "soon"),
        ],
        [...metadata, { code: "launched", label: "Launched", input: "DATE" }],
      ),
    ).toEqual([]);
  });
});

describe("fetchProduct", () => {
  it("maps the product's content by GET and sanitises its descriptions", async () => {
    answer({
      products: {
        items: [
          {
            __typename: "SimpleProduct",
            uid: "MQ==",
            sku: "ACC-BAG-01",
            name: "Leather Tote",
            url_key: "leather-tote-bag",
          },
          {
            __typename: "SimpleProduct",
            uid: "Mg==",
            sku: "ACC-BAG-02",
            name: "Tote",
            url_key: "leather-tote",
            image: { url: media("front"), label: "" },
            media_gallery: [],
            description: { html: '<p onclick="x()">Soft <script>alert(1)</script>leather</p>' },
            short_description: { html: "A tote." },
            meta_title: " Leather Tote | Acme ",
            meta_description: null,
            stock_status: "OUT_OF_STOCK",
            categories: [
              { uid: "Mw==", name: "Bags", url_path: "bags", level: 2, breadcrumbs: null },
              {
                uid: "NA==",
                name: "Totes",
                url_path: "bags/totes",
                level: 3,
                breadcrumbs: [
                  { category_uid: "Mw==", category_name: "Bags", category_url_path: "bags" },
                ],
              },
              { uid: "NQ==", name: "Sale", url_path: "sale", level: 2, breadcrumbs: null },
            ],
            custom_attributesV2: { items: [{ code: "care", value: "Wipe clean." }] },
          },
        ],
      },
    });
    const product = await fetchProduct(store(), "leather-tote");
    expect(product).toEqual({
      uid: "Mg==",
      sku: "ACC-BAG-02",
      name: "Tote",
      urlKey: "leather-tote",
      type: "simple",
      image: { url: media("front"), label: "Tote" },
      gallery: [{ url: media("front"), label: "Tote" }],
      description: "<p>Soft leather</p>",
      shortDescription: "A tote.",
      metaTitle: "Leather Tote | Acme",
      summary: "A tote.",
      stockStatus: "out-of-stock",
      // The deepest category's path, ending with that category.
      breadcrumbs: [
        { uid: "Mw==", name: "Bags", path: "/bags" },
        { uid: "NA==", name: "Totes", path: "/bags/totes" },
      ],
      attributes: [
        { code: "care", value: { kind: "text", raw: "Wipe clean.", html: "Wipe clean." } },
      ],
      options: null,
      customOptions: [],
      unsupportedOption: false,
      contentBlock: null,
    });
    expect(magento.mock.calls[0]?.[2]).toMatchObject({ method: "GET" });
  });
});

describe("fetchProductPrices", () => {
  it("lists tier prices by quantity", async () => {
    answer({
      products: {
        items: [
          {
            uid: "MQ==",
            sku: "ACC-SCK-01",
            price_range: {
              minimum_price: { regular_price: { value: 18 }, final_price: { value: 18 } },
              maximum_price: { final_price: { value: 18 } },
            },
            price_tiers: [
              { quantity: 6, final_price: { value: 14 }, discount: { percent_off: 22.22 } },
              { quantity: 3, final_price: { value: 15.3 }, discount: null },
            ],
          },
        ],
      },
    });
    expect((await fetchProductPrices(store(), "ACC-SCK-01")).tiers).toEqual([
      { quantity: 3, price: 15.3, percentOff: null },
      { quantity: 6, price: 14, percentOff: 22.22 },
    ]);
  });
});

describe("fetchProductStock", () => {
  it("reads a simple product's stock by POST, with no variants", async () => {
    answer({
      products: {
        items: [
          // Magento matches the SKU filter loosely; only the exact SKU counts.
          { uid: "OQ==", sku: "E2E-SIMPLE-2", stock_status: "OUT_OF_STOCK" },
          { uid: "OTI1", sku: "E2E-SIMPLE", stock_status: "IN_STOCK", only_x_left_in_stock: 3 },
        ],
      },
    });
    expect(await fetchProductStock(store(), "E2E-SIMPLE")).toEqual({
      uid: "OTI1",
      inStock: true,
      onlyLeft: 3,
      variants: [],
      children: [],
    });
    expect(magento.mock.calls[0]?.[1]).toEqual({ sku: "E2E-SIMPLE" });
    expect(magento.mock.calls[0]?.[2]).toMatchObject({ method: "POST" });
  });

  it("lists a configurable product's variants, sold-out ones included", async () => {
    answer({
      products: {
        items: [
          {
            uid: "OTM1",
            sku: "E2E-CONFIG",
            stock_status: "IN_STOCK",
            only_x_left_in_stock: null,
            variants: [
              {
                product: {
                  uid: "OTMx",
                  sku: "E2E-CONFIG-BLACK-S",
                  stock_status: "IN_STOCK",
                  only_x_left_in_stock: null,
                },
              },
              {
                product: {
                  uid: "OTM0",
                  sku: "E2E-CONFIG-NAVY-M",
                  stock_status: "OUT_OF_STOCK",
                  only_x_left_in_stock: null,
                },
              },
              null,
              { product: null },
            ],
          },
        ],
      },
    });
    expect(await fetchProductStock(store(), "E2E-CONFIG")).toEqual({
      uid: "OTM1",
      inStock: true,
      onlyLeft: null,
      variants: [
        { uid: "OTMx", sku: "E2E-CONFIG-BLACK-S", inStock: true, onlyLeft: null },
        { uid: "OTM0", sku: "E2E-CONFIG-NAVY-M", inStock: false, onlyLeft: null },
      ],
      children: [],
    });
  });

  it("throws NotFoundError when Magento has no product with that SKU", async () => {
    answer({ products: { items: [] } });
    await expect(fetchProductStock(store(), "NOPE")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("toStockState", () => {
  it.each([
    [
      { stock_status: "IN_STOCK", only_x_left_in_stock: null },
      { inStock: true, onlyLeft: null },
    ],
    [
      { stock_status: "IN_STOCK", only_x_left_in_stock: 2 },
      { inStock: true, onlyLeft: 2 },
    ],
    [
      { stock_status: "IN_STOCK", only_x_left_in_stock: 0 },
      { inStock: true, onlyLeft: null },
    ],
    [
      { stock_status: "OUT_OF_STOCK", only_x_left_in_stock: 2 },
      { inStock: false, onlyLeft: null },
    ],
    [{ stock_status: null }, { inStock: false, onlyLeft: null }],
    [{}, { inStock: false, onlyLeft: null }],
  ] as const)("maps %j to %j", (item, state) => {
    expect(toStockState(item)).toEqual(state);
  });
});

describe("fetchProductRails", () => {
  const tile = (uid: string, sku: string) => ({
    uid,
    sku,
    name: sku,
    url_key: sku.toLowerCase(),
    small_image: null,
    price_range: {
      minimum_price: { regular_price: { value: 10 }, final_price: { value: 10 } },
      maximum_price: { final_price: { value: 10 } },
    },
  });

  it("maps related and upsell products to tiles by GET", async () => {
    answer({
      products: {
        items: [
          {
            uid: "MQ==",
            sku: "ACC-BAG-01",
            related_products: [
              tile("Mg==", "ACC-BAG-02"),
              null,
              { ...tile("Mw==", "X"), name: null },
            ],
            upsell_products: [tile("NA==", "ACC-BAG-04")],
          },
        ],
      },
    });
    const { product, rails } = await fetchProductRails(store(), "ACC-BAG-01");
    expect(product).toEqual({ uid: "MQ==" });
    expect(rails.related.map((p) => p.sku)).toEqual(["ACC-BAG-02"]);
    expect(rails.upsell.map((p) => p.sku)).toEqual(["ACC-BAG-04"]);
    expect(magento.mock.calls[0]?.[2]).toMatchObject({ method: "GET" });
  });

  it("throws NotFoundError for an unknown SKU", async () => {
    answer({ products: { items: [] } });
    await expect(fetchProductRails(store(), "NOPE")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("ProductPriceView", () => {
  const render = (prices: Parameters<typeof ProductPriceView>[0]["prices"]) =>
    renderToStaticMarkup(<ProductPriceView prices={prices} money={money} t={t} />);
  const base = { uid: "MQ==", tiers: [] };

  it("shows Magento's price, and the regular price struck through when it is reduced", () => {
    expect(text(render({ ...base, minimum: 25, maximum: 25, regular: 25 }))).toBe("$25.00");
    const reduced = render({ ...base, minimum: 59.4, maximum: 59.4, regular: 99 });
    expect(reduced).toMatch(/<s[ >]/);
    expect(text(reduced)).toBe(`$59.40 ${en.product.regularPrice} $99.00`);
  });

  it("says From when variants differ in price, striking nothing through", () => {
    const html = render({ ...base, minimum: 40, maximum: 50, regular: 50 });
    expect(html).not.toMatch(/<s[ >]/);
    expect(text(html)).toBe(`${en.product.priceFrom} $40.00`);
  });

  it("lists tier prices with Magento's saving", () => {
    const html = render({
      ...base,
      minimum: 18,
      maximum: 18,
      regular: 18,
      tiers: [{ quantity: 3, price: 15.3, percentOff: 15 }],
    });
    expect(text(html)).toBe("$18.00 Buy 3 or more for $15.30 each save 15%");
  });
});

describe("SpecTable", () => {
  it("shows each attribute's label and value: lists, yes/no in words, HTML, dates in the locale", () => {
    const html = renderToStaticMarkup(
      <SpecTable
        caption="Details"
        attributes={[
          {
            code: "season",
            label: "Season",
            value: { kind: "options", labels: ["Spring", "Summer"] },
          },
          { code: "sustainable", label: "Sustainable", value: { kind: "boolean", value: true } },
          { code: "care", label: "Care", value: { kind: "html", html: "<b>Cold</b>" as SafeHtml } },
          { code: "launched", label: "Launched", value: { kind: "date", date: "2025-03-01" } },
        ]}
        locale="en-US"
        t={t}
      />,
    );
    expect(text(html)).toBe(
      `Details Season Spring, Summer Sustainable ${en.product.yes} Care Cold Launched Mar 1, 2025`,
    );
    expect(html).toContain("<b>Cold</b>");
  });
});

describe("ProductPurchase", () => {
  const product = (type: Product["type"]): Product => ({
    uid: "MQ==",
    sku: "SKU",
    name: "Name",
    urlKey: "name",
    type,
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
    customOptions: [],
    unsupportedOption: false,
    contentBlock: null,
  });

  it.each(["simple", "virtual"] as const)("shows a %s product's buy box", (type) => {
    const html = renderToStaticMarkup(
      <ProductPurchase store={store()} product={product(type)} locale="en-US" t={t} />,
    );
    expect(html).toContain('data-slot="add-to-cart"');
    expect(html).not.toContain(en.product.notAvailable);
  });

  it.each(["bundle", "grouped", "downloadable", "configurable", "other"] as const)(
    "shows the not-available state for a %s product without options, without a buy button",
    (type) => {
      const html = renderToStaticMarkup(
        <ProductPurchase store={store()} product={product(type)} locale="en-US" t={t} />,
      );
      expect(html).toContain(en.product.notAvailable);
      expect(html).not.toContain('data-slot="add-to-cart"');
    },
  );

  it("shows the not-available state for a configurable product with no option to choose", () => {
    const configurable: Product = {
      ...product("configurable"),
      options: { kind: "configurable", options: [], variants: [] },
    };
    const html = renderToStaticMarkup(
      <ProductPurchase store={store()} product={configurable} locale="en-US" t={t} />,
    );
    expect(html).toContain(en.product.notAvailable);
    expect(html).not.toContain('data-slot="add-to-cart"');
  });
});

describe("BuyBoxView", () => {
  // With what the button adds; a box without it (an option still to choose) keeps it disabled.
  const item = {
    input: { kind: "simple", sku: "E2E-SIMPLE" },
    product: {
      sku: "E2E-SIMPLE",
      variantSku: null,
      name: "E2E Simple",
      urlKey: "e2e-simple",
      image: null,
      options: [],
    },
  } as const;
  const view = (stock: Parameters<typeof BuyBoxView>[0]["stock"]) =>
    renderToStaticMarkup(<BuyBoxView stock={stock} locale="en-US" t={t} item={item} />);

  it("is neutral until stock is read: the button disabled, the label empty and busy", () => {
    const html = view(null);
    expect(html).toContain('data-stock="unknown"');
    expect(html).toContain(' disabled=""');
    expect(html).toMatch(/<p[^>]*aria-busy="true"[^>]*><\/p>/);
  });

  it("enables the button while the product is in stock", () => {
    const html = view({ inStock: true, onlyLeft: null });
    expect(html).toContain('data-stock="in-stock"');
    expect(html).not.toMatch(/<button[^>]*data-slot="add-to-cart"[^>]*disabled=""/);
    // The stepper: its quantity field and "+" are enabled; "−" waits for a quantity above 1.
    expect(html).not.toMatch(/data-slot="quantity-value"[^>]*disabled=""/);
    const button = (label: string) =>
      html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? "";
    expect(button("Increase quantity")).not.toContain(' disabled=""');
    expect(button("Decrease quantity")).toContain(' disabled=""');
    expect(text(html)).toContain(en.product.inStock);
  });

  it("keeps the button disabled without an item, and leaves the stepper out on request", () => {
    const stock = { inStock: true, onlyLeft: null };
    const without = renderToStaticMarkup(<BuyBoxView stock={stock} locale="en-US" t={t} />);
    expect(without).toMatch(/<button[^>]*data-slot="add-to-cart"[^>]*disabled=""/);
    const set = renderToStaticMarkup(
      <BuyBoxView
        stock={stock}
        locale="en-US"
        t={t}
        item={item}
        stepper={false}
        label={en.product.addSetToCart}
      />,
    );
    expect(set).not.toContain('data-slot="quantity-stepper"');
    expect(text(set)).toContain(en.product.addSetToCart);
  });

  it("says how many are left at or below the threshold", () => {
    const html = view({ inStock: true, onlyLeft: 1234 });
    expect(html).toContain('data-stock="low"');
    expect(html).not.toMatch(/<button[^>]*data-slot="add-to-cart"[^>]*disabled=""/);
    expect(text(html)).toContain("Only 1,234 left");
  });

  it("disables the button when the product is sold out", () => {
    const html = view({ inStock: false, onlyLeft: null });
    expect(html).toContain('data-stock="sold-out"');
    expect(html).toContain(' disabled=""');
    expect(text(html)).toContain(en.product.soldOut);
  });

  it("shows stock as a status badge with an icon and a word (spec 07, section 3.1)", () => {
    const badge = (html: string) =>
      html.match(/<span[^>]*data-slot="stock-status"[^>]*>(.*?)<\/span>/)?.[0] ?? "";
    const inStock = badge(view({ inStock: true, onlyLeft: null }));
    expect(inStock).toContain("var(--success)_10%");
    expect(inStock).toContain("lucide-circle-check");
    const low = badge(view({ inStock: true, onlyLeft: 2 }));
    expect(low).toContain("var(--warning)_10%");
    expect(low).toContain("lucide-triangle-alert");
    // Out of stock is an outline badge, not an error.
    const soldOut = badge(view({ inStock: false, onlyLeft: null }));
    expect(soldOut).toContain("border-input");
    expect(soldOut).toContain("lucide-circle-x");
  });

  it('shows "Sold out" as a full-width disabled button when sold out (#243)', () => {
    const html = renderToStaticMarkup(
      <BuyBoxView stock={{ inStock: false, onlyLeft: null }} locale="en-US" t={t} />,
    );
    const button = html.match(/<button[^>]*data-slot="add-to-cart"[^>]*>.*?<\/button>/)?.[0] ?? "";
    expect(button).toContain('disabled=""');
    expect(button).toContain("w-full");
    expect(text(button)).toBe(en.product.soldOut);
  });

  it("writes a note below the label", () => {
    const html = renderToStaticMarkup(
      <BuyBoxView stock={{ inStock: false, onlyLeft: null }} locale="en-US" t={t} note="Gone." />,
    );
    expect(html).toMatch(/data-slot="stock-note"[^>]*>Gone\.</);
  });
});

describe("ProductGallery", () => {
  it("preloads the first image only", () => {
    const html = renderToStaticMarkup(
      <ProductGallery
        images={[
          { url: media("front"), label: "Front" },
          { url: media("back"), label: "Back" },
        ]}
        label="Images"
        name="Shirt"
        morph="product-image-shirt"
      />,
    );
    expect(html.match(/data-preload/g)).toHaveLength(1);
    expect(html).toMatch(/data-image="[^"]*front\.png" data-alt="Front" data-preload/);
  });
});

describe("productBrand", () => {
  it("is the brand attribute's option labels, or a text value without its tags", () => {
    expect(
      productBrand([{ code: "brand", value: { kind: "options", labels: ["Atelier Vale"] } }]),
    ).toBe("Atelier Vale");
    expect(
      productBrand([
        {
          code: "brand",
          value: { kind: "text", raw: "<b>Acme</b> Co", html: "<b>Acme</b> Co" as SafeHtml },
        },
      ]),
    ).toBe("Acme Co");
    expect(
      productBrand([{ code: "material", value: { kind: "options", labels: ["Linen"] } }]),
    ).toBe(null);
  });
});
