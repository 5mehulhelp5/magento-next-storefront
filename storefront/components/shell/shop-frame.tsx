import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";

import { Footer } from "@/components/footer/footer";
import { AnnouncementBar } from "@/components/header/announcement-bar";
import { Header } from "@/components/header/header";
import { getInlineNavigation, getNavigation } from "@/lib/catalog/server";
import { getCmsBlock, getInlineCmsBlock } from "@/lib/cms/server";
import { footerColumns, menuExtras, SLOTS } from "@/lib/cms/slots";
import type { FooterColumn } from "@/lib/cms/slots";
import type { NavCategory } from "@/lib/catalog/types";
import type { MenuExtra } from "@/lib/cms/types";
import type { StoreContext } from "@/lib/store/request";
import type { StoreChrome } from "@/lib/store/root";

/**
 * The menu's extras (`storefront-nav-extra`). Never rejects: the menu shows without them when the
 * block cannot be read (rule 21), since the menu waits for both.
 */
async function readMenuExtras(store: StoreContext): Promise<MenuExtra[]> {
  try {
    return await menuExtras(store, await getCmsBlock(store, SLOTS.navExtra));
  } catch (error) {
    // Next.js's own signals (a read that must leave the static shell) are not failures.
    unstable_rethrow(error);
    console.error("The menu's extra links could not be read", { error });
    return [];
  }
}

/**
 * The menu for the footer's category column, read in place (#571). Never rejects: any failure, a
 * transient one (`getInlineNavigation`'s null) or another error, is null, and the column falls back
 * to its hole over `getNavigation`, whose error box shows the failure in that region only (rule 21).
 */
async function readInlineNavigation(store: StoreContext): Promise<NavCategory[] | null> {
  try {
    return await getInlineNavigation(store);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/**
 * The footer's columns (`storefront-footer`), rendered in place in the static shell (#571). Never
 * rejects: a failed read of the block, or of a link's product or category, leaves the columns out,
 * with no error box (rule 21; spec 04 section 4.6).
 */
async function readFooterColumns(store: StoreContext): Promise<FooterColumn[]> {
  try {
    return await footerColumns(store, await getInlineCmsBlock(store, SLOTS.footer));
  } catch (error) {
    unstable_rethrow(error);
    console.error("The footer's columns could not be read", { error });
    return [];
  }
}

/**
 * The shop's header and footer around a page (spec 03, section 2), with the global CMS slots (spec
 * 04, section 2): the announcement bar above the header, the menu's extra links and promotion, and
 * the footer's link columns. Each read starts here and is awaited only by its own region, inside a
 * hole, so all of it is in the static shell and one failing read degrades only its region; the
 * footer's category list and columns are awaited in place, from reads that never reject (#571). The
 * `(shop)` layout renders it inside the cart summary's provider; the global 404 page
 * (`app/global-not-found.tsx`), which no layout wraps, renders it without one, so its cart badge is
 * empty (#232).
 */
export function ShopFrame({
  store,
  chrome,
  children,
}: {
  store: StoreContext;
  chrome: StoreChrome;
  children: ReactNode;
}) {
  const navigation = getNavigation(store);
  const extras = readMenuExtras(store);
  return (
    <div className="flex min-h-dvh flex-col">
      {/* Above the page: the mega menu's overlay and panel render in here (navigation-menu.tsx);
          the header's own layer keeps it above the overlay. */}
      <div data-slot="header-layer" className="relative z-40">
        <div className="relative z-10 bg-background">
          <AnnouncementBar store={store} block={getCmsBlock(store, SLOTS.announcement)} />
          <Header navigation={navigation} extras={extras} chrome={chrome} />
        </div>
      </div>
      <div className="flex-1">{children}</div>
      <Footer
        navigation={navigation}
        categories={readInlineNavigation(store)}
        columns={readFooterColumns(store)}
        chrome={chrome}
      />
    </div>
  );
}
