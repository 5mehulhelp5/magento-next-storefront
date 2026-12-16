import { cn } from "cn";

import { anchorId } from "@/lib/html/anchor";
import type { HeadingLevel } from "@/blocks/shared/options";
import type { BlockPlacement } from "@/blocks/shared/placement";
import { BRAND_STRIP_MAX } from "@/blocks/BrandStrip/schema";
import { BLOCK_COLUMN, BLOCK_HEADING } from "@/blocks/shared/styles";
import { Link } from "@/components/ui/link";

/** A brand as the strip shows it: its name and the page it links to, if any. */
export type StripBrand = { readonly label: string; readonly href: string | null };

export type BrandStripLabels = { readonly list: string };

const ENTRY =
  "heading block px-3 py-3 text-center text-xl tracking-[-0.01em] text-foreground no-underline wrap-label outline-none focus-visible:focus-ring";

/** Columns from md: one per brand up to six, so a short list fills its row (literal classes for Tailwind). */
const COLUMNS = [
  "md:grid-cols-1",
  "md:grid-cols-2",
  "md:grid-cols-3",
  "md:grid-cols-4",
  "md:grid-cols-5",
  "md:grid-cols-6",
] as const;

/**
 * The BrandStrip, for the live site and the editor canvas (spec 04, section 4.4; D-196, the Home
 * boards): the shop's brands as type in a still hairline grid, its heading above it like every other
 * section's, six to a row from md (fewer when the shop has fewer) and two on phones. Nothing moves,
 * so it needs no Pause control and no client code. Renders nothing without brands.
 */
export function BrandStripView({
  heading,
  brands,
  labels,
  headingLevel: Heading = "h2",
  placement,
}: {
  heading: string;
  brands: readonly StripBrand[];
  labels: BrandStripLabels;
  /** An `h2` unless the editor chose `h3` (#331, D-137). */
  headingLevel?: HeadingLevel;
  placement?: BlockPlacement;
}) {
  // Its heading carries its anchor (D-108), so "#…" links land on it; the section is named by the
  // heading's text, never by an id that another heading of the same text could share.
  const headingId = anchorId(heading);
  const shown = brands.slice(0, BRAND_STRIP_MAX);
  if (shown.length === 0) return null;
  return (
    <section
      data-block="brand-strip"
      data-band=""
      data-width={placement?.width}
      aria-label={heading || labels.list}
      className={placement?.className}
    >
      <div className={cn(BLOCK_COLUMN, "flex flex-col gap-5")}>
        {heading ? (
          <Heading id={headingId} className={BLOCK_HEADING}>
            {heading}
          </Heading>
        ) : null}
        <ul
          aria-label={labels.list}
          data-slot="brand-strip-grid"
          className={cn(
            "grid border-t border-l *:min-w-0",
            shown.length === 1 ? "grid-cols-1" : "grid-cols-2",
            COLUMNS[Math.min(shown.length, COLUMNS.length) - 1],
          )}
        >
          {shown.map((brand, index) => (
            <li
              key={`${index}-${brand.label}`}
              className="flex min-h-20 items-center justify-center border-r border-b md:min-h-28"
            >
              {brand.href ? (
                <Link href={brand.href} prefetch="hover" className={ENTRY}>
                  {brand.label}
                </Link>
              ) : (
                <span className={ENTRY}>{brand.label}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
