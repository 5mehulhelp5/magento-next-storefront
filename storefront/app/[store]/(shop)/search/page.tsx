import type { Metadata } from "next";
import { Suspense } from "react";

import { SearchQuery } from "@/components/search/search-form";
import { SearchPrompt } from "@/components/search/search-results";
import { translator } from "@/lib/i18n/messages";
import { searchMetadata } from "@/lib/search/metadata";
import { normaliseQuery, QUERY_PARAM } from "@/lib/search/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

// The search page without a searchable query (spec 03, section 5): the prompt and the menu's top
// categories. A searchable one is rewritten by the proxy to `x-query/[query]` (D-078).

export function generateMetadata(): Promise<Metadata> {
  return searchMetadata();
}

async function ShownQuery({ searchParams }: Pick<PageProps<"/[store]/search">, "searchParams">) {
  return <SearchQuery query={normaliseQuery((await searchParams)[QUERY_PARAM])} />;
}

export default async function SearchPage({ searchParams }: PageProps<"/[store]/search">) {
  const store = await storeFromRootParams();
  const t = translator(await storeLocale(store));
  return (
    <>
      <Suspense>
        <ShownQuery searchParams={searchParams} />
      </Suspense>
      {/* The prompt and its categories, read in place from the cached menu (#585); the categories'
          hole only after that read failed. */}
      <SearchPrompt store={store} t={t} />
    </>
  );
}
