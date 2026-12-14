import { Suspense } from "react";

import { FiltersSpace } from "@/components/listing/filters-space";
import { ProductCard } from "@/components/listing/product-card";
import { Hole } from "@/components/shell/hole";
import { LISTING_FIRST_ROW as FIRST_ROW } from "@/lib/catalog/listing";
import type { ProductTile } from "@/lib/catalog/types";
import type { MoneyFormat } from "@/lib/format/money";
import type { Translate } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { getStoreConfig } from "@/lib/store/server";
import {
  PRODUCT_CARDS,
  ProductCardPlaceholder,
} from "@/components/listing/product-card-placeholder";

// The design system's card grid (`nl-cards`): two columns on phones, three from md, four from xl,
// no gap, hairlines between the cards.
const GRID = `grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 ${PRODUCT_CARDS}`;

/**
 * One page of product cards (spec 03, section 3; spec 07, ProductCard). Prices are formatted with
 * the store config, so the grid is its own hole: a failure there degrades the grid, not the page
 * (spec 00, rule 21). While the config is read the hole shows the same cards, their images' boxes
 * empty and their prices' figures placeholders (D-113). `preload`: the first card's image is the page's one preloaded image.
 */
export function ProductGrid({
  store,
  products,
  t,
  preload = false,
}: {
  store: StoreContext;
  products: readonly ProductTile[];
  t: Translate;
  preload?: boolean;
}) {
  return (
    <Hole fallback={<ProductGridView products={products} money={null} t={t} preload={preload} />}>
      <ProductGridCards store={store} products={products} t={t} preload={preload} />
    </Hole>
  );
}

async function ProductGridCards({
  store,
  products,
  t,
  preload,
}: {
  store: StoreContext;
  products: readonly ProductTile[];
  t: Translate;
  preload: boolean;
}) {
  const config = await getStoreConfig(store);
  return <ProductGridView products={products} money={config} t={t} preload={preload} />;
}

/**
 * The cards in the grid's layout. `money` null while the store config is read: the cards without
 * their images (the hole's content sends those, so the HTML carries each srcset once) and with
 * their prices' figures as placeholders.
 */
export function ProductGridView({
  products,
  money,
  t,
  preload,
}: {
  products: readonly ProductTile[];
  money: MoneyFormat | null;
  t: Translate;
  preload: boolean;
}) {
  return (
    <ul
      aria-label={t("listing.products")}
      aria-busy={money ? undefined : true}
      className={GRID}
      data-slot="product-grid"
    >
      {products.map((product, index) => (
        <li key={product.uid}>
          <ProductCard
            product={product}
            money={money}
            t={t}
            image={
              !money
                ? "none"
                : preload && index === 0
                  ? "preload"
                  : index < FIRST_ROW
                    ? "eager"
                    : "lazy"
            }
            prefetch={index < FIRST_ROW ? "full" : "intent"}
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * A refine view's results not yet read (#577, D-188): above the cards, the active filters' row kept
 * free when the URL asks for a filter (`FiltersSpace`), as the results lay it out (one row of chips
 * and `ListingPending`'s gap), so the chips arrive without moving the grid. A page or a sort
 * reserves nothing: the owner chose to reserve the row on filtered pages only.
 */
export function RefineGridPlaceholder({
  count,
  kept,
  footerWaits,
}: {
  count: number;
  /** The listing's own parameters, which are no filters (the search's `q`, #592). */
  kept?: readonly string[];
  /** As `ListingGridPlaceholder`'s (#570). */
  footerWaits?: boolean;
}) {
  return (
    <div className="flex flex-col gap-5">
      <Suspense fallback={null}>
        <FiltersSpace kept={kept} />
      </Suspense>
      <ListingGridPlaceholder count={count} footerWaits={footerWaits} />
    </div>
  );
}

/**
 * A page of results not yet read (a refine view, a search, a category never rendered): `count`
 * placeholder cards in the grid's own layout (D-123). Fewer results move only what is below.
 * `footerWaits` hides the footer until the results replace it (`data-footer-waits`, #570): for a
 * search, whose answer is often far shorter than a page.
 */
export function ListingGridPlaceholder({
  count,
  footerWaits = false,
}: {
  count: number;
  footerWaits?: boolean;
}) {
  // A plain grid, not a list: a list would announce a count the page does not know yet.
  return (
    <div
      aria-busy="true"
      className={GRID}
      data-slot="product-grid"
      data-footer-waits={footerWaits ? "" : undefined}
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index}>
          <ProductCardPlaceholder />
        </div>
      ))}
    </div>
  );
}
