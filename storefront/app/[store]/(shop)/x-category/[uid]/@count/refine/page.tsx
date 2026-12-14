import { ListingTotal, ListingTotalPlaceholder } from "@/components/listing/listing-total";
import { Hole } from "@/components/shell/hole";
import { orNotFound } from "@/components/shell/static-params";
import { categoryUid } from "@/lib/catalog/request";
import { categoryRefinement } from "@/lib/catalog/refine";
import { translator } from "@/lib/i18n/messages";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// The toolbar's count for the refine view (the layout's `count` slot, #241): Magento's count of the
// listing the URL selects, from the same request-memoised call as the page's grid, so it costs no
// request of its own. Until it streams in, an empty figure of a count's width holds its place. The
// slot imports no client component: a client module here gives the slot a chunk group of its own,
// and every page that prefetches a category loaded the listing's client code twice (+5.8 KB).

type RefineProps = PageProps<"/[store]/x-category/[uid]/refine">;

async function RefinedCount({
  params,
  searchParams,
}: Pick<RefineProps, "params" | "searchParams">) {
  const uid = categoryUid((await params).uid);
  const [store, search] = await Promise.all([storeFromRootParams(), searchParams]);
  const [{ listing }, locale] = await Promise.all([
    orNotFound(uid, () => categoryRefinement(store, uid, search)),
    storeLocale(store),
  ]);
  return <ListingTotal count={listing.totalCount} locale={locale} t={translator(locale)} />;
}

export default function RefineCount({ params, searchParams }: RefineProps) {
  return (
    <Hole fallback={<ListingTotalPlaceholder />} compactError>
      <RefinedCount params={params} searchParams={searchParams} />
    </Hole>
  );
}
