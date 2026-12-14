"use client";

import type { SyntheticEvent } from "react";
import { preload as preloadResource } from "react-dom";

import type { ImageInput } from "@/lib/image/props";
import { imageProps } from "@/lib/image/props";

/** next/image's <img> always has a load handler; React then never holds a commit for it. */
function loaded(_event: SyntheticEvent<HTMLImageElement>) {}

/**
 * The shop's image (spec 03, section 7; D-110): the `<img>` next/image would render, without
 * next/image's code. Its props come from `lib/image/props.ts`, a mirror of next/image's
 * `getImageProps` for the props the shop uses, which `tests/unit/image-paths.test.tsx` holds equal to
 * `getImageProps`' own code. A client component, as next/image's `Image` is, for three reasons
 * (#276):
 * - Server components pass it only their inputs (`src`, `sizes`, `fill` or a size), so the RSC
 *   payload and every prefetch of it carry no computed srcset (+0.5 KB gzipped per page otherwise).
 * - React's RSC renderer sends a preload hint for every non-lazy `<img>` a Server Component renders
 *   and every `preload()` it calls; a prefetched route's payload would then add that route's images'
 *   preloads to the page the shopper is on.
 * - React DOM holds a commit (a navigation) until an eager `<img>` without a load handler decodes;
 *   next/image's images never did, so these keep one (the caller's, or a no-op).
 * `preload` marks the page's one LCP image (spec 03, section 1): React's `preload()` with the
 * `<img>`'s own srcset and sizes, so React keys it as the image and the page keeps one preload.
 * `placeholder` and `blurDataURL` are not taken yet (a later task, if the owner chooses one).
 */
/**
 * Art direction (D-196): another file for the windows `media` matches, drawn as a `<picture>`
 * source with its own srcset, sizes and dimensions; the `<img>` serves `otherwise`, the exact
 * complement of `media`. A preloaded image preloads each file for its own media only, so a window
 * fetches one of them.
 */
export type ImageArt = {
  readonly media: string;
  readonly otherwise: string;
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly sizes: string;
};

export function Image({
  preload = false,
  fetchPriority,
  onLoad,
  art,
  ...rest
}: ImageInput & { art?: ImageArt | undefined }) {
  const props = imageProps({ ...rest, preload, fetchPriority: preload ? "high" : fetchPriority });
  const source = art
    ? imageProps({ src: art.src, alt: "", width: art.width, height: art.height, sizes: art.sizes })
    : null;
  if (preload) {
    if (art && source) {
      preloadResource(source.src, {
        as: "image",
        imageSrcSet: source.srcSet,
        imageSizes: source.sizes,
        fetchPriority: "high",
        media: art.media,
      });
    }
    preloadResource(props.src, {
      as: "image",
      imageSrcSet: props.srcSet,
      imageSizes: props.sizes,
      fetchPriority: "high",
      crossOrigin: props.crossOrigin,
      referrerPolicy: props.referrerPolicy,
      ...(art ? { media: art.otherwise } : {}),
    });
  }
  // oxlint-disable-next-line nextjs/no-img-element, jsx-a11y/alt-text -- next/image's <img> props without its client code (#276, D-110); `alt` is required in ImageInput
  const img = <img {...props} onLoad={onLoad ?? loaded} />;
  if (!art || !source) return img;
  return (
    <picture>
      <source
        media={art.media}
        srcSet={source.srcSet}
        sizes={source.sizes}
        width={art.width}
        height={art.height}
      />
      {img}
    </picture>
  );
}
