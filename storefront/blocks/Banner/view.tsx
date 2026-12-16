import { cn } from "cn";

import { anchorId } from "@/lib/html/anchor";
import type { BannerProps, BannerSize } from "@/blocks/Banner/schema";
import { ActionLink } from "@/blocks/shared/action-link";
import type { ResolvedAction } from "@/blocks/shared/action-link";
import { FigureText } from "@/blocks/shared/figure-text";
import type { ButtonStyle } from "@/blocks/shared/action";
import { DEFAULT_HEADING } from "@/blocks/shared/options";
import type { HeadingOptions } from "@/blocks/shared/options";
import type { BlockPlacement } from "@/blocks/shared/placement";
import { BLOCK_COLUMN, BLOCK_EDGE_GUTTER } from "@/blocks/shared/styles";

// Each surface with its tested text pair (spec 07, section 7): the signal colour carries large type only.
const TONES: Readonly<Record<BannerProps["tone"], string>> = {
  muted: "bg-muted text-foreground",
  signal: "bg-primary text-primary-foreground",
  inverse: "bg-foreground text-background",
};

/**
 * The button styles a band can draw (#331, D-137): no signal button on the signal band, whose colour
 * it is; a stored one is drawn as the outline button there, as the editor offers it.
 */
export function bannerButtonStyle(tone: BannerProps["tone"], style: ButtonStyle): ButtonStyle {
  return tone === "signal" && style === "primary" ? "secondary" : style;
}

/**
 * The banner (the Home boards, DS-11): a band between hairlines, its heading and text beside the
 * outline button, stacked with a full-width button on phones; figures in the text in the figure face.
 * Centred (`headingStyle`), its words and button stack in the middle at every width. A link-styled
 * button takes the band's text colour, whose pair with the band is the tested one.
 */
export function BannerView({
  heading,
  text,
  action,
  tone,
  size = "default",
  headingStyle = DEFAULT_HEADING,
  placement,
}: {
  heading: string;
  text: string;
  action: ResolvedAction | null;
  tone: BannerProps["tone"];
  size?: BannerSize;
  headingStyle?: HeadingOptions;
  placement?: BlockPlacement;
}) {
  // Its heading carries its anchor (D-108), so "#…" links land on it; the band is named by the
  // heading\'s text, never by an id that another heading of the same text could share.
  const headingId = anchorId(heading);
  const Heading = headingStyle.level;
  const centred = headingStyle.align === "center";
  const style = bannerButtonStyle(tone, action?.style ?? "secondary");
  return (
    <section
      data-block="banner"
      data-band=""
      data-tone={tone}
      data-size={size === "large" ? size : undefined}
      data-width={placement?.width}
      aria-label={heading || undefined}
      className={cn(placement?.className, "border-y", TONES[tone])}
    >
      <div
        className={cn(
          BLOCK_COLUMN,
          BLOCK_EDGE_GUTTER,
          "flex flex-col items-stretch gap-x-8 gap-y-4 py-10 inset:px-6 md:flex-row md:flex-wrap",
          size === "large" && !centred ? "md:items-end" : "md:items-center",
          "md:justify-between md:inset:px-10",
          size === "large" && "md:py-16",
          centred && "text-center md:flex-col md:justify-center",
        )}
      >
        <div className="flex min-w-0 flex-col gap-2">
          <Heading
            id={headingId}
            className={cn("heading text-2xl", size === "large" && "md:text-3xl")}
          >
            {heading}
          </Heading>
          {text ? (
            <p className="text-base">
              <FigureText text={text} />
            </p>
          ) : null}
        </div>
        {action ? (
          <ActionLink
            action={{ ...action, style }}
            look={style}
            next
            className={cn(style === "link" && "text-current")}
          />
        ) : null}
      </div>
    </section>
  );
}
