import type { HeroProps } from "@/blocks/Hero/schema";
import { HeroView } from "@/blocks/Hero/view";
import { cmsImageSrc } from "@/blocks/fields/schema";
import { resolveAction } from "@/blocks/shared/link.server";
import { blockImage } from "@/blocks/shared/media";
import { headsPage, leadsPage, storeOf } from "@/blocks/shared/server-props";
import type { ServerBlockProps } from "@/blocks/shared/server-props";
import { env } from "@/lib/config/env";
import { translator } from "@/lib/i18n/messages";
import { getStoreConfig } from "@/lib/store/server";
import { headingOptions } from "@/blocks/shared/options";

/**
 * The Hero on the live site: its image on the media host, preloaded when it leads the page, its
 * buttons' links resolved, and its background video over the image, which is its poster.
 */
export async function HeroServer({
  id,
  puck,
  placement,
  eyebrow,
  title,
  subtitle,
  image,
  primary,
  secondary,
  video,
  headingLevel,
  headingAlign,
  layout,
  phoneImage,
}: ServerBlockProps<HeroProps>) {
  const store = storeOf(puck);
  const withVideo = Boolean(video && image && layout !== "overlay");
  const [main, second, config] = await Promise.all([
    // A failed lookup leaves the button out, as a link that no longer resolves does: the Hero and
    // its image, preloaded when it leads the page, stay (#273).
    resolveAction(store, primary).catch(() => null),
    resolveAction(store, secondary).catch(() => null),
    // Only the video needs the store's language: without it, the Hero shows without the video.
    withVideo ? getStoreConfig(store).catch(() => null) : null,
  ]);
  const t = config ? translator(config.locale) : null;
  return (
    <HeroView
      placement={placement}
      eyebrow={eyebrow}
      title={title}
      subtitle={subtitle}
      image={blockImage(image, env.magentoMediaOrigin)}
      layout={layout}
      phoneImage={blockImage(phoneImage, env.magentoMediaOrigin)}
      primary={main}
      secondary={second}
      preload={leadsPage(puck, id)}
      level={headsPage(puck, id) ? 1 : 2}
      headingStyle={headingOptions({ headingLevel, headingAlign })}
      video={
        withVideo && video && t
          ? {
              src: cmsImageSrc(env.magentoMediaOrigin, video.path),
              pause: t("blocks.hero.pauseVideo"),
              play: t("blocks.hero.playVideo"),
            }
          : null
      }
    />
  );
}
