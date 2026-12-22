import { CircleCheckIcon, CircleXIcon, TriangleAlertIcon } from "lucide-react";

import { ProductCard } from "@/components/listing/product-card";
import { HeartIcon } from "@/components/wishlist/heart-icon";
import { PRODUCT_CARDS } from "@/components/listing/product-card-placeholder";
import { badgeVariants } from "@/components/ui/badge-variants";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import {
  MergeGuestWishlist,
  WishlistAddToCart,
  WishlistRemove,
} from "@/components/wishlist/wishlist-actions";
import type { StockState } from "@/lib/catalog/types";
import { formatNumber } from "@/lib/format/number";
import type { MoneyFormat } from "@/lib/format/money";
import type { Translate } from "@/lib/i18n/messages";
import { IMAGE_SIZES } from "@/lib/image/sizes";
import type { Wishlist, WishlistItem } from "@/lib/wishlist/types";

// "Account · wishlist" (the AccountPages boards; spec 05 section 5, D-165): the kept products as the
// listing's cards, four across from md and two on phones, each with its stock and, under it, what
// can be done (one row from lg, a column below, where a card is too narrow for both): Add to cart (one press), Choose options or View (the product page), and Remove. With
// none, the empty box with the heart. `wishlist` null draws the hole's placeholder: four cards.

const PLACEHOLDER_CARDS = 4;

/** The card's stock, as the buy box draws it: a word with an icon (spec 07 section 3.1). */
function StockBadge({ stock, t, locale }: { stock: StockState; t: Translate; locale: string }) {
  if (!stock.inStock) {
    return (
      <span data-slot="stock-status" className={badgeVariants({ variant: "outline" })}>
        <CircleXIcon aria-hidden="true" className="size-3" />
        {t("product.soldOut")}
      </span>
    );
  }
  if (stock.onlyLeft !== null) {
    return (
      <span data-slot="stock-status" className={badgeVariants({ variant: "warning" })}>
        <TriangleAlertIcon aria-hidden="true" className="size-3" />
        {t("product.onlyLeft", { count: formatNumber(stock.onlyLeft, locale) })}
      </span>
    );
  }
  return (
    <span data-slot="stock-status" className={badgeVariants({ variant: "success" })}>
      <CircleCheckIcon aria-hidden="true" className="size-3" />
      {t("product.inStock")}
    </span>
  );
}

function Item({
  item,
  money,
  t,
  locale,
}: {
  item: WishlistItem;
  money: MoneyFormat;
  t: Translate;
  locale: string;
}) {
  const href = `/${item.product.urlKey}`;
  return (
    <div
      data-slot="wishlist-item"
      data-sku={item.product.sku}
      className="flex flex-col border-r border-b bg-card"
    >
      {/* Not stretched to the row: the buttons follow the card's own content, as on the board. */}
      <div>
        <ProductCard
          product={item.product}
          money={money}
          t={t}
          prefetch="hover"
          sizes={IMAGE_SIZES.rail}
          stock={<StockBadge stock={item.stock} t={t} locale={locale} />}
        />
      </div>
      <div className="flex flex-col gap-2 px-2.5 pb-3 lg:flex-row lg:flex-wrap">
        {item.action === "add" ? (
          <WishlistAddToCart product={item.product} customOptions={item.customOptions} />
        ) : (
          <Link
            href={href}
            prefetch="hover"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            {item.action === "view"
              ? t("accountPages.wishlistView")
              : t("accountPages.wishlistChooseOptions")}
          </Link>
        )}
        <WishlistRemove id={item.id} name={item.product.name} />
      </div>
    </div>
  );
}

/**
 * An item while the wishlist is read: the card's frame in the card's own layout (its image box, a
 * line for the name, one for the attributes, the price and the stock badge under the hairline),
 * then the two buttons' row.
 */
function ItemPlaceholder() {
  return (
    <div data-slot="wishlist-item" className="flex flex-col border-r border-b bg-card">
      <div className="grid h-full grid-cols-1 grid-rows-[auto_1fr] border-r border-b bg-card">
        <div data-slot="product-card-image" className="aspect-[4/5] bg-muted" />
        <div className="flex min-w-0 flex-col gap-1.5 px-2.5 pt-2.5 pb-3">
          <p className="text-sm font-medium">
            <Placeholder chars={14} />
          </p>
          <p className="text-xs">
            <Placeholder chars={10} />
          </p>
          <div
            data-slot="product-card-foot"
            className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t pt-1.5"
          >
            <p className="figure text-sm leading-[18px]">
              <Placeholder chars={6} />
            </p>
            <span data-slot="stock-status" className={badgeVariants({ variant: "outline" })}>
              <Placeholder chars={7} />
            </span>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2 px-2.5 pb-3 lg:flex-row lg:flex-wrap">
        <span aria-hidden="true" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          <Placeholder chars={11} />
        </span>
        <span aria-hidden="true" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <Placeholder chars={6} />
        </span>
      </div>
    </div>
  );
}

export function WishlistView({
  wishlist,
  money,
  t,
  locale,
}: {
  wishlist: Wishlist | null;
  money: MoneyFormat | null;
  t: Translate;
  locale: string;
}) {
  if (wishlist && wishlist.items.length === 0) {
    return (
      <div
        data-slot="wishlist-empty"
        className="flex flex-col items-start gap-3 border bg-card px-6 py-8"
      >
        <MergeGuestWishlist />
        <HeartIcon className="size-6" />
        <h2 className="heading m-0 text-[20px] leading-7 wrap-label">
          {t("accountPages.wishlistEmptyTitle")}
        </h2>
        <p className="m-0 text-muted-foreground">{t("accountPages.wishlistEmptyBody")}</p>
      </div>
    );
  }
  return (
    <>
      {/* The cards' names are h3: without it they skip a level. */}
      <h2 className="sr-only">{t("listing.products")}</h2>
      <div
        data-slot="wishlist"
        aria-busy={wishlist ? undefined : true}
        className={`grid grid-cols-2 md:grid-cols-4 ${PRODUCT_CARDS}`}
      >
        {wishlist && money ? (
          <>
            <MergeGuestWishlist />
            {wishlist.items.map((item) => (
              <Item key={item.id} item={item} money={money} t={t} locale={locale} />
            ))}
          </>
        ) : (
          Array.from({ length: PLACEHOLDER_CARDS }, (_, index) => <ItemPlaceholder key={index} />)
        )}
      </div>
    </>
  );
}
