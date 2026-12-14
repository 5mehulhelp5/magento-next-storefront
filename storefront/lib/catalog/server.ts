import { cacheLife } from "next/cache";

import { orThrow, settle, settleBriefly } from "@/lib/cache/failure";
import type { Settled } from "@/lib/cache/failure";

import {
  fetchCategoriesByUid,
  fetchCategoryBlockProducts,
  fetchCategoryListing,
  fetchCategoryProducts,
  fetchNavigation,
  fetchProduct,
  fetchBrands,
  fetchProductAttributeMetadata,
  fetchProductPrices,
  fetchProductRails,
  fetchProductStock,
  fetchProductsBySku,
} from "@/lib/catalog/operations";
import type {
  AttributeMetadata,
  BlockProductSort,
  Brand,
  CategoryListing,
  CategoryTile,
  Facet,
  ListingParams,
  NavCategory,
  Product,
  ProductPrices,
  ProductRails,
  ProductStock,
  ProductTile,
} from "@/lib/catalog/types";
import {
  tagCategories,
  tagCategory,
  tagCategoryListing,
  tagCmsBlock,
  tagConfig,
  tagNav,
  tagProduct,
  tagProducts,
} from "@/lib/cache/tags";
import { BLOCK_PRODUCTS_MAX } from "@/lib/catalog/types";
import type { StoreContext } from "@/lib/store/request";

/** The menu and the temporary home page: the category tree, limited to `include_in_menu` (spec 04, section 2). */
export async function getNavigation(store: StoreContext): Promise<NavCategory[]> {
  return orThrow(await cachedNavigation(store));
}

async function cachedNavigation(store: StoreContext): Promise<Settled<NavCategory[]>> {
  "use cache: remote";
  cacheLife("cms");
  tagNav(store);
  return settle(fetchNavigation(store));
}

/**
 * The facets of a category's listing for these filters, which the caller has parsed (spec 03,
 * section 3.2, D-184): what the filter panel lists for a facet with an active filter, read with
 * every other filter (`facetCountParams`: page 1, no sort, so one entry serves every sort and page).
 * `uid` is the category Magento is asked for (a subcategory filter's own uid: the same query), and
 * the entry is tagged as that category's default listing is.
 */
export async function getCategoryFacets(
  store: StoreContext,
  uid: string,
  params: ListingParams,
): Promise<readonly Facet[]> {
  return orThrow(await cachedCategoryFacets(store, uid, params));
}

async function cachedCategoryFacets(
  store: StoreContext,
  uid: string,
  params: ListingParams,
): Promise<Settled<readonly Facet[]>> {
  "use cache: remote";
  cacheLife("catalog");
  tagCategory({ uid });
  tagCategoryListing({ uid });
  const listing = await settle(fetchCategoryProducts(store, uid, params));
  if (!listing.ok) return listing;
  tagProducts(listing.value.products);
  return { ok: true, value: listing.value.facets };
}

/**
 * A category's header and page 1 of its default listing; NotFoundError when there is none. The
 * navigation tag covers the breadcrumbs: a parent category's save does not emit this one's tag.
 */
export async function getCategoryListing(
  store: StoreContext,
  uid: string,
): Promise<CategoryListing> {
  return orThrow(await cachedCategoryListing(store, uid));
}

async function cachedCategoryListing(
  store: StoreContext,
  uid: string,
): Promise<Settled<CategoryListing>> {
  "use cache: remote";
  cacheLife("catalog");
  tagCategory({ uid });
  tagCategoryListing({ uid });
  tagNav(store);
  const category = await settle(fetchCategoryListing(store, uid));
  if (category.ok) tagProducts(category.value.listing.products);
  return category;
}

/**
 * The labels and input types of the product attributes visible on the storefront: one entry per
 * store. No Magento tag reaches it when an attribute is edited, so the store's config tag and the
 * `config` lifetime are its refresh.
 */
export async function getProductAttributeMetadata(
  store: StoreContext,
): Promise<AttributeMetadata[]> {
  return orThrow(await cachedProductAttributeMetadata(store));
}

async function cachedProductAttributeMetadata(
  store: StoreContext,
): Promise<Settled<AttributeMetadata[]>> {
  "use cache: remote";
  cacheLife("config");
  tagConfig(store);
  return settle(fetchProductAttributeMetadata(store));
}

/**
 * The shop's brands, for the BrandStrip block (spec 04, section 4.4): one entry per store. An option
 * added or renamed in the admin sends no catalogue or CMS tag, so the store's config tag and the
 * `config` lifetime are its refresh, as for the attribute labels above.
 */
export async function getBrands(store: StoreContext): Promise<Brand[]> {
  return orThrow(await cachedBrands(store));
}

async function cachedBrands(store: StoreContext): Promise<Settled<Brand[]>> {
  "use cache: remote";
  cacheLife("config");
  tagConfig(store);
  return settleBriefly(fetchBrands(store));
}

/**
 * Product content by URL key; NotFoundError when there is none. The spec table's labels are read
 * apart, with `getProductAttributeMetadata`, so their failure degrades only the table. The
 * categories of its breadcrumb trail tag it too: a category's save does not emit its products' tags.
 * So does its content block (`content_block`), whose publish refreshes the entry.
 */
export async function getProduct(store: StoreContext, urlKey: string): Promise<Product> {
  return orThrow(await cachedProduct(store, urlKey));
}

async function cachedProduct(store: StoreContext, urlKey: string): Promise<Settled<Product>> {
  "use cache: remote";
  cacheLife("catalog");
  const product = await settle(fetchProduct(store, urlKey));
  if (product.ok) {
    tagProduct(product.value);
    tagCategories(product.value.breadcrumbs);
    const block = product.value.contentBlock;
    if (block) tagCmsBlock({ identifier: block.identifier, id: block.id });
  }
  return product;
}

/** The guest price of a product and its variants (spec 01, section 3.2). */
export async function getProductPrices(store: StoreContext, sku: string): Promise<ProductPrices> {
  return orThrow(await cachedProductPrices(store, sku));
}

async function cachedProductPrices(
  store: StoreContext,
  sku: string,
): Promise<Settled<ProductPrices>> {
  "use cache: remote";
  cacheLife("price");
  const prices = await settle(fetchProductPrices(store, sku));
  // A grouped child's save does not carry its parent's tag (Magento adds a parent's only for a
  // configurable product's children), so the children's own tags reach the entry.
  if (prices.ok) tagProducts([prices.value, ...prices.value.children]);
  return prices;
}

/**
 * A product's related and upsell rails (spec 01, section 3.2): tagged with the product and every
 * product the rails show, so a save of any of them refreshes it.
 */
export async function getProductRails(store: StoreContext, sku: string): Promise<ProductRails> {
  return orThrow(await cachedProductRails(store, sku));
}

async function cachedProductRails(
  store: StoreContext,
  sku: string,
): Promise<Settled<ProductRails>> {
  "use cache: remote";
  cacheLife("catalog");
  const read = await settle(fetchProductRails(store, sku));
  if (!read.ok) return read;
  const { product, rails } = read.value;
  tagProduct(product);
  tagProducts([...rails.related, ...rails.upsell], [sku]);
  return { ok: true, value: rails };
}

/**
 * The stock of a product and its variants (spec 01, section 3.2; spec 03, section 4), by POST,
 * profile `stock`: under five minutes, so it is never prerendered and is read in a request-time
 * hole. Tagged with the product and each variant, so a stock save reaches it through the bridge;
 * without one, the lifetime alone shows a change within about a minute.
 */
export async function getProductStock(store: StoreContext, sku: string): Promise<ProductStock> {
  return orThrow(await cachedProductStock(store, sku));
}

async function cachedProductStock(
  store: StoreContext,
  sku: string,
): Promise<Settled<ProductStock>> {
  "use cache: remote";
  cacheLife("stock");
  const stock = await settle(fetchProductStock(store, sku));
  // Grouped children and bundle selections' products are tagged too: their saves do not carry
  // the parent's tag, as a configurable product's variants' do.
  if (stock.ok) tagProducts([stock.value, ...stock.value.variants, ...stock.value.children], [sku]);
  return stock;
}

/**
 * Listing tiles for the SKUs of a CMS product block (spec 04, sections 4.3 and 4.4), in the block's
 * order; missing or disabled products drop out. One `tagProducts(products, skus)` call tags the
 * products shown and every SKU asked for, at most 48 of each (#138), so a product saved later, or a
 * missing SKU created, refreshes the entry.
 */
export async function getProductsBySku(
  store: StoreContext,
  skus: readonly string[],
): Promise<ProductTile[]> {
  return orThrow(await cachedProductsBySku(store, skus));
}

async function cachedProductsBySku(
  store: StoreContext,
  skus: readonly string[],
): Promise<Settled<ProductTile[]>> {
  "use cache: remote";
  cacheLife("catalog");
  const products = await settleBriefly(fetchProductsBySku(store, skus));
  if (products.ok) tagProducts(products.value, skus.slice(0, BLOCK_PRODUCTS_MAX));
  return products;
}

/**
 * The first products of a category in a CMS product grid's order (spec 04, section 4.4): tagged
 * with the category, its listing (a product assigned or removed) and the products shown.
 */
export async function getCategoryBlockProducts(
  store: StoreContext,
  uid: string,
  sort: BlockProductSort,
  count: number,
): Promise<ProductTile[]> {
  return orThrow(await cachedCategoryBlockProducts(store, uid, sort, count));
}

async function cachedCategoryBlockProducts(
  store: StoreContext,
  uid: string,
  sort: BlockProductSort,
  count: number,
): Promise<Settled<ProductTile[]>> {
  "use cache: remote";
  cacheLife("catalog");
  tagCategory({ uid });
  tagCategoryListing({ uid });
  const products = await settleBriefly(fetchCategoryBlockProducts(store, uid, sort, count));
  if (products.ok) tagProducts(products.value);
  return products;
}

/** The categories of a CMS category-tiles block, in its order; missing ones drop out. */
export async function getCategoriesByUid(
  store: StoreContext,
  uids: readonly string[],
): Promise<CategoryTile[]> {
  return orThrow(await cachedCategoriesByUid(store, uids));
}

async function cachedCategoriesByUid(
  store: StoreContext,
  uids: readonly string[],
): Promise<Settled<CategoryTile[]>> {
  "use cache: remote";
  cacheLife("catalog");
  tagCategories(uids.map((uid) => ({ uid })));
  return settleBriefly(fetchCategoriesByUid(store, uids));
}
