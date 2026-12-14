import { Skeleton } from "@/components/ui/skeleton";

const SIZE = "h-5 w-24";

export function NamePlaceholder() {
  return <Skeleton className={SIZE} />;
}
