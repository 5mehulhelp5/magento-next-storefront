import type { Metadata } from "next";
import { Suspense } from "react";

import { readDeliveryNote } from "@/components/product/delivery-note";
import { ProductView } from "@/components/product/product-view";
import { ProductStructuredData } from "@/components/seo/product-structured-data";
import {
  orNotFound,
  PLACEHOLDER_PARAM,
  type StoreStaticParams,
  warmUpParams,
} from "@/components/shell/static-params";
import { getProduct } from "@/lib/catalog/server";
import { pageMetadata } from "@/lib/seo/metadata";
import { metadataOrNone, siteSeo } from "@/lib/seo/site";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";
import { warmUpProductUrlKeys } from "@/lib/warm-up/lists";

// The product page (spec 03, section 4). Everything but the stock and the buy button's state is
// in the static shell; P2-6 adds the stock hole, P2-5 the configurable product's options.

// The warm-up: the first row of each menu category first (#153), then every other product of the
// store, within its bound (spec 01, section 6; #553).
export async function generateStaticParams(parent: StoreStaticParams) {
  const keys = await warmUpParams("product", parent, warmUpProductUrlKeys, PLACEHOLDER_PARAM);
  return keys.map((urlKey) => ({ urlKey }));
}

// The product section is written in place in the static shell, with no Suspense boundary around it
// (as the category frame, #553, D-193): a blocking route, so a product not built in advance waits for
// its render on its first request; the warm-up lists every product within its bound. Its request-time parts (stock, the buy box's state, the rails)
// keep their own holes.
export const instant = false;

type ProductProps = PageProps<"/[store]/x-product/[urlKey]">;

/** Title, description, canonical URL and social tags from the cached product (spec 03, section 6). */
export async function generateMetadata({ params }: ProductProps): Promise<Metadata> {
  const urlKey = decodeURIComponent((await params).urlKey);
  const store = await storeFromRootParams();
  return metadataOrNone(async () => {
    const [product, site] = await Promise.all([
      orNotFound(urlKey, () => getProduct(store, urlKey)),
      siteSeo(store),
    ]);
    return pageMetadata(site, {
      title: product.metaTitle ?? product.name,
      description: product.summary,
      path: `/${product.urlKey}`,
      image: product.image,
      type: "product",
    });
  });
}

async function Product({ params }: Pick<PageProps<"/[store]/x-product/[urlKey]">, "params">) {
  const urlKey = decodeURIComponent((await params).urlKey);
  const store = await storeFromRootParams();
  // Started with the product's read: the note is rendered with the product (#577).
  const deliveryNote = readDeliveryNote(store);
  const [product, locale] = await Promise.all([
    orNotFound(urlKey, () => getProduct(store, urlKey)),
    storeLocale(store),
  ]);
  return (
    <>
      <ProductView store={store} product={product} locale={locale} deliveryNote={deliveryNote} />
      {/* Its own boundary: its price read never holds back the product's content. */}
      <Suspense fallback={null}>
        <ProductStructuredData store={store} product={product} />
      </Suspense>
    </>
  );
}

/**
 * The page's column as the Product boards draw it: 1440 px at most, a 32 px gutter (16 px on
 * phones), 20 px above and 64 px below, its parts 48 px apart.
 */
export default function ProductPage({ params }: PageProps<"/[store]/x-product/[urlKey]">) {
  return (
    <main
      data-template="product"
      className="mx-auto flex w-full max-w-360 flex-col gap-12 px-4 pt-5 pb-16 md:px-8"
    >
      <Product params={params} />
    </main>
  );
}
