import { RefineCount } from "@/components/category/refine-count";

// The toolbar's count for the refine view of a page or a sort (components/category/refine-count.tsx).

export default function RefineCountPage({
  params,
  searchParams,
}: PageProps<"/[store]/x-category/[uid]/refine">) {
  return <RefineCount params={params} searchParams={searchParams} />;
}
