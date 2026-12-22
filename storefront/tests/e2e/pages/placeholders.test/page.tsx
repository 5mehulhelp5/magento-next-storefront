import { Suspense } from "react";
import type { ReactNode } from "react";

import { NewsletterSwitch } from "@/components/account/account-actions";
import { AddressForm } from "@/components/account/address-form";
import { AddressFormPlaceholder } from "@/components/account/address-edit";
import { AddressesView } from "@/components/account/addresses-view";
import { DownloadsView } from "@/components/account/downloads-view";
import {
  GuestCancellation,
  GuestCancellationFallback,
} from "@/components/account/guest-cancellation";
import { GuestOrderLookup } from "@/components/account/guest-order-lookup";
import { OrderView } from "@/components/account/order-view";
import { OrdersView } from "@/components/account/orders-view";
import { OverviewView } from "@/components/account/overview-view";
import { ProfileView } from "@/components/account/profile-view";
import { CartLineItem, CartLinePlaceholder } from "@/components/cart/cart-line";
import { ConfirmationView } from "@/components/checkout/confirmation-view";
import { FOOTER_CATEGORY_PLACEHOLDERS, FooterCategoryList } from "@/components/footer/footer";
import { CartBadge } from "@/components/header/cart-link";
import { MegaMenu } from "@/components/header/mega-menu";
import { MENU_PLACEHOLDERS } from "@/components/header/menu-placeholders";
import { MobileNav } from "@/components/header/mobile-nav";
import { ListingTotal, ListingTotalPlaceholder } from "@/components/listing/listing-total";
import { ProductGridView } from "@/components/listing/product-grid";
import { BuyBoxView } from "@/components/product/buy-box-view";
import { OptionPicker, OptionPickerView } from "@/components/product/option-picker";
import { PricedCustomOptions, PricedOptions } from "@/components/product/priced-options";
import { GalleryView } from "@/components/product/product-gallery";
import { priceDisplay, ProductPrice } from "@/components/product/product-price";
import { ProductPriceView } from "@/components/product/product-price-view";
import { CustomOptionsProvider } from "@/components/product/custom-options-context";
import { CustomOptionsForm } from "@/components/product/custom-options-form";
import { cartProduct, initialChoice } from "@/components/product/product-purchase";
import { ProductSelectionProvider } from "@/components/product/product-selection";
import { ChoiceStockBox, VariantStockBox } from "@/components/product/product-stock";
import { PurchaseBuyBox } from "@/components/product/purchase-buy-box";
import { PurchaseChoiceProvider } from "@/components/product/purchase-choice";
import { PurchaseOptionsForm } from "@/components/product/purchase-options-form";
import { ProductDetails, ProductDetailsView } from "@/components/product/spec-table";
import { VariantBuyBox } from "@/components/product/variant-buy-box";
import { BrowseCategories } from "@/components/search/search-results";
import { WishlistView } from "@/components/wishlist/wishlist-view";
import { TOP_CATEGORY_PLACEHOLDERS, TopCategoryLinks } from "@/components/shell/not-found-view";
import { LoadingRegion } from "@/components/ui/loading-region";
import { Placeholder } from "@/components/ui/placeholder";
import type { ViewLine } from "@/lib/cart/browser";
import { NO_CHOICE } from "@/lib/cart/types";
import type { AccountAddress, OrderDetail, OrderSummary } from "@/lib/customer/types";
import type { PurchasedDownload } from "@/lib/downloads/types";
import { getNavigation, getProduct } from "@/lib/catalog/server";
import type { ProductTile } from "@/lib/catalog/types";
import type { OrderConfirmation } from "@/lib/order/types";
import type { Wishlist } from "@/lib/wishlist/types";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";
import { getStoreConfig } from "@/lib/store/server";

// The pair page of the loading check (spec 11 section 5.3.1, D-113): each view drawn with its data
// and, below it in a container of the same width, without it (the fallback its hole shows).
// `tests/e2e/placeholders.spec.ts` compares the two sides' boxes. A pair names the hole fallbacks it
// stands for (`fallbacks`), which the spec checks against every `Hole` and `Suspense` in the app,
// and the slots whose box is the placeholder's own (`loose`: a leaf whose text is unknown, inside a
// line that is checked through its parent's box). Views that read Magento are drawn from the
// fixture origin's recordings of the e2e products (D-057), the rest from data written here.

const NONE: readonly string[] = [];

function Pair({
  name,
  fallbacks = NONE,
  loose = NONE,
  content,
  placeholder,
}: {
  name: string;
  fallbacks?: readonly string[];
  loose?: readonly string[];
  content: ReactNode;
  placeholder: ReactNode;
}) {
  return (
    <section
      data-pair={name}
      data-fallbacks={fallbacks.join(" ")}
      data-loose={loose.join(" ")}
      className="flex flex-col gap-4 border-t pt-4"
    >
      <h2 className="text-xs text-muted-foreground">{name}</h2>
      <div data-side="content">{content}</div>
      <div data-side="placeholder">{placeholder}</div>
    </section>
  );
}

const IN_STOCK = { inStock: true, onlyLeft: null };
const LOW_STOCK = { inStock: true, onlyLeft: 3 };
const SOLD_OUT = { inStock: false, onlyLeft: null };
const STOCK_LOOSE = ["stock-status"];
const SOLD_OUT_LOOSE = [
  "stock-status",
  "add-to-cart",
  "quantity-stepper",
  "quantity-value",
  "wishlist-button",
];

const ACCOUNT_ADDRESSES: readonly AccountAddress[] = [
  {
    id: 1,
    uid: "MQ==",
    firstName: "Ada",
    lastName: "Lovelace",
    company: null,
    street: ["12 St James's Square"],
    city: "London",
    region: null,
    postcode: "SW1Y 4JH",
    countryCode: "GB",
    telephone: "020 7946 0000",
    defaultShipping: true,
    defaultBilling: false,
    vatId: null,
  },
  {
    id: 2,
    uid: "Mg==",
    firstName: "Ada",
    lastName: "Lovelace",
    company: null,
    street: ["24 Harbour Street"],
    city: "Portland",
    region: { code: "OR", name: "Oregon", id: 49 },
    postcode: "97204",
    countryCode: "US",
    telephone: "503 555 0100",
    defaultShipping: false,
    defaultBilling: true,
    vatId: null,
  },
  {
    id: 3,
    uid: "Mw==",
    firstName: "Ada",
    lastName: "Lovelace",
    company: null,
    street: ["Lindenstraße 12"],
    city: "Berlin",
    region: null,
    postcode: "10969",
    countryCode: "DE",
    telephone: "030 123 456",
    defaultShipping: false,
    defaultBilling: false,
    vatId: null,
  },
];

const ACCOUNT_ORDER: OrderDetail = {
  number: "000000031",
  date: "2026-11-12",
  status: "Complete",
  tone: "shipped",
  total: { value: 198, currency: "USD" },
  shipTo: "Ada Lovelace",
  images: [{ url: "http://api.shop.test:8180/media/catalog/product/e2e.jpg", label: "" }],
  tracking: { title: "E2E Carrier", number: "1Z999AA10123456784" },
  canReorder: true,
  canCancel: false,
  cancellationReasons: [],
  lines: [
    {
      id: "1",
      name: "Fisherman Jumper",
      sku: "W-KNT-05-IVORY-M",
      urlKey: null,
      options: [{ label: "Size", value: "M" }],
      quantity: 1,
      unitPrice: { value: 149, currency: "USD" },
      rowTotal: { value: 149, currency: "USD" },
      image: null,
    },
    {
      id: "2",
      name: "Woven Belt",
      sku: "ACC-BLT-02-M",
      urlKey: null,
      options: [],
      quantity: 1,
      unitPrice: { value: 39, currency: "USD" },
      rowTotal: { value: 39, currency: "USD" },
      image: null,
    },
  ],
  shipments: [{ number: "1", tracking: [{ title: "E2E Carrier", number: "1Z999AA10123456784" }] }],
  shippingAddress: {
    firstName: "Ada",
    lastName: "Lovelace",
    company: null,
    street: ["24 Harbour Street"],
    city: "Portland",
    region: "Oregon",
    postcode: "97204",
    countryCode: "US",
  },
  shippingMethod: "Flat Rate - Fixed",
  paymentMethods: ["Check / Money order"],
  totals: {
    subtotal: { value: 188, currency: "USD" },
    shipping: { value: 10, currency: "USD" },
    tax: { value: 0, currency: "USD" },
    discounts: [],
    grandTotal: { value: 198, currency: "USD" },
  },
};

/** The confirmation's order: three lines, as its placeholder draws, and the board's address. */
const CONFIRMATION_ORDER: OrderConfirmation = {
  ...ACCOUNT_ORDER,
  number: "000000042",
  lines: [0, 1, 2].map((index) => ({
    ...ACCOUNT_ORDER.lines[0]!,
    id: String(index + 1),
    options: [{ label: "Colour", value: "Olive" }],
  })),
  shippingMethod: "Free Shipping",
  paymentMethods: ["Bank transfer"],
  firstName: "Ada",
  email: "ada.lovelace@example.com",
  isVirtual: false,
  billingAddress: ACCOUNT_ORDER.shippingAddress,
  paymentCode: "banktransfer",
  paymentInstructions: null,
};

/** As the placeholder draws an order: one line, and no shipment yet. */
const UNSENT_ORDER: OrderDetail = {
  ...ACCOUNT_ORDER,
  shipments: [],
  lines: ACCOUNT_ORDER.lines.slice(0, 1),
};

const ACCOUNT_ORDERS: readonly OrderSummary[] = [
  ACCOUNT_ORDER,
  { ...ACCOUNT_ORDER, number: "000000027", tone: "refunded", status: "Closed", canReorder: false },
  { ...ACCOUNT_ORDER, number: "000000019", tone: "canceled", status: "Canceled", tracking: null },
  { ...ACCOUNT_ORDER, number: "000000012", tone: "open", status: "Processing", tracking: null },
];

const ACCOUNT_DOWNLOADS: readonly PurchasedDownload[] = [
  {
    order: "000000031",
    date: "2026-11-12",
    title: "Linen shirt pattern",
    linkTitle: "Sizes 34-40",
    status: "available",
    remaining: 3,
    key: "c2h1Ym8tYQ,,",
  },
  {
    order: "000000027",
    date: "2026-11-02",
    title: "Wool coat pattern",
    linkTitle: "Instructions",
    status: "pending",
    remaining: null,
    key: "c2h1Ym8tYg,,",
  },
  {
    order: "000000019",
    date: "2026-10-21",
    title: "Silk scarf pattern",
    linkTitle: "Print file",
    status: "expired",
    remaining: 0,
    key: "c2h1Ym8tYw,,",
  },
];

export default async function PlaceholdersFixture() {
  const store = await storeFromRootParams();
  const locale = await storeLocale(store);
  const t = translator(locale);
  return (
    <main
      data-template="placeholders"
      className="mx-auto flex w-full max-w-360 flex-col gap-8 px-4 pt-8 pb-16 md:px-8"
    >
      <h1 className="text-sm font-semibold">Placeholders</h1>
      {/* The primitive itself: one line of each type is that type's line, n lines are n lines. */}
      <Pair
        name="placeholder-heading"
        content={
          <h2 className="heading text-[32px] leading-[38px] md:text-[44px] md:leading-[48px]">
            Linen
          </h2>
        }
        placeholder={
          <h2 className="heading text-[32px] leading-[38px] md:text-[44px] md:leading-[48px]">
            <Placeholder chars={12} />
          </h2>
        }
      />
      <Pair
        name="placeholder-lines"
        content={
          <p className="text-sm text-muted-foreground">
            Washed linen,
            <br />
            cut loose,
            <br />
            made to last.
          </p>
        }
        placeholder={
          <p className="text-sm text-muted-foreground">
            <Placeholder chars={14} lines={3} />
          </p>
        }
      />
      <Pair
        name="placeholder-figure"
        content={<p className="figure-sm">1,240</p>}
        placeholder={
          <p className="figure-sm">
            <Placeholder chars={5} />
          </p>
        }
      />
      {/* Today's exact fallbacks (D-113: unchanged). */}
      <Pair
        name="listing-count"
        fallbacks={["ListingTotalPlaceholder"]}
        // The count and its placeholder are different elements; the row's box is the root's.
        loose={["listing-count", "listing-count-placeholder"]}
        // In the toolbar's flex row, as both are drawn there.
        content={
          <div className="flex items-center">
            <ListingTotal count={46} locale={locale} t={t} />
          </div>
        }
        placeholder={
          <div className="flex items-center">
            <ListingTotalPlaceholder />
          </div>
        }
      />
      <Pair
        name="cart-badge"
        fallbacks={["CartBadge"]}
        content={
          <span className="inline-flex items-center gap-1.5">
            <CartBadge count={3} />
          </span>
        }
        placeholder={
          <span className="inline-flex items-center gap-1.5">
            <CartBadge count={null} />
          </span>
        }
      />
      {[
        ["buy-box-in-stock", IN_STOCK],
        ["buy-box-low", LOW_STOCK],
        ["buy-box-sold-out", SOLD_OUT],
      ].map(([name, stock]) => (
        <Pair
          key={String(name)}
          name={String(name)}
          fallbacks={["BuyBoxView"]}
          // The stock badge's place is the row's (`min-h-5`). A sold-out product's one full-width
          // button takes the place of the stepper, Add to cart and the wishlist button in the same row
          // (the sold-out board).
          loose={name === "buy-box-sold-out" ? SOLD_OUT_LOOSE : STOCK_LOOSE}
          content={
            <div className="max-w-[440px]">
              <BuyBoxView stock={stock as typeof IN_STOCK} locale={locale} t={t} />
            </div>
          }
          placeholder={
            <div className="max-w-[440px]">
              <BuyBoxView stock={null} locale={locale} t={t} />
            </div>
          }
        />
      ))}
      <Suspense>
        <RecordedPairs store={store} locale={locale} t={t} />
      </Suspense>
      {/* The general loader has no content to pair with; it is here for its motion. */}
      <section data-loader className="border-t pt-4">
        <LoadingRegion label={t("search.loading")} className="min-h-40" />
      </section>
    </main>
  );
}

// The cards link to recorded e2e products: their first row prefetches in full, and the fixture
// origin answers only what it has recorded.
const TILE_URL_KEYS = ["e2e-simple", "e2e-config", "e2e-bundle", "e2e-simple"];

const TILES: readonly ProductTile[] = [
  ["Linen wrap dress", { minimum: 129, maximum: 129, regular: 129 }],
  ["Washed linen shirt with a long name that wraps", { minimum: 59, maximum: 59, regular: 79 }],
  ["Relaxed trousers", { minimum: 89, maximum: 119, regular: 89 }],
  ["Cotton tee", { minimum: 29, maximum: 29, regular: 29 }],
].map(([name, price], index) => ({
  uid: `tile-${index}`,
  sku: `TILE-${index}`,
  name: String(name),
  urlKey: TILE_URL_KEYS[index]!,
  image: null,
  price: price as ProductTile["price"],
  attributes: [{ code: "material", label: "Material", value: "Linen" }],
  swatches: null,
}));

// One kept product whose name, attributes, price and stock each take one line, as the placeholder's
// one card draws it (D-209).
const WISHLIST: Wishlist = {
  items: ["Linen dress"].map((name, index) => ({
    id: String(index + 1),
    product: {
      uid: `wish-${index}`,
      sku: `WISH-${index}`,
      name,
      urlKey: TILE_URL_KEYS[index]!,
      image: null,
      price: { minimum: 29, maximum: 29, regular: 29 },
      attributes: [{ code: "material", label: "Material", value: "Linen" }],
      swatches: null,
    },
    stock: IN_STOCK,
    action: "add" as const,
    customOptions: false,
  })),
};

const LINES: readonly ViewLine[] = ["Linen wrap dress", "Washed linen shirt"].map(
  (name, index) => ({
    uid: `line-${index}`,
    sku: `LINE-${index}`,
    variantSku: null,
    name,
    urlKey: null,
    image: null,
    options: [{ label: "Size", value: "M" }],
    kind: "simple" as const,
    choice: NO_CHOICE,
    quantity: 1,
    unitPrice: 129,
    rowTotal: 129,
    errors: [],
    pending: false,
    optimistic: false,
    locked: false,
    failure: null,
    added: false,
  }),
);

// The navigation's entries in a placeholder's count: the count is unknown (each placeholder
// declares how many it draws), so the pair compares lines of one count.
const MENU_LOOSE = [
  "navigation-menu",
  "navigation-menu-list",
  "navigation-menu-item",
  "navigation-menu-trigger",
  "navigation-menu-link",
];
const PRICE_LOOSE = ["product-price"];

/** The pairs of views that read Magento, from the fixture origin's e2e products. */
async function RecordedPairs({
  store,
  locale,
  t,
}: {
  store: StoreContext;
  locale: string;
  t: Translate;
}) {
  const [simple, configurable, bundle, custom, navigation, money] = await Promise.all([
    getProduct(store, "e2e-simple"),
    getProduct(store, "e2e-config"),
    getProduct(store, "e2e-bundle"),
    getProduct(store, "e2e-custom"),
    getNavigation(store),
    getStoreConfig(store),
  ]);
  const choices = bundle.options?.kind === "bundle" ? bundle.options : null;
  return (
    <>
      {[simple, bundle].map((product) => (
        <Pair
          key={product.sku}
          name={`product-price-${product.type}`}
          fallbacks={["ProductPriceView"]}
          // The figure is the price's line, checked through the root.
          loose={PRICE_LOOSE}
          content={<ProductPrice store={store} sku={product.sku} type={product.type} />}
          placeholder={
            <ProductPriceView prices={null} t={t} display={priceDisplay(product.type)} />
          }
        />
      ))}
      <Pair
        name="product-details"
        fallbacks={["ProductDetailsView"]}
        content={<ProductDetails store={store} attributes={simple.attributes} locale={locale} />}
        placeholder={<ProductDetailsView rows={simple.attributes.length} locale={locale} t={t} />}
      />
      <Pair
        name="product-gallery"
        fallbacks={["GalleryView"]}
        content={
          <div className="max-w-[640px]">
            <GalleryView
              images={configurable.gallery}
              label={t("product.images")}
              name={configurable.name}
              preloadFirst={false}
            />
          </div>
        }
        placeholder={
          <div className="max-w-[640px]">
            <GalleryView
              images={configurable.gallery}
              label={t("product.images")}
              name={configurable.name}
              preloadFirst={false}
              pending
            />
          </div>
        }
      />
      {configurable.options?.kind === "configurable" && (
        <Pair
          name="configurable-purchase"
          fallbacks={["OptionPickerView", "VariantBuyBox"]}
          loose={STOCK_LOOSE}
          content={
            <div className="flex max-w-[440px] flex-col gap-5">
              <ProductSelectionProvider options={configurable.options}>
                <OptionPicker />
                <Suspense>
                  <VariantStockBox
                    store={store}
                    sku={configurable.sku}
                    reserveNote={false}
                    product={cartProduct(configurable)}
                  />
                </Suspense>
              </ProductSelectionProvider>
            </div>
          }
          placeholder={
            <div className="flex max-w-[440px] flex-col gap-5">
              <ProductSelectionProvider options={configurable.options}>
                <OptionPickerView
                  options={configurable.options}
                  selection={{}}
                  soldOut={null}
                  stock={null}
                />
                <VariantBuyBox variants={null} reserveNote={false} />
              </ProductSelectionProvider>
            </div>
          }
        />
      )}
      {choices && (
        <Pair
          name="bundle-purchase"
          fallbacks={["PurchaseOptionsForm", "PurchaseBuyBox"]}
          loose={STOCK_LOOSE}
          content={
            <div className="flex max-w-[440px] flex-col gap-5">
              <ProductSelectionProvider options={bundle.options}>
                <PurchaseChoiceProvider initial={initialChoice(choices)}>
                  <Suspense>
                    <PricedOptions store={store} sku={bundle.sku} options={choices} />
                  </Suspense>
                  <Suspense>
                    <ChoiceStockBox
                      store={store}
                      sku={bundle.sku}
                      options={choices}
                      product={cartProduct(bundle)}
                    />
                  </Suspense>
                </PurchaseChoiceProvider>
              </ProductSelectionProvider>
            </div>
          }
          placeholder={
            <div className="flex max-w-[440px] flex-col gap-5">
              <ProductSelectionProvider options={bundle.options}>
                <PurchaseChoiceProvider initial={initialChoice(choices)}>
                  <PurchaseOptionsForm options={choices} prices={null} money={null} />
                  <PurchaseBuyBox options={choices} stock={null} product={cartProduct(bundle)} />
                </PurchaseChoiceProvider>
              </ProductSelectionProvider>
            </div>
          }
        />
      )}
      {custom.customOptions.length > 0 && (
        <Pair
          name="custom-options"
          fallbacks={["CustomOptionsForm"]}
          // The listed prices are leaves beside a label or a value, on the same line, unknown until
          // the price entry is read.
          loose={["option-price", "field-label", "option-value"]}
          content={
            <div className="flex max-w-[440px] flex-col gap-5">
              <CustomOptionsProvider options={custom.customOptions}>
                <Suspense>
                  <PricedCustomOptions store={store} sku={custom.sku} />
                </Suspense>
              </CustomOptionsProvider>
            </div>
          }
          placeholder={
            <div className="flex max-w-[440px] flex-col gap-5">
              <CustomOptionsProvider options={custom.customOptions}>
                <CustomOptionsForm prices={null} money={null} />
              </CustomOptionsProvider>
            </div>
          }
        />
      )}
      <Pair
        name="product-grid"
        fallbacks={["ProductGridView"]}
        // The price's figures are leaves in the card's foot, which is checked.
        // The card's own slot differs while it waits (`product-card-placeholder`, so the page's
        // card counts never count both); the price's figures are leaves in the card's foot.
        loose={["tile-price", "product-card", "product-card-placeholder"]}
        content={<ProductGridView products={TILES} money={money} t={t} preload={false} />}
        placeholder={<ProductGridView products={TILES} money={null} t={t} preload={false} />}
      />
      <Pair
        name="cart-lines"
        fallbacks={["CartPageFallback"]}
        // A line's name, details, total and stepper are leaves in its column; the line's box,
        // which its image sets, is checked.
        loose={[
          "cart-line-name",
          "cart-line-details",
          "cart-line-total",
          "quantity-stepper",
          "quantity-value",
        ]}
        content={
          <ul className="m-0 max-w-[640px] list-none border-t p-0">
            {LINES.map((line) => (
              <CartLineItem key={line.uid} line={line} compact={false} />
            ))}
          </ul>
        }
        placeholder={
          <ul className="m-0 max-w-[640px] list-none border-t p-0">
            {LINES.map((line) => (
              <CartLinePlaceholder key={line.uid} />
            ))}
          </ul>
        }
      />
      <Pair
        name="account-overview"
        fallbacks={["OverviewView"]}
        // Sign out, the order rows' leaves and the cards' text are leaves of their rows and cards.
        loose={["sign-out", "order-status", "reorder", "order-image", "switch-thumb"]}
        content={
          <OverviewView
            data={{
              customer: {
                firstName: "Ada",
                lastName: "Lovelace",
                email: "ada@example.com",
                subscribed: true,
                addresses: ACCOUNT_ADDRESSES,
              },
              orders: ACCOUNT_ORDERS.slice(0, 1),
            }}
            t={t}
            locale={locale}
          />
        }
        placeholder={<OverviewView data={null} t={t} locale={locale} />}
      />
      <Pair
        name="account-orders"
        fallbacks={["OrdersView"]}
        loose={["order-status", "reorder"]}
        content={
          <OrdersView
            page={{ orders: ACCOUNT_ORDERS.slice(0, 1), currentPage: 1, totalPages: 1 }}
            t={t}
            locale={locale}
          />
        }
        placeholder={<OrdersView page={null} t={t} locale={locale} />}
      />
      <Pair
        name="account-downloads"
        fallbacks={["DownloadsView"]}
        loose={["download-status", "download-form", "download-link"]}
        content={<DownloadsView downloads={ACCOUNT_DOWNLOADS.slice(0, 1)} t={t} locale={locale} />}
        placeholder={<DownloadsView downloads={null} t={t} locale={locale} />}
      />
      <Pair
        name="account-order"
        fallbacks={["OrderView"]}
        loose={["order-status", "order-image", "reorder", "order-actions"]}
        content={<OrderView order={UNSENT_ORDER} t={t} locale={locale} />}
        placeholder={<OrderView order={null} t={t} locale={locale} />}
      />
      <Pair
        name="order-confirmation"
        fallbacks={["ConfirmationView"]}
        loose={["order-image"]}
        content={<ConfirmationView order={CONFIRMATION_ORDER} t={t} locale={locale} />}
        placeholder={<ConfirmationView order={null} t={t} locale={locale} />}
      />
      <Pair
        name="guest-order-lookup"
        fallbacks={["GuestOrderLookup"]}
        content={<GuestOrderLookup />}
        placeholder={<GuestOrderLookup />}
      />
      <Pair
        name="guest-cancellation"
        fallbacks={["GuestCancellationFallback"]}
        content={
          <GuestCancellation
            read={{
              kind: "open",
              number: "000000042",
              link: { order_id: "NDI=", confirmation_key: "k", orderRef: "r" },
            }}
          />
        }
        placeholder={<GuestCancellationFallback />}
      />
      <Pair
        name="account-addresses"
        fallbacks={["AddressesView"]}
        loose={["delete-address"]}
        content={<AddressesView addresses={ACCOUNT_ADDRESSES.slice(0, 1)} t={t} locale={locale} />}
        placeholder={<AddressesView addresses={null} t={t} locale={locale} />}
      />
      <Pair
        name="account-wishlist"
        fallbacks={["WishlistView"]}
        // The card's own slots, its price's figures and its buttons' labels are leaves of the
        // item, its card's image box and foot, which are checked.
        loose={[
          "product-card",
          "product-card-details",
          "tile-price",
          "stock-status",
          "wishlist-add-to-cart",
          "wishlist-remove",
        ]}
        content={<WishlistView wishlist={WISHLIST} money={money} t={t} locale={locale} />}
        placeholder={<WishlistView wishlist={null} money={null} t={t} locale={locale} />}
      />
      <Pair
        name="account-address-form"
        fallbacks={["AddressFormPlaceholder"]}
        content={
          <AddressForm
            address={ACCOUNT_ADDRESSES[0]!}
            config={{
              countries: [
                {
                  code: "GB",
                  name: "United Kingdom",
                  regionRequired: false,
                  postcodeRequired: true,
                  regions: [],
                },
                // A second one: a store that allows one country shows no country field.
                {
                  code: "IE",
                  name: "Ireland",
                  regionRequired: false,
                  postcodeRequired: false,
                  regions: [],
                },
              ],
              defaultCountry: "GB",
              streetLines: 2,
              telephoneRequired: true,
              company: "optional",
              vatId: "hidden",
            }}
            country="GB"
          />
        }
        placeholder={<AddressFormPlaceholder config={null} />}
      />
      <Pair
        name="account-profile"
        fallbacks={["ProfileView"]}
        content={
          <ProfileView
            customer={{ firstName: "Ada", lastName: "Lovelace", email: "ada@example.com" }}
          />
        }
        placeholder={<ProfileView customer={null} />}
      />
      <Pair
        name="account-newsletter"
        fallbacks={["NewsletterSwitch"]}
        // Whether the customer is subscribed is not known: its placeholder is a pill in
        // the switch's box, with no thumb.
        loose={["switch-thumb"]}
        content={<NewsletterSwitch subscribed />}
        placeholder={<NewsletterSwitch subscribed={false} waiting />}
      />
      <Pair
        name="order-crumb"
        fallbacks={["Placeholder"]}
        content={<p className="text-sm">Order 000000031</p>}
        placeholder={
          <p className="text-sm">
            <Placeholder chars={15} />
          </p>
        }
      />
      <Pair
        name="top-categories"
        fallbacks={["TopCategoryLinks"]}
        content={
          <TopCategoryLinks
            categories={navigation.slice(0, TOP_CATEGORY_PLACEHOLDERS)}
            label={t("notFound.categories")}
          />
        }
        placeholder={<TopCategoryLinks categories={null} label={t("notFound.categories")} />}
      />
      <Pair
        name="browse-categories"
        fallbacks={["BrowseCategories"]}
        content={
          <BrowseCategories categories={navigation.slice(0, TOP_CATEGORY_PLACEHOLDERS)} t={t} />
        }
        placeholder={<BrowseCategories categories={null} t={t} />}
      />
      <Pair
        name="footer-categories"
        fallbacks={["FooterCategoryList"]}
        content={
          <FooterCategoryList categories={navigation.slice(0, FOOTER_CATEGORY_PLACEHOLDERS)} />
        }
        placeholder={<FooterCategoryList categories={null} />}
      />
      <Pair
        name="mobile-nav"
        fallbacks={["MobileNav"]}
        loose={["mobile-nav-trigger", "mobile-nav-trigger-placeholder"]}
        content={<MobileNav categories={navigation} extraLinks={{}} shopName={null} />}
        placeholder={<MobileNav categories={null} extraLinks={{}} shopName={null} />}
      />
      <Pair
        name="mega-menu"
        fallbacks={["MegaMenu"]}
        loose={MENU_LOOSE}
        // In a header, as the shell draws it: the menu's panels open under the header.
        content={
          <header>
            <MegaMenu
              categories={navigation.slice(0, MENU_PLACEHOLDERS)}
              extraLinks={{}}
              promos={{}}
              className="block"
            />
          </header>
        }
        placeholder={
          <header>
            <MegaMenu categories={null} extraLinks={{}} promos={{}} className="block" />
          </header>
        }
      />
    </>
  );
}
