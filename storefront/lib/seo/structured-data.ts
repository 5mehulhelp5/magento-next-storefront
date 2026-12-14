import type {
  AggregateOffer,
  BreadcrumbList,
  ItemAvailability,
  Offer,
  Organization,
  Product as SchemaProduct,
  WebSite,
  WithContext,
} from "schema-dts";

import type { CategoryLink, Product, ProductPrices, StockState } from "@/lib/catalog/types";
import { imageUrl } from "@/lib/image/url";
import { absoluteUrl, SOCIAL_IMAGE_WIDTH } from "@/lib/seo/metadata";

// JSON-LD (spec 03, section 6). Pure, so unit tests validate it with the same schema validator as
// the browser tests. Every price is Magento's guest price as it returned it (spec 00, rule 17).

export type StructuredData =
  | WithContext<SchemaProduct>
  | WithContext<BreadcrumbList>
  | WithContext<Organization>
  | WithContext<WebSite>;

/**
 * A product with its guest price: an `Offer` for one price, an `AggregateOffer` with the low and
 * high price when its variants or options differ (a configurable product's range). Its
 * availability is the product's own state in the stock entry, the one its stock badge shows
 * (#563); without stock (its read failed) the offer has none.
 */
export function productJsonLd({
  origin,
  product,
  prices,
  currency,
  stock,
}: {
  origin: string;
  product: Product;
  prices: ProductPrices;
  currency: string;
  stock: Pick<StockState, "inStock"> | null;
}): WithContext<SchemaProduct> {
  const url = absoluteUrl(origin, `/${product.urlKey}`);
  const availability: ItemAvailability | null =
    stock === null
      ? null
      : stock.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock";
  const offer: Offer | AggregateOffer =
    prices.maximum > prices.minimum
      ? {
          "@type": "AggregateOffer",
          lowPrice: prices.minimum,
          highPrice: prices.maximum,
          priceCurrency: currency,
          ...(availability !== null && { availability }),
          url,
        }
      : {
          "@type": "Offer",
          price: prices.minimum,
          priceCurrency: currency,
          ...(availability !== null && { availability }),
          url,
        };
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    url,
    ...(product.summary && { description: product.summary }),
    ...(product.gallery.length > 0 && {
      image: product.gallery.map((image) => imageUrl(image.url, SOCIAL_IMAGE_WIDTH)),
    }),
    offers: offer,
  };
}

/**
 * The breadcrumb trail of a page: its ancestors, then the page itself. Null with no ancestors, as
 * the page shows no breadcrumbs then and a trail needs two items.
 */
export function breadcrumbJsonLd(
  origin: string,
  ancestors: readonly CategoryLink[],
  page: { readonly name: string; readonly path: string },
): WithContext<BreadcrumbList> | null {
  if (ancestors.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [...ancestors, page].map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(origin, crumb.path),
    })),
  };
}

/** The shop as an organisation; null while the store has no name (#165). */
export function organizationJsonLd(
  origin: string,
  name: string | null,
): WithContext<Organization> | null {
  if (name === null) return null;
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name,
    url: absoluteUrl(origin, "/"),
  };
}

/** The site with its search (`/search?q=`, spec 03, section 5) as a search action. */
export function webSiteJsonLd(origin: string, name: string | null): WithContext<WebSite> {
  // `query-input` is schema.org's input annotation of an action, which schema-dts does not type.
  const search = {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      // The braces are the template's, not URL-encoded.
      urlTemplate: `${new URL("/search", origin).href}?q={search_term_string}`,
    },
    "query-input": "required name=search_term_string",
  } as const;
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    ...(name !== null && { name }),
    url: absoluteUrl(origin, "/"),
    potentialAction: search,
  };
}

/**
 * JSON-LD as script text: `<` is escaped, so no value can close the script element or open a
 * comment in it.
 */
export function serializeJsonLd(data: StructuredData): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}
