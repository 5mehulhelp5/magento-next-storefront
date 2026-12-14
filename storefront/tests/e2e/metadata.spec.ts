import { expect, test } from "@playwright/test";
import type { APIRequestContext } from "@playwright/test";

import { en } from "@/messages/en";

import { invalid, jsonLdScripts, validateJsonLd } from "../support/structured-data";
import { requestCount } from "./support/fixture-origin";
import { readStaticShell } from "./support/static-shell";

// Metadata and structured data (P2-9; spec 03, section 6 and check 6), in both projects: CI runs
// them against the fixture origin. The metadata and the BreadcrumbList are read from the static
// shell, so they are proven to be prerendered, not request-time. A product's `Product` entry is a
// request-time hole (#563): its availability is the stock badge's, so it is read from the whole
// document, as a crawler gets it, and proven absent from the shell. The JSON-LD is validated
// offline with the pinned schema.org vocabulary (tests/support/structured-data.ts).

function head(html: string): string {
  return html.slice(0, html.indexOf("</head>"));
}

function attribute(html: string, tag: RegExp, name: string): string | null {
  const element = tag.exec(html)?.[0];
  if (!element) return null;
  return new RegExp(`\\b${name}="([^"]*)"`).exec(element)?.[1] ?? null;
}

const meta = (html: string, key: string) =>
  attribute(head(html), new RegExp(`<meta\\b[^>]*\\b(?:name|property)="${key}"[^>]*>`), "content");

const canonical = (html: string) =>
  attribute(head(html), /<link\b[^>]*\brel="canonical"[^>]*>/, "href");

async function validStructuredData(html: string) {
  const items = jsonLdScripts(html);
  expect(invalid(await validateJsonLd(items))).toEqual([]);
  return items;
}

/** The whole document of `path`, its request-time holes included. */
async function wholeDocument(request: APIRequestContext, path: string): Promise<string> {
  const response = await request.get(path);
  expect(response.status()).toBe(200);
  return response.text();
}

type Offer = {
  "@type": string;
  price?: number;
  lowPrice?: number;
  highPrice?: number;
  availability?: string;
};

/** The `Product` entry's offer in the whole document; exactly one `Product` entry. */
async function productOffer(html: string): Promise<Offer> {
  const products = (await validStructuredData(html)).filter((item) => item["@type"] === "Product");
  expect(products).toHaveLength(1);
  return products[0]!.offers as Offer;
}

/** The price the page shows: the final price of the product's price, not its placeholder's. */
function shownPrice(html: string): number | null {
  const value = /<div data-slot="product-price"[^>]*>[\s\S]*?<data value="([^"]+)"/.exec(html)?.[1];
  return value === undefined ? null : Number(value);
}

/** The buy boxes' stock states in the document, the fallback's ("unknown") left out. */
function shownStock(html: string): string[] {
  return [...html.matchAll(/data-slot="buy-box" data-stock="([^"]+)"/g)]
    .map((match) => match[1]!)
    .filter((state) => state !== "unknown");
}

test("a product page's shell has its metadata and BreadcrumbList, its document a valid Product", async ({
  page,
  request,
}) => {
  const { html } = await readStaticShell(request, "/e2e-simple", { warm: true });

  expect(html).toMatch(/<title>E2E Simple<\/title>/);
  expect(new URL(canonical(html) ?? "").pathname).toBe("/e2e-simple");
  expect(meta(html, "robots")).toBeNull();
  expect(meta(html, "description")).toBe("E2E Simple is browser-test data.");
  expect(meta(html, "og:title")).toBe("E2E Simple");
  expect(meta(html, "og:locale")).toBe("en_US");
  // The base image (E2E Simple has none, so Magento's placeholder).
  expect(meta(html, "og:image")).toMatch(/^https?:\/\//);
  expect(meta(html, "twitter:card")).toBe("summary_large_image");
  // The tags Next.js's metadata cannot write, placed in the head by React.
  expect(meta(html, "og:type")).toBe("product");
  expect(meta(html, "product:price:amount")).toMatch(/^\d+(\.\d+)?$/);
  expect(meta(html, "product:price:currency")).toBe("USD");

  // The shell has the trail; the product, whose availability is read at request time, is not in it.
  const items = await validStructuredData(html);
  expect(items.map((item) => item["@type"])).toEqual(["BreadcrumbList"]);
  const product = jsonLdScripts(await wholeDocument(request, "/e2e-simple")).find(
    (item) => item["@type"] === "Product",
  );
  expect(product).toMatchObject({
    name: "E2E Simple",
    sku: "E2E-SIMPLE",
    offers: {
      "@type": "Offer",
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
    },
  });
  // Magento's guest price, the one the page shows.
  expect(String((product?.offers as { price: number } | undefined)?.price)).toBe(
    meta(html, "product:price:amount"),
  );
  const trail = items.find((item) => item["@type"] === "BreadcrumbList");
  expect(
    ((trail?.itemListElement ?? []) as Array<{ name: string; item: string }>).map(
      ({ name, item }) => [name, new URL(item).pathname],
    ),
  ).toEqual([
    ["E2E fixtures", "/e2e"],
    ["E2E product types", "/e2e/types"],
    ["E2E Simple", "/e2e-simple"],
  ]);

  // Spec 03 check 6: one <h1> on the rendered page. The preloaded LCP image is checked by the
  // product page's static-shell test.
  await page.goto("/e2e-simple");
  await expect(page.getByRole("heading", { level: 1, name: "E2E Simple" })).toBeVisible();
  await expect(page.locator("h1")).toHaveCount(1);
  // The trail the BreadcrumbList describes is the one the page shows after "Home" (D-101: the
  // visible trail starts at the home page, the structured data leaves it out).
  const shown = page.getByRole("navigation", { name: en.product.breadcrumb });
  await expect(shown.getByRole("link")).toHaveText([
    en.header.home,
    "E2E fixtures",
    "E2E product types",
  ]);
  await expect(shown.getByRole("link", { name: en.header.home })).toHaveAttribute("href", "/");
  await expect(shown.locator('[aria-current="page"]')).toHaveText("E2E Simple");
  await expect(shown.getByRole("link", { name: "E2E product types" })).toHaveAttribute(
    "href",
    "/e2e/types",
  );
});

test("a product whose price is a range is an AggregateOffer", async ({ request }) => {
  const offer = await productOffer(await wholeDocument(request, "/e2e-config"));
  expect(offer).toMatchObject({ "@type": "AggregateOffer", priceCurrency: "USD" });
  expect(offer.highPrice).toBeGreaterThan(offer.lowPrice ?? Infinity);
});

// #563: crawlers read what the shopper sees. The availability is the stock badge's (the stock
// entry, the same read in the same response), and the price the one the page shows, for a product
// in stock, a sold-out one and a configurable one (whose buy box asks for options while in stock).
for (const { path, availability, stock } of [
  { path: "/e2e-simple", availability: "InStock", stock: ["in-stock", "low"] },
  { path: "/e2e-soldout", availability: "OutOfStock", stock: ["sold-out"] },
  { path: "/e2e-config", availability: "InStock", stock: [] },
]) {
  test(`${path}'s Product data says what the page shows`, async ({ request }) => {
    const html = await wholeDocument(request, path);
    const offer = await productOffer(html);
    expect(offer.availability).toBe(`https://schema.org/${availability}`);
    const shown = shownStock(html);
    if (stock.length === 0) expect(shown).toEqual([]);
    else for (const state of shown) expect(stock).toContain(state);
    if (stock.length > 0) expect(shown.length).toBeGreaterThan(0);
    expect(shown.includes("sold-out")).toBe(availability === "OutOfStock");
    // A configurable product shows its lowest price ("From …") until an option is chosen.
    expect(shownPrice(html)).toBe(
      offer["@type"] === "AggregateOffer" ? offer.lowPrice : offer.price,
    );
  });
}

// The Product hole reads the stock entry beside the stock box: Next.js joins the two invocations
// of the cached read, so a page whose entry is missing or expired asks Magento for its stock once.
// Counted by the fixture origin, per SKU; run alone, the entry is cold.
test("a product page asks Magento for its stock once", async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== "fixture-origin", "counts requests at the fixture origin");
  const variables = { sku: "E2E-SOLDOUT" };
  const before = await requestCount("ProductStock", variables);
  const offer = await productOffer(await wholeDocument(request, "/e2e-soldout"));
  expect(offer.availability).toBe("https://schema.org/OutOfStock");
  expect(await requestCount("ProductStock", variables)).toBeLessThanOrEqual(before + 1);
});

// A product the page does not sell online (a required file option, D-150) shows no stock, so its
// structured data states no availability and the page asks Magento for no stock.
test("a product not sold online has no availability and no stock read", async ({
  request,
}, testInfo) => {
  const variables = { sku: "E2E-CUSTOM-FILE" };
  const counted = testInfo.project.name === "fixture-origin";
  const before = counted ? await requestCount("ProductStock", variables) : 0;
  const html = await wholeDocument(request, "/e2e-custom-file");
  expect(html).toContain(en.product.notAvailable);
  expect(shownStock(html)).toEqual([]);
  const offer = await productOffer(html);
  expect(offer).not.toHaveProperty("availability");
  if (counted) expect(await requestCount("ProductStock", variables)).toBe(before);
});

test("a category's default view is canonical, with a valid BreadcrumbList", async ({
  page,
  request,
}) => {
  const { html } = await readStaticShell(request, "/e2e/types", { warm: true });
  expect(html).toMatch(/<title>E2E product types<\/title>/);
  expect(new URL(canonical(html) ?? "").pathname).toBe("/e2e/types");
  expect(meta(html, "robots")).toBeNull();
  expect(meta(html, "og:type")).toBe("website");

  const items = await validStructuredData(html);
  expect(items.map((item) => item["@type"])).toEqual(["BreadcrumbList"]);

  await page.goto("/e2e/types");
  await expect(page.locator("h1")).toHaveCount(1);
});

// Read as HTML rather than opened in a browser: the page's product links would be prefetched, and
// those requests would need recordings of their own in the fixture origin.
test("a sorted category view is noindex, follow, keeping the category's title", async ({
  request,
}) => {
  const html = await (await request.get("/e2e/types?sort=name")).text();
  expect(html).toMatch(/<title>E2E product types<\/title>/);
  // The refine view's metadata waits for its uncached Magento call, so Next.js streams it into the
  // body for a browser (and into the head for an HTML-limited bot).
  expect(attribute(html, /<meta\b[^>]*\bname="robots"[^>]*>/, "content")).toBe("noindex, follow");
  expect(html).not.toMatch(/<link\b[^>]*\brel="canonical"/);
});

test("the home page's shell has valid Organization and WebSite data", async ({ request }) => {
  const { html } = await readStaticShell(request, "/", { postponed: false });
  expect(new URL(canonical(html) ?? "").pathname).toBe("/");
  const items = await validStructuredData(html);
  const website = items.find((item) => item["@type"] === "WebSite");
  expect(website?.potentialAction).toMatchObject({
    "@type": "SearchAction",
    target: { urlTemplate: expect.stringMatching(/\/search\?q=\{search_term_string\}$/) },
  });
  expect(items.some((item) => item["@type"] === "Organization")).toBe(true);
});

test("the search page is noindex, follow, without a canonical URL", async ({ request }) => {
  const html = await (await request.get("/search?q=dress")).text();
  expect(html).toContain(`<title>${en.search.title}</title>`);
  expect(meta(html, "robots")).toBe("noindex, follow");
  expect(canonical(html)).toBeNull();
});
