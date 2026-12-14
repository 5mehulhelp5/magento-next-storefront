import { cn } from "cn";

/**
 * One line of text that has not arrived (D-113, spec 07 section 4.1): an inline block one line of
 * the surrounding element's own type tall (`1lh`) and `chars` characters wide (`ch`, at most the
 * line), so the element keeps its own box while its text is unknown. The painted bar is thinner than
 * the type (`0.6em`, about x-height to cap height) with round ends, centred in the line as the text
 * would be, so it reads as a line of text (research 19, section 6.1; #580, a preview awaiting the
 * owner's approval). `block` keeps the earlier bar, the type's full size with 2 px corners, for the
 * product card's placeholder, which the owner asked to keep as it is. The line box around it is what
 * counts for layout. `lines` draws a paragraph: that many full lines, the last one `chars` wide. The bars pulse
 * after 300 ms and stand still under reduced motion. Hidden from assistive technology: the region
 * that waits says so (`aria-busy` on it, never on a bar).
 */
function Placeholder({
  chars,
  lines = 1,
  block = false,
  className,
}: {
  /** The width of the (last) line in characters of the element's font. */
  chars: number;
  /** How many lines the text takes; all but the last are full width. */
  lines?: number;
  /** The earlier bar: the type's full size (`1em`) with 2 px corners. */
  block?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-slot="placeholder"
      className={cn(lines > 1 && "inline-flex w-full flex-col align-top", className)}
    >
      {Array.from({ length: lines }, (_, index) => (
        <span
          key={index}
          className={block ? BLOCK_BAR : BAR}
          style={{ width: index === lines - 1 ? `${chars}ch` : "100%" }}
        />
      ))}
    </span>
  );
}

// `align-top`, so the bar adds no descender space under the baseline and the line stays 1lh.
const LINE =
  "relative inline-block h-lh max-w-full align-top animate-placeholder motion-reduce:animate-none before:absolute before:inset-x-0 before:top-1/2 before:-translate-y-1/2 before:bg-muted";
const BAR = `${LINE} before:h-[0.6em] before:rounded-[9999px]`;
const BLOCK_BAR = `${LINE} before:h-[1em] before:rounded-sm`;

/**
 * The widths, in characters, that repeated items take in turn (research 19, rule 6), so a list of
 * placeholders never reads as identical boxes.
 */
const PLACEHOLDER_WIDTHS = [9, 7, 11, 6, 8] as const;

/** The width of the `index`th of a list's repeated placeholders. */
function placeholderWidth(index: number): number {
  return PLACEHOLDER_WIDTHS[index % PLACEHOLDER_WIDTHS.length];
}

export { Placeholder, placeholderWidth };
