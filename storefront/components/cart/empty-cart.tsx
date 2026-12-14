import { ShoppingBagIcon } from "lucide-react";
import { unstable_rethrow } from "next/navigation";

import { ProductCard } from "@/components/listing/product-card";
import { TopCategoryLinks } from "@/components/shell/not-found-view";
import { Link } from "@/components/ui/link";
import { getCategoryListing, getNavigation } from "@/lib/catalog/server";
import type { NavCategory, ProductTile } from "@/lib/catalog/types";
import { IMAGE_SIZES } from "@/lib/image/sizes";
import { translator } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { getStoreConfig } from "@/lib/store/server";
import { PRODUCT_CARDS } from "@/components/listing/product-card-placeholder";

/** The category whose newest products the empty cart shows: the menu's "New In" (`url_key`). */
const NEW_IN_PATH = "/new-in";
const RAIL_SIZE = 4;

/**
 * The first products of the menu's "New In" category, from the cached menu and category reads (the
 * cart adds no Magento request of its own). None when the menu has no such category or the read
 * fails: the rail is left out.
 */
async function newIn(store: StoreContext, menu: readonly NavCategory[]): Promise<ProductTile[]> {
  const category = menu.find((entry) => entry.path === NEW_IN_PATH);
  if (!category) return [];
  try {
    const listing = await getCategoryListing(store, category.uid);
    return listing.listing.products.slice(0, RAIL_SIZE);
  } catch (error) {
    unstable_rethrow(error);
    return [];
  }
}

/**
 * The empty cart page as the Cart boards draw it: a bordered box with the bag, "Your cart is empty.",
 * a sign-in hint (P5-2 builds the page it links to) and the menu's top categories, then a rail of
 * new products. Also what a cookie naming no usable cart shows (spec 05, section 4.3).
 */
export async function EmptyCart({ store }: { store: StoreContext }) {
  const [config, menu] = await Promise.all([getStoreConfig(store), getNavigation(store)]);
  const t = translator(config.locale);
  const products = await newIn(store, menu);
  return (
    <div data-slot="cart-empty" className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-4 border bg-card px-6 py-10">
        <ShoppingBagIcon aria-hidden="true" className="size-6" />
        <h2 className="heading m-0 text-xl">{t("cart.empty")}</h2>
        <p className="m-0 text-muted-foreground">
          {t("cart.signInBefore")}{" "}
          {/* Not `textLinkVariants()`: the boards' text link with no 2 px
              hover line: that line is the primitive's own, and no board draws it (#537). */}
          <Link
            href="/sign-in?next=%2Fcart"
            prefetch="hover"
            className="underline underline-offset-3 outline-none focus-visible:focus-ring"
          >
            {t("cart.signIn")}
          </Link>{" "}
          {t("cart.signInAfter")}
        </p>
        <TopCategoryLinks categories={menu} label={t("cart.categories")} />
      </div>
      {products.length > 0 && (
        <section aria-labelledby="cart-new-in" className="flex flex-col gap-4">
          <h2 id="cart-new-in" className="heading m-0 text-xl">
            {t("cart.newIn")}
          </h2>
          <ul className={`m-0 grid list-none grid-cols-2 p-0 md:grid-cols-4 ${PRODUCT_CARDS}`}>
            {products.map((product) => (
              <li key={product.sku} className="min-w-0">
                <ProductCard product={product} money={config} t={t} sizes={IMAGE_SIZES.rail} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
