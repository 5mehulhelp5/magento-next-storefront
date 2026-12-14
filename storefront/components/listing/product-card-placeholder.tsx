import { Placeholder } from "@/components/ui/placeholder";

/**
 * The classes of a list of product cards (`nl-cards`): no gap, the top and left hairlines on the
 * list, each card drawing its right and bottom ones.
 */
export const PRODUCT_CARDS = "border-t border-l *:min-w-0";

/**
 * A card whose product is not known (the editor's stand-in for a category's products): the card's
 * frame, its image's place and one placeholder line for each of its lines, in the earlier full-size
 * bars (`block`): the owner kept this card as it is (#580, D-192).
 */
export function ProductCardPlaceholder() {
  return (
    <div
      aria-hidden="true"
      data-slot="product-card-placeholder"
      // One column that may shrink (`minmax(0, 1fr)`): a bar's width must not widen the card.
      className="grid h-full grid-cols-1 grid-rows-[auto_1fr] border-r border-b bg-card"
    >
      <div className="aspect-[4/5] bg-muted" />
      <div className="flex flex-col gap-1.5 px-2.5 pt-2.5 pb-3">
        <p className="text-sm font-medium">
          <Placeholder chars={18} block />
        </p>
        <p className="text-xs">
          <Placeholder chars={14} block />
        </p>
        <div className="mt-auto border-t pt-1.5">
          <p className="figure text-sm leading-[18px]">
            <Placeholder chars={7} block />
          </p>
        </div>
      </div>
    </div>
  );
}
