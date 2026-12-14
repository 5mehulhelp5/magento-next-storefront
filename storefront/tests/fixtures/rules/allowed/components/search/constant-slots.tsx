import { cn } from "cn";

// An image slot kept in a constant, joined or alone, and a waived fixed-size slot: none is a shape.
const SLOT = "relative block aspect-[4/5] bg-muted";

export function ConstantSlots({ wide }: { wide: boolean }) {
  return (
    <div>
      <span aria-hidden="true" className={SLOT} />
      <span aria-hidden="true" className={cn(SLOT, wide && "w-full")} />
      <span
        // placeholder-exception: the image slot of a product with no image, at a fixed size
        aria-hidden="true"
        className="h-10 w-8 shrink-0 bg-muted"
      />
    </div>
  );
}
