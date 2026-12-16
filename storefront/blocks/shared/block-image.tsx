import { cn } from "cn";
import { Image } from "@/components/ui/image";
import type { ImageArt } from "@/components/ui/image";

import { coverSizes } from "@/blocks/shared/media";
import type { BlockImage } from "@/blocks/shared/media";
import type { ImageAspect } from "@/blocks/fields/schema";
import { IMAGE_SIZES } from "@/lib/image/sizes";
import type { ImageFamily } from "@/lib/image/sizes";

/**
 * A block's image, covering its frame; `preload` for a block that is the page's LCP candidate. Its
 * focal point is the one inline style a block draws (`object-position`, #331, D-137), and a frame the
 * editor chose widens `sizes` where the image is drawn wider than the frame (`coverSizes`), so the
 * preload, which takes the `<img>`'s own srcset and sizes, asks for the same file. `inFlow`: the
 * image keeps its own proportions in the flow instead of filling a frame (the overlay Hero below md,
 * D-196), its classes placing it from md; `art`, another file for some windows (`Image`'s art
 * direction).
 */
export function BlockImageView({
  image,
  sizes,
  className,
  preload = false,
  frame,
  inFlow = false,
  art,
  exactSizes,
}: {
  image: BlockImage;
  sizes: ImageFamily;
  className?: string;
  preload?: boolean;
  /** The frame the editor chose for the block (`chosenFrame`); none for the block's own. */
  frame?: ImageAspect | undefined;
  inFlow?: boolean;
  art?: ImageArt | undefined;
  /** A `sizes` the caller worked out itself (the overlay Hero's, D-196), used as it is. */
  exactSizes?: string | undefined;
}) {
  const size = inFlow ? { width: image.width, height: image.height } : { fill: true as const };
  return (
    <Image
      src={image.src}
      alt={image.alt}
      {...size}
      art={art}
      sizes={exactSizes ?? coverSizes(IMAGE_SIZES[sizes], image, frame)}
      preload={preload}
      className={cn("object-cover", className)}
      style={image.position ? { objectPosition: image.position } : undefined}
    />
  );
}
