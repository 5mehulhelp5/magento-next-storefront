import { describe, expect, it } from "vitest";

import { sellsOnline } from "@/lib/catalog/product-choice";
import type { Product, ProductPrices } from "@/lib/catalog/types";
import { htmlToText, pageSummary, summarise } from "@/lib/html/text";
import type { SafeHtml } from "@/lib/html/sanitize";
import { pageMetadata, pageTitle, siteMetadata } from "@/lib/seo/metadata";
import type { SiteSeo } from "@/lib/seo/metadata";
import {
  breadcrumbJsonLd,
  organizationJsonLd,
  productJsonLd,
  serializeJsonLd,
  webSiteJsonLd,
} from "@/lib/seo/structured-data";

import { invalid, jsonLdScripts, validateJsonLd } from "../support/structured-data";

const ORIGIN = "https://shop.example";
const MEDIA = "https://api.shop.example/media/catalog/product/w/d/wdrs01.jpg";

const site: SiteSeo = {
  origin: ORIGIN,
  locale: "en-US",
  name: "Acme Outfitters",
  seo: {
    defaultTitle: "Acme",
    titlePrefix: null,
    titleSuffix: null,
    defaultDescription: "Clothes.",
  },
};

const product: Product = {
  uid: "MQ==",
  sku: "W-DRS-01",
  name: "Wrap Dress <b>",
  urlKey: "wrap-dress",
  type: "simple",
  image: { url: MEDIA, label: "Wrap Dress" },
  gallery: [{ url: MEDIA, label: "Wrap Dress" }],
  description: "" as SafeHtml,
  shortDescription: "" as SafeHtml,
  metaTitle: null,
  summary: "A dress. </script><script>alert(1)</script>",
  stockStatus: "in-stock",
  breadcrumbs: [
    { uid: "Mg==", name: "Women", path: "/women" },
    { uid: "Mw==", name: "Dresses", path: "/women/dresses" },
  ],
  attributes: [],
  options: null,
  customOptions: [],
  unsupportedOption: false,
  contentBlock: null,
};

const stock = { inStock: true };

const prices = (minimum: number, maximum = minimum): ProductPrices => ({
  uid: "MQ==",
  minimum,
  maximum,
  regular: maximum,
  tiers: [],
  variants: [],
  children: [],
  options: [],
});

describe("htmlToText and pageSummary", () => {
  it("reads Magento's HTML as text, words of separate blocks apart", () => {
    expect(
      htmlToText(
        "<p>Fish &amp; chips &lt;b&gt;</p><ul><li>One</li><li>Two</li></ul><script>x</script>",
      ),
    ).toBe("Fish & chips <b> One Two");
  });

  it("cuts a long text at a word with an ellipsis", () => {
    const text = "word ".repeat(60).trim();
    const short = summarise(text);
    expect(short.length).toBeLessThanOrEqual(160);
    expect(short).toMatch(/word…$/);
  });

  it("never splits a character outside the Basic Multilingual Plane", () => {
    const short = summarise("😀".repeat(200));
    expect(Array.from(short)).toHaveLength(160);
    expect(short).toBe(`${"😀".repeat(159)}…`);
    expect(short.isWellFormed()).toBe(true);
  });

  it("prefers the meta description, then the first fragment with text", () => {
    expect(pageSummary(" Meta  text ", "<p>Short</p>")).toBe("Meta text");
    // Magento's default mask copies the description, HTML included, into the meta description.
    expect(pageSummary(`<p>Wrap &amp; ${"tie ".repeat(60)}</p>`)).toMatch(/^Wrap & tie .*…$/);
    expect(pageSummary(`<p>Wrap ${"tie ".repeat(60)}</p>`).length).toBeLessThanOrEqual(160);
    expect(pageSummary(null, "<p> </p>", "<p>Long</p>")).toBe("Long");
    expect(pageSummary("", null)).toBe("");
  });
});

describe("page metadata", () => {
  it("wraps titles in Magento's prefix and suffix", () => {
    expect(
      pageTitle({ ...site.seo, titlePrefix: "Acme |", titleSuffix: "- Sale" }, "Dresses"),
    ).toBe("Acme | Dresses - Sale");
  });

  it("gives the store's defaults and Open Graph site tags", () => {
    expect(siteMetadata(site)).toEqual({
      title: "Acme",
      description: "Clothes.",
      openGraph: { locale: "en_US", siteName: "Acme Outfitters" },
    });
  });

  it("writes a product page's title, canonical URL and social image", () => {
    const metadata = pageMetadata(site, {
      title: "Wrap Dress",
      description: "",
      path: "/wrap-dress",
      image: { url: MEDIA, label: "Wrap Dress" },
      type: "product",
    });
    expect(metadata.title).toEqual({ absolute: "Wrap Dress" });
    expect(metadata.description).toBe("Clothes.");
    expect(metadata.alternates).toEqual({ canonical: "https://shop.example/wrap-dress" });
    expect(metadata.robots).toBeUndefined();
    expect(metadata.openGraph).toEqual({
      locale: "en_US",
      siteName: "Acme Outfitters",
      title: "Wrap Dress",
      description: "Clothes.",
      url: "https://shop.example/wrap-dress",
      images: [
        {
          url: "https://api.shop.example/img/1280/catalog/product/w/d/wdrs01.jpg",
          alt: "Wrap Dress",
        },
      ],
    });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image", title: "Wrap Dress" });
  });

  it("marks a noindex page without a canonical URL", () => {
    const metadata = pageMetadata(site, {
      title: "Search",
      description: "",
      path: null,
      noindex: true,
    });
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.alternates).toBeUndefined();
    expect(metadata.openGraph).toMatchObject({ type: "website", title: "Search" });
  });

  it("has no title when the store has neither a default title nor a name", () => {
    const bare: SiteSeo = { ...site, name: null, seo: { ...site.seo, defaultTitle: null } };
    expect(pageMetadata(bare, { title: null, description: "", path: "/" }).title).toBeUndefined();
  });
});

describe("sellsOnline (the structured data's availability, #563)", () => {
  it("is true for the products the page sells, with a buy box and its stock", () => {
    expect(sellsOnline(product)).toBe(true);
    expect(sellsOnline({ ...product, type: "virtual" })).toBe(true);
    const configurable = {
      ...product,
      type: "configurable",
      options: { kind: "configurable", options: [{} as never], variants: [] },
    } as const;
    expect(sellsOnline(configurable)).toBe(true);
    const grouped = {
      ...product,
      type: "grouped",
      options: { kind: "grouped", children: [{} as never] },
    } as const;
    expect(sellsOnline(grouped)).toBe(true);
  });

  it("is false where the page says not available online", () => {
    expect(sellsOnline({ ...product, unsupportedOption: true })).toBe(false);
    expect(sellsOnline({ ...product, type: "other" })).toBe(false);
    const noOption = {
      ...product,
      type: "configurable",
      options: { kind: "configurable", options: [], variants: [] },
    } as const;
    expect(sellsOnline(noOption)).toBe(false);
    const noChild = {
      ...product,
      type: "grouped",
      options: { kind: "grouped", children: [] },
    } as const;
    expect(sellsOnline(noChild)).toBe(false);
    expect(sellsOnline({ ...product, type: "bundle", options: null })).toBe(false);
  });
});

describe("structured data", () => {
  it("is a product with an offer at Magento's price, valid for the schema validator", async () => {
    const data = productJsonLd({
      origin: ORIGIN,
      product,
      prices: prices(89),
      currency: "USD",
      stock,
    });
    expect(data.offers).toEqual({
      "@type": "Offer",
      price: 89,
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: "https://shop.example/wrap-dress",
    });
    expect(invalid(await validateJsonLd([data]))).toEqual([]);
  });

  it("is an aggregate offer for a price range, sold out", async () => {
    const data = productJsonLd({
      origin: ORIGIN,
      product,
      prices: prices(59, 79),
      currency: "EUR",
      stock: { inStock: false },
    });
    expect(data.offers).toMatchObject({
      "@type": "AggregateOffer",
      lowPrice: 59,
      highPrice: 79,
      availability: "https://schema.org/OutOfStock",
    });
    expect(invalid(await validateJsonLd([data]))).toEqual([]);
  });

  it("takes its availability from the stock entry, not the product document (#563)", async () => {
    const stale = { ...product, stockStatus: "out-of-stock" } as const;
    const data = productJsonLd({
      origin: ORIGIN,
      product: stale,
      prices: prices(89),
      currency: "USD",
      stock,
    });
    expect(data.offers).toMatchObject({ availability: "https://schema.org/InStock" });
    const soldOut = productJsonLd({
      origin: ORIGIN,
      product,
      prices: prices(89),
      currency: "USD",
      stock: { inStock: false },
    });
    expect(soldOut.offers).toMatchObject({ availability: "https://schema.org/OutOfStock" });
  });

  it("has no availability when the stock read failed, and stays valid", async () => {
    const data = productJsonLd({
      origin: ORIGIN,
      product,
      prices: prices(89),
      currency: "USD",
      stock: null,
    });
    expect(data.offers).not.toHaveProperty("availability");
    expect(invalid(await validateJsonLd([data]))).toEqual([]);
  });

  it("is a breadcrumb trail ending with the page, none without ancestors", async () => {
    const trail = breadcrumbJsonLd(ORIGIN, product.breadcrumbs, {
      name: product.name,
      path: "/wrap-dress",
    });
    expect(trail?.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Women", item: "https://shop.example/women" },
      {
        "@type": "ListItem",
        position: 2,
        name: "Dresses",
        item: "https://shop.example/women/dresses",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: "Wrap Dress <b>",
        item: "https://shop.example/wrap-dress",
      },
    ]);
    expect(invalid(await validateJsonLd([trail!]))).toEqual([]);
    expect(breadcrumbJsonLd(ORIGIN, [], { name: "Women", path: "/women" })).toBeNull();
  });

  it("is the organisation and the site with its search", async () => {
    const organization = organizationJsonLd(ORIGIN, "Acme Outfitters");
    const website = webSiteJsonLd(ORIGIN, "Acme Outfitters");
    expect(website.potentialAction).toMatchObject({
      target: { urlTemplate: "https://shop.example/search?q={search_term_string}" },
    });
    expect(invalid(await validateJsonLd([organization!, website]))).toEqual([]);
    expect(organizationJsonLd(ORIGIN, null)).toBeNull();
  });

  it("is caught by the validator when it is invalid", async () => {
    const data = productJsonLd({
      origin: ORIGIN,
      product,
      prices: prices(89),
      currency: "USD",
      stock,
    });
    const { offers: _offers, ...withoutOffer } = data;
    expect(invalid(await validateJsonLd([withoutOffer]))).not.toEqual([]);
    expect(invalid(await validateJsonLd([{ ...data, colour: "red" }]))).not.toEqual([]);
  });

  it("serialises so no value can end the script element", () => {
    const text = serializeJsonLd(
      productJsonLd({ origin: ORIGIN, product, prices: prices(89), currency: "USD", stock }),
    );
    expect(text).not.toContain("<");
    expect(jsonLdScripts(`<script type="application/ld+json">${text}</script>`)[0]).toMatchObject({
      name: "Wrap Dress <b>",
      description: "A dress. </script><script>alert(1)</script>",
    });
  });
});
