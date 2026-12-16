import { cn } from "cn";

import { anchorId } from "@/lib/html/anchor";
import { ActionLink } from "@/blocks/shared/action-link";
import type { ResolvedAction } from "@/blocks/shared/action-link";
import { BlockImageView } from "@/blocks/shared/block-image";
import { LazyHeroVideo } from "@/blocks/Hero/lazy";
import { HERO_ASPECTS } from "@/blocks/Hero/schema";
import type { HeroLayout } from "@/blocks/Hero/schema";
import { MEDIA } from "@/lib/hooks/queries";
import { ASPECTS, chosenFrame, coverSizes } from "@/blocks/shared/media";
import type { BlockImage } from "@/blocks/shared/media";
import type { ImageAspect } from "@/blocks/fields/schema";
import { DEFAULT_HEADING } from "@/blocks/shared/options";
import type { HeadingOptions } from "@/blocks/shared/options";
import type { BlockPlacement } from "@/blocks/shared/placement";
import { BLOCK_COLUMN, BLOCK_EDGE_GUTTER } from "@/blocks/shared/styles";

/**
 * The Hero, for the live site and the editor canvas alike (the Home boards, DS-11): the words beside
 * the image from md, under it on phones, in a band with a hairline below. Its heading is the
 * content's; `level` 1 when it is the page's heading too (a home page that names none, D-108). The
 * main button is the signal one and the second outlined, whichever of them resolves. `preload`: the
 * Hero leads the page, so its image is the page's likely LCP element (spec 03, section 1). `video`:
 * a background loop over the image, which stays its poster; without an image, none. `headingStyle`: its
 * level when it is not the page's heading, and the alignment of its words (#331, D-137); its image's
 * frame is the editor's choice or 4:3, cropped around the image's focal point. From md the image's
 * box stretches to its words' height and keeps to its column's width (#414, D-155): the frame's ratio
 * is its least height, never its width. `layout` "overlay" (D-196, the Home boards): the image across
 * the block's box in its frame (21:9, or the editor's 16:9) from md, the words in a panel over its
 * lower start corner; on phones the image at its own proportions (`phoneImage` when the editor gave
 * an upright one) and the words under it. The overlay plays no background video: no approved board
 * draws one there, and its Pause control would sit under the panel.
 */
export function HeroView({
  eyebrow = "",
  title,
  subtitle,
  image = null,
  primary = null,
  secondary = null,
  preload = false,
  video = null,
  level = 2,
  headingStyle: heading = DEFAULT_HEADING,
  placement,
  layout = "split",
  phoneImage = null,
}: {
  eyebrow?: string;
  title: string;
  subtitle: string;
  image?: BlockImage | null;
  primary?: ResolvedAction | null;
  secondary?: ResolvedAction | null;
  preload?: boolean;
  video?: { readonly src: string; readonly pause: string; readonly play: string } | null;
  level?: 1 | 2;
  headingStyle?: HeadingOptions;
  placement?: BlockPlacement;
  layout?: HeroLayout;
  phoneImage?: BlockImage | null;
}) {
  // Its heading carries its anchor (D-108), so "#…" links land on it; the band is named by the
  // heading\'s text, never by an id that another heading of the same text could share.
  const headingId = anchorId(title);
  const Heading = level === 1 ? "h1" : heading.level;
  const centred = heading.align === "center";
  const frame = chosenFrame(image, HERO_ASPECTS);
  // The overlay's title is the display step (D-196): a plain class string, never through cn(),
  // which reads text-display as a colour (spec 07 section 3).
  const overlay = layout === "overlay" && image !== null;
  const words = (
    <>
      {eyebrow ? <p className="text-xs text-muted-foreground">{eyebrow}</p> : null}
      <Heading
        id={headingId}
        className={
          overlay
            ? "heading text-display-sm tracking-[-0.01em] md:text-display"
            : "heading text-2xl md:text-3xl"
        }
      >
        {title}
      </Heading>
      {subtitle ? <p className="max-w-[46ch] text-base">{subtitle}</p> : null}
      {primary || secondary ? (
        <div className={cn("flex flex-wrap gap-2", centred && "justify-center")}>
          {primary ? <ActionLink action={primary} look="primary" /> : null}
          {secondary ? <ActionLink action={secondary} look="secondary" /> : null}
        </div>
      ) : null}
    </>
  );
  if (overlay && image) {
    const across = placement?.width === "full" || placement?.width === "bleed";
    return (
      <section
        data-block="hero"
        data-layout="overlay"
        data-band=""
        data-width={placement?.width}
        aria-label={title || undefined}
        className={cn(placement?.className, "border-b md:grid md:grid-cols-1")}
      >
        <div
          data-slot="hero-image"
          className={cn(
            "relative w-full bg-muted md:col-start-1 md:row-start-1 md:self-stretch",
            OVERLAY_FRAMES[frame === "16:9" ? "16:9" : "21:9"],
          )}
        >
          <BlockImageView
            image={image}
            sizes="hero"
            exactSizes={overlaySizes(image, frame, across)}
            preload={preload}
            inFlow
            className="block h-auto w-full md:absolute md:inset-0 md:h-full"
            art={
              phoneImage
                ? {
                    media: MEDIA.phone,
                    otherwise: MEDIA.md,
                    src: phoneImage.src,
                    width: phoneImage.width,
                    height: phoneImage.height,
                    sizes: "100vw",
                  }
                : undefined
            }
          />
        </div>
        {/* From md the image and the panel share one cell, the panel at its foot: a panel taller than
            the frame grows the section, and the image covers it, never spilling over the block above. */}
        <div className="md:relative md:col-start-1 md:row-start-1 md:self-end md:py-8">
          <div className={cn(BLOCK_COLUMN, BLOCK_EDGE_GUTTER, "max-md:band:px-0 max-md:edge:px-0")}>
            <div
              data-slot="hero-panel"
              className={cn(
                "flex flex-col gap-5 bg-background px-4 pt-6 pb-8 md:max-w-150 md:border md:p-8",
                centred && "items-center text-center",
              )}
            >
              {words}
            </div>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section
      data-block="hero"
      data-band=""
      data-width={placement?.width}
      aria-label={title || undefined}
      className={cn(placement?.className, "border-b")}
    >
      <div className={cn(BLOCK_COLUMN, "flex flex-wrap-reverse items-stretch md:flex-nowrap")}>
        <div
          className={cn(
            "flex min-w-0 flex-[1_1_420px] flex-col justify-center gap-5 py-10 edge:ps-4 md:pr-12 md:edge:ps-8",
            centred && "items-center text-center",
          )}
        >
          {words}
        </div>
        {image ? (
          <div className="min-w-0 flex-[1_1_640px] md:border-l">
            <div
              data-slot="hero-image"
              className={cn(
                "relative",
                ASPECTS[frame ?? "4:3"].className,
                "h-full w-full bg-muted",
              )}
            >
              <BlockImageView
                image={image}
                sizes={placement?.width === "bleed" ? "heroSplitEdge" : "heroSplit"}
                preload={preload}
                frame={frame}
              />
              {video ? (
                <LazyHeroVideo
                  src={video.src}
                  labels={{ pause: video.pause, play: video.play }}
                  position={image.position}
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/**
 * The overlay image's `sizes`: from md, the window (or the page column when the block is not across
 * the window), widened by `coverSizes` when the frame crops the image's sides; below md the image is
 * in the flow at its own proportions, so the window.
 */
export function overlaySizes(image: BlockImage, frame: ImageAspect | undefined, across: boolean) {
  const own: ImageAspect = frame === "16:9" ? "16:9" : "21:9";
  const wide = coverSizes(across ? "100vw" : "(min-width: 1440px) 1376px, 100vw", image, own);
  const fromMd = wide
    .split(", ")
    .map((entry) => (entry.startsWith("(") ? entry : `(min-width: 768px) ${entry}`));
  return [...fromMd, "100vw"].join(", ");
}

/** The overlay's frame from md (literal classes, so Tailwind sees them); on phones, none. */
const OVERLAY_FRAMES: Readonly<Record<(typeof HERO_ASPECTS)[number], string>> = {
  "16:9": "md:aspect-video",
  "21:9": "md:aspect-[21/9]",
};
