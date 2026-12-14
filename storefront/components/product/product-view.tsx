import { CmsBody } from "@/components/cms/cms-body";
import { imageMorphName } from "@/components/listing/image-morph";
import { DeliveryNote } from "@/components/product/delivery-note";
import { ProductBreadcrumb } from "@/components/product/product-breadcrumb";
import { ProductGallery } from "@/components/product/product-gallery";
import { priceDisplay, ProductPrice } from "@/components/product/product-price";
import { ProductPriceView } from "@/components/product/product-price-view";
import { ProductPurchase } from "@/components/product/product-purchase";
import { ProductSelectionProvider } from "@/components/product/product-selection";
import { ProductRails, ProductRailsPlaceholder } from "@/components/product/product-rails";
import { BuyBoxView } from "@/components/product/buy-box-view";
import { ProductDetails, ProductDetailsView } from "@/components/product/spec-table";
import { WishlistProduct } from "@/components/wishlist/wishlist-product";
import { Hole } from "@/components/shell/hole";
import { BreadcrumbTrail } from "@/components/ui/breadcrumb";
import { Placeholder } from "@/components/ui/placeholder";
import type { Product } from "@/lib/catalog/types";
import { SanitizedHtml } from "@/lib/html/sanitized-html";
import { productBrand } from "@/lib/catalog/product";
import type { SlotNotice } from "@/lib/cms/slots";
import { blockSource } from "@/lib/cms/tree";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";

/**
 * The product page's content as the Product boards draw it (spec 03, sections 1 and 4): in two
 * columns from md, the gallery, and the buy column (the breadcrumb, the brand above the name, the
 * SKU, the guest price, the short description, the options, the buy box and the delivery note);
 * then the description beside the spec table, the product's content block (spec 04, section 2),
 * and the rails. All of it is in the static shell; the price, the spec table and the rails are
 * holes because each is its own Magento call, and the buy box's state is the stock hole, read at
 * request time. The selection provider spans the gallery and the buy column, which show a
 * configurable product's chosen variant; the wishlist's, the product its button keeps.
 */
export function ProductView({
  store,
  product,
  locale,
  deliveryNote,
}: {
  store: StoreContext;
  product: Product;
  locale: string;
  /** `readDeliveryNote`'s read, started with the product's. */
  deliveryNote: Promise<SlotNotice | null>;
}) {
  const t = translator(locale);
  const brand = productBrand(product.attributes);
  return (
    <>
      <article
        data-slot="product"
        data-uid={product.uid}
        data-sku={product.sku}
        data-type={product.type}
        className="flex flex-col gap-12"
      >
        <WishlistProduct sku={product.sku}>
          <ProductSelectionProvider options={product.options}>
            <div className="grid items-start gap-x-12 gap-y-6 md:grid-cols-2">
              <ProductGallery
                images={product.gallery}
                label={t("product.images")}
                name={product.name}
                morph={imageMorphName(product.urlKey)}
              />
              <section
                aria-label={t("product.buy")}
                data-slot="product-summary"
                className="flex min-w-0 flex-col gap-5"
              >
                <ProductBreadcrumb product={product} t={t} />
                <header className="flex flex-col gap-1.5">
                  {brand && (
                    <p
                      data-slot="product-brand"
                      className="text-[13px] leading-[18px] text-muted-foreground"
                    >
                      {brand}
                    </p>
                  )}
                  <h1 className="heading text-[32px] leading-[38px] wrap-anywhere md:text-[44px] md:leading-[48px]">
                    {product.name}
                  </h1>
                  <p className="text-xs text-muted-foreground">
                    {t("product.sku")} <span className="figure break-all">{product.sku}</span>
                  </p>
                </header>
                <Hole
                  fallback={
                    <ProductPriceView prices={null} t={t} display={priceDisplay(product.type)} />
                  }
                >
                  <ProductPrice store={store} sku={product.sku} type={product.type} />
                </Hole>
                <SanitizedHtml html={product.shortDescription} paragraph className="max-w-[60ch]" />
                <ProductPurchase store={store} product={product} locale={locale} t={t} />
                {/* An optional slot, with the product (#577): a failed read shows nothing. */}
                <DeliveryNote notice={deliveryNote} />
              </section>
            </div>
          </ProductSelectionProvider>
        </WishlistProduct>
        <div className="grid items-start gap-x-12 gap-y-6 md:grid-cols-2">
          {product.description.length > 0 && (
            <section data-slot="product-description" className="flex min-w-0 flex-col gap-3">
              <h2 className="heading text-[24px] leading-[30px]">{t("product.description")}</h2>
              <SanitizedHtml
                html={product.description}
                className="flex flex-col gap-3 [&_p]:max-w-[62ch] [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1 [&_ul]:pl-5"
              />
            </section>
          )}
          {product.attributes.length > 0 && (
            <Hole
              fallback={
                <ProductDetailsView rows={product.attributes.length} locale={locale} t={t} />
              }
            >
              <ProductDetails store={store} attributes={product.attributes} locale={locale} />
            </Hole>
          )}
        </div>
        {product.contentBlock?.content ? (
          <section
            data-slot="product-content-block"
            data-identifier={product.contentBlock.identifier}
            className="flex flex-col gap-8"
          >
            <CmsBody
              content={product.contentBlock.content}
              source={blockSource(product.contentBlock)}
              store={store}
              lead={false}
            />
          </section>
        ) : null}
      </article>
      <Hole fallback={<ProductRailsPlaceholder />}>
        <ProductRails store={store} sku={product.sku} />
      </Hole>
    </>
  );
}

/**
 * A product page never rendered, while the product is read (D-123): the gallery's image box, then
 * the buy column in its own order (the trail, the name, the SKU, the price, the short description
 * and the neutral buy box), names and figures as placeholders.
 */
export function ProductViewPlaceholder({ locale, t }: { locale: string; t: Translate }) {
  return (
    <article aria-busy="true" className="flex flex-col gap-12">
      <div className="grid items-start gap-x-12 gap-y-6 md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="relative block aspect-[4/5] bg-muted" />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <BreadcrumbTrail
            label={t("product.breadcrumb")}
            home={t("header.home")}
            crumbs={[]}
            current={<Placeholder chars={16} />}
          />
          <header className="flex flex-col gap-1.5">
            <div className="heading text-[32px] leading-[38px] md:text-[44px] md:leading-[48px]">
              <Placeholder chars={14} />
            </div>
            <p className="text-xs text-muted-foreground">
              {t("product.sku")}{" "}
              <span className="figure">
                <Placeholder chars={8} />
              </span>
            </p>
          </header>
          <ProductPriceView prices={null} t={t} />
          <p className="max-w-[60ch]">
            <Placeholder chars={36} lines={2} />
          </p>
          <div className="max-w-[440px]">
            <BuyBoxView stock={null} locale={locale} t={t} />
          </div>
        </div>
      </div>
    </article>
  );
}
