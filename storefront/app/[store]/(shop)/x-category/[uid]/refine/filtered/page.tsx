import type { Metadata } from "next";

import { refineMetadata, RefineView } from "@/components/category/refine-view";

// The refine view for a URL with a filter (spec 03, sections 3.1–3.3; #577): its shell reserves the
// chips' row, so they arrive without moving the grid.

type RefineProps = PageProps<"/[store]/x-category/[uid]/refine/filtered">;

export function generateMetadata(props: RefineProps): Promise<Metadata> {
  return refineMetadata(props);
}

export default function CategoryFilteredPage({ params, searchParams }: RefineProps) {
  return <RefineView filtered params={params} searchParams={searchParams} />;
}
