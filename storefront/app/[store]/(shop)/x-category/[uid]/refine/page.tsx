import type { Metadata } from "next";

import { refineMetadata, RefineView } from "@/components/category/refine-view";

// The refine view for a page or a sort (spec 03, sections 3.1–3.3); a filter's is ./filtered.

type RefineProps = PageProps<"/[store]/x-category/[uid]/refine">;

export function generateMetadata(props: RefineProps): Promise<Metadata> {
  return refineMetadata(props);
}

export default function CategoryRefinePage({ params, searchParams }: RefineProps) {
  return <RefineView filtered={false} params={params} searchParams={searchParams} />;
}
