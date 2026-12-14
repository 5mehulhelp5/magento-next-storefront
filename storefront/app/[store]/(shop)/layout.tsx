import { unstable_rethrow } from "next/navigation";

import { CartProvider } from "@/components/cart/cart-provider";
import { ImageMorphProvider } from "@/components/listing/image-morph-context";
import { ShopFrame } from "@/components/shell/shop-frame";
import { loadCartSummary } from "@/lib/cart/action";
import { getNavigation } from "@/lib/catalog/server";
import type { CategoryLink } from "@/lib/catalog/types";
import { env } from "@/lib/config/env";
import type { StoreContext } from "@/lib/store/request";
import { storeChrome, storeFromRootParams } from "@/lib/store/root";

// The shop's chrome (spec 03, section 2). Nothing here reads the request, so every shop page can be
// fully static: the badge's cart summary is read by the browser once the page shows (D-112). The
// cart provider holds the cart's client state for the buy box, the drawer and the cart page
// (spec 05, section 4); prices show in the deployment's currency, the one sent to Magento as
// Content-Currency (D-045). The frame reads the menu for the header (and, in place, for the
// footer's category column, #571) and the global CMS slots. The morph provider carries the card-to-product image morph from the card's
// click to the product page's gallery (spec 07 section 8).
/** The menu's top categories for the empty cart's links; none when the menu cannot be read. */
async function topCategories(store: StoreContext): Promise<CategoryLink[]> {
  try {
    return (await getNavigation(store)).map(({ uid, name, path }) => ({ uid, name, path }));
  } catch (error) {
    unstable_rethrow(error);
    return [];
  }
}

export default async function ShopLayout({ children }: LayoutProps<"/[store]">) {
  const store = await storeFromRootParams();
  const chrome = await storeChrome(store);
  return (
    <CartProvider
      summary={loadCartSummary}
      money={{ locale: chrome.locale, currency: store.currency }}
      botCheck={env.botCheck}
      categories={topCategories(store)}
    >
      <ImageMorphProvider>
        <ShopFrame store={store} chrome={chrome}>
          {children}
        </ShopFrame>
      </ImageMorphProvider>
    </CartProvider>
  );
}
