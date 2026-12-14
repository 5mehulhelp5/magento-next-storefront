import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";

import { JsonLd } from "@/components/seo/json-ld";
import { sellsOnline } from "@/lib/catalog/product-choice";
import { getProductPrices, getProductStock } from "@/lib/catalog/server";
import type { Product, ProductPrices, StockState } from "@/lib/catalog/types";
import { env } from "@/lib/config/env";
import { breadcrumbJsonLd, productJsonLd } from "@/lib/seo/structured-data";
import type { StoreContext } from "@/lib/store/request";
import { getStoreConfig } from "@/lib/store/server";

type GuestPrice = { prices: ProductPrices; currency: string };

/**
 * A product page's structured data (spec 03, section 6). In its static shell: the breadcrumb trail
 * and the Open Graph product tags Next.js's metadata cannot write (React places `<meta>` elements
 * in the head). The product with its guest price is its own request-time hole (#563): its
 * availability is the stock badge's (`getProductStock`), too short-lived to prerender. Without a
 * price it has no product entry, as one without an offer is not valid; its failure never reaches
 * the page.
 */
export async function ProductStructuredData({
  store,
  product,
}: {
  store: StoreContext;
  product: Product;
}) {
  const origin = env.storefrontOrigin;
  const priced = await guestPrice(store, product.sku);
  return (
    <>
      <meta property="og:type" content="product" />
      {priced && (
        <>
          <meta property="product:price:amount" content={String(priced.prices.minimum)} />
          <meta property="product:price:currency" content={priced.currency} />
        </>
      )}
      <JsonLd
        data={[
          breadcrumbJsonLd(origin, product.breadcrumbs, {
            name: product.name,
            path: `/${product.urlKey}`,
          }),
        ]}
      />
      {priced && (
        <Suspense fallback={null}>
          <ProductJsonLd store={store} product={product} priced={priced} />
        </Suspense>
      )}
    </>
  );
}

/**
 * The `Product` entry, read at request time: the price is the one the shell's tags and the visible
 * price show, the availability the one the stock badge shows. A product the page does not sell
 * online has no stock badge, so no availability and no stock read; a failed stock read leaves only
 * the availability out.
 */
async function ProductJsonLd({
  store,
  product,
  priced,
}: {
  store: StoreContext;
  product: Product;
  priced: GuestPrice;
}) {
  const stock = sellsOnline(product) ? await productStock(store, product.sku) : null;
  return (
    <JsonLd data={[productJsonLd({ origin: env.storefrontOrigin, product, ...priced, stock })]} />
  );
}

async function productStock(store: StoreContext, sku: string): Promise<StockState | null> {
  try {
    return await getProductStock(store, sku);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

async function guestPrice(store: StoreContext, sku: string): Promise<GuestPrice | null> {
  try {
    const [prices, config] = await Promise.all([
      getProductPrices(store, sku),
      getStoreConfig(store),
    ]);
    return { prices, currency: config.currency };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
