import { InfoIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";

import { BuyBoxView } from "@/components/product/buy-box-view";
import { CustomOptionsProvider } from "@/components/product/custom-options-context";
import { CustomOptionsForm } from "@/components/product/custom-options-form";
import { OptionPicker } from "@/components/product/option-picker";
import { PricedCustomOptions, PricedOptions } from "@/components/product/priced-options";
import {
  ChoiceStockBox,
  ProductStockBox,
  VariantStockBox,
} from "@/components/product/product-stock";
import { PurchaseBuyBox } from "@/components/product/purchase-buy-box";
import { PurchaseChoiceProvider } from "@/components/product/purchase-choice";
import { PurchaseOptionsForm } from "@/components/product/purchase-options-form";
import { VariantBuyBox } from "@/components/product/variant-buy-box";
import { Hole } from "@/components/shell/hole";
import {
  hasChoices,
  initialBundleChoice,
  initialDownloadableChoice,
  initialGroupedChoice,
  sellsOnline,
} from "@/lib/catalog/product-choice";
import type {
  BundleOptions,
  DownloadableOptions,
  GroupedOptions,
  Product,
} from "@/lib/catalog/types";
import type { AddedProduct, BuyItem } from "@/lib/cart/types";
import type { Translate } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";

type ChoiceOptions = BundleOptions | GroupedOptions | DownloadableOptions;

/**
 * The buy box below the price, by type (spec 03, sections 4 and 4.1): a simple or virtual
 * product's buy box; a configurable product's option picker above its buy box; a bundle, grouped
 * or downloadable product's option form above its buy box; otherwise the "not available online"
 * state instead of a form that could not work. A product's custom options (D-150) go right above
 * the buy box, whatever its type. The buy box's state comes from the stock hole;
 * until it resolves, the shell shows the neutral, disabled buy box.
 */
export function ProductPurchase({
  store,
  product,
  locale,
  t,
}: {
  store: StoreContext;
  product: Product;
  locale: string;
  t: Translate;
}) {
  // A type the storefront does not sell, nothing to choose, or a required custom option of a type
  // the storefront does not take (D-150). The structured data reads the same test (#563).
  if (!sellsOnline(product)) return <NotAvailableOnline t={t} />;
  if (product.customOptions.length === 0) {
    return <TypePurchase store={store} product={product} locale={locale} t={t} custom={null} />;
  }
  // The custom options' state spans their form and the buy box: Add to cart reads it (D-150).
  const custom = (
    <Hole fallback={<CustomOptionsForm prices={null} money={null} />}>
      <PricedCustomOptions store={store} sku={product.sku} />
    </Hole>
  );
  return (
    <CustomOptionsProvider options={product.customOptions}>
      <TypePurchase store={store} product={product} locale={locale} t={t} custom={custom} />
    </CustomOptionsProvider>
  );
}

/** The purchase by type, with the custom options' form (`custom`) right above the buy box. */
function TypePurchase({
  store,
  product,
  locale,
  t,
  custom,
}: {
  store: StoreContext;
  product: Product;
  locale: string;
  t: Translate;
  custom: ReactNode;
}) {
  if (product.type === "simple" || product.type === "virtual") {
    return (
      <>
        {/* A service is never delivered: its cart skips the checkout's delivery step (spec 06 §2). */}
        {product.type === "virtual" && (
          <p data-slot="product-no-delivery" className="m-0 text-muted-foreground">
            {t("product.noDelivery")}
          </p>
        )}
        {custom}
        <Hole fallback={<BuyBoxView stock={null} locale={locale} t={t} />}>
          <ProductStockBox
            store={store}
            sku={product.sku}
            locale={locale}
            item={simpleItem(product)}
          />
        </Hole>
      </>
    );
  }
  const options = product.options;
  // The catalogue's last word on stock, only to keep a line for the sold-out note (spec 03, 4).
  const reserveNote = product.stockStatus === "out-of-stock";
  if (product.type === "configurable" && options?.kind === "configurable") {
    // Without an option the shopper could choose, no variant can be named.
    if (options.options.length === 0) return <NotAvailableOnline t={t} />;
    return (
      <>
        <OptionPicker />
        {custom}
        <Hole fallback={<VariantBuyBox variants={null} reserveNote={reserveNote} />}>
          <VariantStockBox
            store={store}
            sku={product.sku}
            reserveNote={reserveNote}
            product={cartProduct(product)}
          />
        </Hole>
      </>
    );
  }
  if (
    options &&
    options.kind !== "configurable" &&
    options.kind === product.type &&
    hasChoices(options)
  ) {
    return (
      <PurchaseChoiceProvider initial={initialChoice(options)}>
        <Hole fallback={<PurchaseOptionsForm options={options} prices={null} money={null} />}>
          <PricedOptions store={store} sku={product.sku} options={options} />
        </Hole>
        {custom}
        <Hole
          fallback={
            <PurchaseBuyBox options={options} stock={null} product={cartProduct(product)} />
          }
        >
          <ChoiceStockBox
            store={store}
            sku={product.sku}
            options={options}
            product={cartProduct(product)}
          />
        </Hole>
      </PurchaseChoiceProvider>
    );
  }
  return <NotAvailableOnline t={t} />;
}

/** What a cart line shows of the product before Magento answers (D-087). */
export function cartProduct(product: Product): AddedProduct {
  return {
    sku: product.sku,
    variantSku: null,
    name: product.name,
    urlKey: product.urlKey,
    image: product.image,
    options: [],
  };
}

function simpleItem(product: Product): BuyItem {
  return { input: { kind: "simple", sku: product.sku }, product: cartProduct(product) };
}

export function initialChoice(options: ChoiceOptions): unknown {
  switch (options.kind) {
    case "bundle":
      return initialBundleChoice(options);
    case "grouped":
      return initialGroupedChoice(options);
    case "downloadable":
      return initialDownloadableChoice();
  }
}

function NotAvailableOnline({ t }: { t: Translate }) {
  return (
    <div
      data-slot="not-available-online"
      role="status"
      className="flex items-start gap-2.5 border bg-card p-3.5 text-sm text-card-foreground"
    >
      <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="flex flex-col gap-1">
        <p className="font-semibold">{t("product.notAvailable")}</p>
        <p className="text-muted-foreground">{t("product.notAvailableBody")}</p>
        <Link href="/contact" className={textLinkVariants({ className: "w-fit text-foreground" })}>
          {t("product.contactUs")}
        </Link>
      </div>
    </div>
  );
}
