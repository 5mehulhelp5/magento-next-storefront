import { RefineCount } from "@/components/category/refine-count";

// The toolbar's count for the refine view of a filter (components/category/refine-count.tsx; #577).

export default function FilteredCountPage({
  params,
  searchParams,
}: PageProps<"/[store]/x-category/[uid]/refine/filtered">) {
  return <RefineCount params={params} searchParams={searchParams} />;
}
