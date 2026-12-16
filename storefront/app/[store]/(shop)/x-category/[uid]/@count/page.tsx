import { ListingTotal, ListingTotalPlaceholder } from "@/components/listing/listing-total";
import { Hole } from "@/components/shell/hole";
import { orNotFound } from "@/components/shell/static-params";
import { categoryUid } from "@/lib/catalog/request";
import { getCategoryListing } from "@/lib/catalog/server";
import { translator } from "@/lib/i18n/messages";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// The toolbar's count for the default view (the layout's `count` slot): the count of the cached
// default listing, in the static shell. The refine view's is ./refine/page.tsx: the layout cannot
// see the URL, so each view renders its own count into the toolbar, and the server HTML shows the
// count of the listing the grid shows (#241).

type DefaultProps = PageProps<"/[store]/x-category/[uid]">;

async function CachedCount({ params }: Pick<DefaultProps, "params">) {
  const uid = categoryUid((await params).uid);
  const store = await storeFromRootParams();
  const [category, locale] = await Promise.all([
    orNotFound(uid, () => getCategoryListing(store, uid)),
    storeLocale(store),
  ]);
  return (
    <ListingTotal count={category.listing.totalCount} locale={locale} t={translator(locale)} />
  );
}

/**
 * The count behind a hole (#296). A prerendered category's cached read resolves at build time, and
 * its count is in that URL's static shell. The route is blocking (D-193): a category not built in
 * advance waits for its render instead of showing the route's App Shell. A Hole, as the refine
 * view's count: a failed read degrades the count alone (spec 00, rule 21).
 */
export default function DefaultCount({ params }: DefaultProps) {
  return (
    <Hole fallback={<ListingTotalPlaceholder />} compactError>
      <CachedCount params={params} />
    </Hole>
  );
}
