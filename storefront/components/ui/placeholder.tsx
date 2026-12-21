import { cn } from "cn";

/**
 * One line of text that has not arrived (D-113, spec 07 section 4.1): an inline block one line of
 * the surrounding element's own type tall (`1lh`) and `chars` characters wide (`ch`, at most the
 * line), so the element keeps its own box while its text is unknown. The painted bar is thinner than
 * the type (`0.6em`, about x-height to cap height) and has round ends, centred in the line as the
 * text would be, so it reads as a line of text (D-192). `block` keeps the earlier bar, the type's
 * full size (`1em`) with 2 px corners, for the product card's placeholder, which the owner kept as
 * it is (#580). The line box around the bar is what counts for layout. `lines` draws a paragraph:
 * that many full lines, the last one `chars` wide. The bars pulse after 300 ms and stand still
 * under reduced motion. Hidden from assistive technology: the region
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

/**
 * A count that has not arrived (D-192; the design system's `SkeletonCount`): a `muted` pill in the
 * count's own box, the same padding and line, and a no-break space as wide as one figure in the mono
 * face, so nothing shifts when the count resolves and no text in it reads as a count. It pulses like
 * every placeholder; the caller gives its `data-slot`.
 */
function PlaceholderCount({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      data-slot="placeholder-count"
      {...props}
      className={cn(
        "min-w-5 animate-placeholder rounded-[9999px] bg-muted px-[5px] py-px text-center figure text-xs leading-4 motion-reduce:animate-none",
        className,
      )}
    >
      {"\u00a0"}
    </span>
  );
}

/**
 * A switch whose state has not arrived (#554, D-209): a `muted` pill in the switch's own box
 * (`components/ui/switch.tsx`), with no thumb, so it reads as neither on nor off. It has the switch's
 * `data-slot`, so the pair page compares the two boxes.
 */
function PlaceholderSwitch() {
  return (
    <span
      aria-hidden="true"
      data-slot="switch"
      className="h-5 w-9 shrink-0 animate-placeholder rounded-[9999px] bg-muted motion-reduce:animate-none"
    />
  );
}

export { Placeholder, PlaceholderCount, PlaceholderSwitch, placeholderWidth };
