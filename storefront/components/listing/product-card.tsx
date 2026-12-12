import type { ReactNode } from "react";

import { Image } from "@/components/ui/image";

import { imageMorphName } from "@/components/listing/image-morph";
import { ImageMorphSource } from "@/components/listing/image-morph-source";
import { ProductCardLink } from "@/components/listing/product-card-link";
import { TilePrice } from "@/components/listing/tile-price";
import type { LinkPrefetch } from "@/components/ui/link";
import type { ProductTile } from "@/lib/catalog/types";
import type { MoneyFormat } from "@/lib/format/money";
import type { Translate } from "@/lib/i18n/messages";
import { IMAGE_SIZES } from "@/lib/image/sizes";

/** The card's 4:5 image box. */
const IMAGE_BOX = "relative aspect-[4/5] overflow-hidden bg-muted";

/** Swatches shown before the rest are summed up as "+N". */
const SWATCHES_SHOWN = 5;

/** `none`: the image's box without the image (a placeholder card, whose srcset would be sent twice). */
export type ProductCardImage = "preload" | "eager" | "lazy" | "none";

/**
 * A listing tile (spec 07, ProductCard; the design system's `nl-card`): the 4:5 image, then a
 * configurable product's colour swatches as 12 px dots, the name, the attributes the store lists for
 * cards ("Linen · Relaxed") and the guest price under a hairline. No stock badge: tiles are cached
 * and public, stock is read at request time (spec 03, section 3.1); the wishlist, read at request
 * time, passes its own (`stock`). The whole card follows the
 * name's link. Its hairlines are on its right and bottom edges; the grid around it draws the top
 * and left ones (`PRODUCT_CARDS`), so neighbouring cards share one. Grids, rails, search results
 * and the CMS product blocks all use it.
 */
export function ProductCard({
  product,
  money,
  t,
  image = "lazy",
  prefetch = "intent",
  sizes = IMAGE_SIZES.tile,
  stock,
}: {
  product: ProductTile;
  /** Null while the store config is read: the price's figures are placeholders (D-113). */
  money: MoneyFormat | null;
  t: Translate;
  /**
   * `preload` for the page's one LCP candidate (spec 03, section 1), `eager` for the first row:
   * loaded at once, never preloaded.
   */
  image?: ProductCardImage;
  /** `full` for the first row (spec 02, section 7). */
  prefetch?: LinkPrefetch;
  /** The image's `sizes`, for a layout other than the listing grid's (a product rail). */
  sizes?: string;
  /** A stock badge beside the price, where stock was read at request time (the wishlist). */
  stock?: ReactNode;
}) {
  // The image the product page's gallery morphs from (spec 07 section 8); a placeholder card has none.
  const morph =
    money !== null && product.image !== null && image !== "none"
      ? imageMorphName(product.urlKey)
      : undefined;
  return (
    <article
      // A placeholder card (no money yet) has its own slot and no SKU: while the content streams in,
      // a count of the page's product cards never counts both.
      data-slot={money ? "product-card" : "product-card-placeholder"}
      data-sku={money ? product.sku : undefined}
      className="group relative grid h-full grid-rows-[auto_1fr] border-r border-b bg-card text-card-foreground"
    >
      {morph && product.image ? (
        <ImageMorphSource name={morph} src={product.image.url} sizes={sizes} className={IMAGE_BOX}>
          <ProductImage image={product.image} name={product.name} sizes={sizes} loading={image} />
        </ImageMorphSource>
      ) : (
        <div data-slot="product-card-image" className={IMAGE_BOX}>
          {product.image && image !== "none" && (
            <ProductImage image={product.image} name={product.name} sizes={sizes} loading={image} />
          )}
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-1.5 px-2.5 pt-2.5 pb-3">
        {product.swatches && <TileSwatches swatches={product.swatches} t={t} />}
        <h3 className="text-sm font-medium wrap-label">
          <ProductCardLink
            href={`/${product.urlKey}`}
            prefetch={prefetch}
            morph={morph}
            className="outline-none group-hover:underline group-hover:underline-offset-3 focus-visible:focus-ring after:absolute after:inset-0"
          >
            {product.name}
          </ProductCardLink>
        </h3>
        <TileDetails product={product} t={t} />
        {product.price && (
          <div
            data-slot="product-card-foot"
            className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t pt-1.5"
          >
            <TilePrice price={product.price} money={money} t={t} />
            {stock}
          </div>
        )}
      </div>
    </article>
  );
}

function ProductImage({
  image,
  name,
  sizes,
  loading,
}: {
  image: NonNullable<ProductTile["image"]>;
  name: string;
  sizes: string;
  loading: ProductCardImage;
}) {
  const img = (
    <Image
      src={image.url}
      // The name follows as the link's text; repeating it as alt text reads it twice.
      alt={image.label === name ? "" : image.label}
      fill
      sizes={sizes}
      preload={loading === "preload"}
      loading={loading === "eager" ? "eager" : undefined}
      className="object-cover"
    />
  );
  // React's server renderer adds a preload hint for every eager <img> of the shell outside a
  // <picture>, so the first row's are not preloaded; the page keeps its one, which `Image`'s own
  // preload() sends (spec 03 section 1, #395, D-149). Every position has the <picture>, so a card
  // that moves between positions keeps its <img>.
  return <picture>{img}</picture>;
}

/**
 * "Linen · Relaxed": the values of the attributes the store lists for cards (D-091), in its order;
 * nothing when the product has none.
 */
function TileDetails({ product, t }: { product: ProductTile; t: Translate }) {
  if (product.attributes.length === 0) return null;
  return (
    <p data-slot="product-card-details" className="text-xs text-muted-foreground wrap-label">
      {product.attributes
        .map((attribute) => attribute.value)
        .join(t("listing.tileDetailSeparator"))}
    </p>
  );
}

function TileSwatches({
  swatches,
  t,
}: {
  swatches: NonNullable<ProductTile["swatches"]>;
  t: Translate;
}) {
  const shown = swatches.values.slice(0, SWATCHES_SHOWN);
  const more = swatches.values.length - shown.length;
  return (
    <ul aria-label={swatches.label} className="flex flex-wrap items-center gap-1">
      {shown.map((swatch) => (
        <li key={swatch.uid} title={swatch.label} className="flex">
          {swatch.color ? (
            <span
              aria-hidden="true"
              className="size-3 rounded-[9999px] shadow-[inset_0_0_0_1px_var(--input)]"
              style={{ backgroundColor: swatch.color }}
            />
          ) : swatch.image ? (
            <Image
              src={swatch.image}
              alt=""
              width={12}
              height={12}
              className="size-3 rounded-[9999px] object-cover shadow-[inset_0_0_0_1px_var(--input)]"
            />
          ) : null}
          <span className="sr-only">{swatch.label}</span>
        </li>
      ))}
      {more > 0 && (
        <li className="figure ml-0.5 text-[11px] leading-3 text-muted-foreground">
          <span aria-hidden="true">{t("listing.moreSwatches", { count: more })}</span>
          <span className="sr-only">{t("listing.moreSwatchesLabel", { count: more })}</span>
        </li>
      )}
    </ul>
  );
}
