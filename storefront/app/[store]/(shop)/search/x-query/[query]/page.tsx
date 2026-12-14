import type { Metadata } from "next";

import { ListingGridPlaceholder } from "@/components/listing/product-grid";
import { LISTING_PAGE_SIZE } from "@/lib/catalog/listing";

import { SearchListing } from "@/components/search/search-results";
import { Hole } from "@/components/shell/hole";
import { orNotFound, PLACEHOLDER_PARAM } from "@/components/shell/static-params";
import { searchMetadata } from "@/lib/search/metadata";
import { queryFromSegment } from "@/lib/search/request";
import { storeFromRootParams } from "@/lib/store/root";

// What a search's URL selects (spec 03, sections 3.2 and 5; D-078): its filters, sort and page,
// read at request time inside the query's layout.

type QueryPageProps = PageProps<"/[store]/search/x-query/[query]">;

export function generateMetadata(): Promise<Metadata> {
  return searchMetadata();
}

async function Listing({ params, searchParams }: Pick<QueryPageProps, "params" | "searchParams">) {
  const query = queryFromSegment((await params).query) ?? PLACEHOLDER_PARAM;
  const [store, search] = await Promise.all([storeFromRootParams(), searchParams]);
  return orNotFound(query, async () => (
    <SearchListing store={store} query={query} search={search} />
  ));
}

export default function SearchQueryPage({ params, searchParams }: QueryPageProps) {
  return (
    <Hole fallback={<ListingGridPlaceholder count={LISTING_PAGE_SIZE} footerWaits />}>
      <Listing params={params} searchParams={searchParams} />
    </Hole>
  );
}
