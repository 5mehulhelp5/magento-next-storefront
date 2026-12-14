import { cn } from "cn";

/**
 * A shape sized by its classes: the design system's `nl-skeleton`, the muted fill at `radius-sm` with
 * its pulse, delayed 300 ms and still under reduced motion (D-113). Only the design preview draws it
 * (spec 07 section 4.1); every placeholder elsewhere, the editor's included, is its content's own view
 * with `Placeholder` text, and `check:rules` refuses a `Skeleton` with a size outside
 * `components/ui/` and the design preview (spec 00 rule 27). A shape is hidden from assistive technology; one
 * that is itself the loading region (`aria-busy`) is not, so its busy state is heard.
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden={props["aria-busy"] ? undefined : true}
      data-slot="skeleton"
      className={cn(
        "animate-placeholder rounded-sm bg-muted motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
