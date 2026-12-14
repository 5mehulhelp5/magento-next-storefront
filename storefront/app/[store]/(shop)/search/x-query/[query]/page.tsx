import type { Metadata } from "next";

import { RefineGridPlaceholder } from "@/components/listing/product-grid";
import { LISTING_PAGE_SIZE } from "@/lib/catalog/listing";

import { SearchListing } from "@/components/search/search-results";
import { Hole } from "@/components/shell/hole";
import { orNotFound, PLACEHOLDER_PARAM } from "@/components/shell/static-params";
import { searchMetadata } from "@/lib/search/metadata";
import { QUERY_PARAM, queryFromSegment } from "@/lib/search/request";
import { storeFromRootParams } from "@/lib/store/root";

// What a search's URL selects (spec 03, sections 3.2 and 5; D-078): its filters, sort and page,
// read at request time inside the query's layout.

type QueryPageProps = PageProps<"/[store]/search/x-query/[query]">;

/** The search's own parameter: the query, which is no filter. */
const SEARCH_KEPT = [QUERY_PARAM] as const;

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
    // Its placeholder keeps the chips' row free when the URL asks for a filter (#592, D-188).
    <Hole
      fallback={<RefineGridPlaceholder count={LISTING_PAGE_SIZE} kept={SEARCH_KEPT} footerWaits />}
    >
      <Listing params={params} searchParams={searchParams} />
    </Hole>
  );
}
