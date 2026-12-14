import { cn } from "cn";

import type { ResolvedAction } from "@/blocks/shared/action-link";
import { DEFAULT_HEADING } from "@/blocks/shared/options";
import type { HeadingOptions } from "@/blocks/shared/options";
import { BLOCK_HEADING } from "@/blocks/shared/styles";
import { anchorId } from "@/lib/html/anchor";
import { Link } from "@/components/ui/link";

/**
 * A product block's heading row: its heading (an `h2` unless the editor chose `h3`, #331; its anchor
 * as id, D-108, unless the block names one) and an optional "view all" link at the end, on one
 * baseline. Centred, the heading sits in the middle with the link under it.
 */
export function ProductsHeader({
  heading,
  viewAll = null,
  headingId,
  headingStyle = DEFAULT_HEADING,
}: {
  heading: string;
  headingId?: string;
  viewAll?: ResolvedAction | null;
  headingStyle?: HeadingOptions;
}) {
  if (!heading && !viewAll) return null;
  const Heading = headingStyle.level;
  const centred = headingStyle.align === "center";
  return (
    <div
      className={cn(
        "flex flex-wrap items-baseline gap-x-4 gap-y-2",
        centred && "flex-col items-center text-center",
      )}
    >
      {heading ? (
        <Heading id={headingId ?? anchorId(heading)} className={BLOCK_HEADING}>
          {heading}
        </Heading>
      ) : null}
      {viewAll ? (
        // Not `textLinkVariants()`: the boards' 14 px text link with no 2 px hover line: that line
        // is the primitive's own, and no board draws it (#537).
        <Link
          href={viewAll.href}
          className={cn(
            !centred && "ms-auto",
            "text-sm underline underline-offset-3 outline-none focus-visible:focus-ring",
          )}
        >
          {viewAll.label}
        </Link>
      ) : null}
    </div>
  );
}
