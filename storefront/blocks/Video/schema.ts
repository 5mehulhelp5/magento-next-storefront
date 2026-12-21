import { z } from "zod";

import { imageSchema } from "@/blocks/fields/schema";

import { VIDEO_HOSTS } from "./hosts";

/**
 * A YouTube or Vimeo video (spec 04, section 4.4), stored as the host and the video's ID, never as a
 * URL or embed code. Nothing is loaded from the host until the shopper presses play.
 */
export const videoSchema = z.strictObject({
  id: z.string().min(1),
  /** Read by screen readers as the player's name; an empty one falls back to "Video". */
  title: z.string().max(200),
  provider: z.enum(["youtube", "vimeo"]),
  videoId: z.string().regex(/^[A-Za-z0-9_-]{1,32}$/),
  poster: imageSchema.nullable(),
});

export type VideoProps = z.infer<typeof videoSchema>;

/** The player's URL: YouTube's privacy-enhanced host, Vimeo without tracking; played on load. */
export function embedUrl(provider: VideoProps["provider"], videoId: string): string {
  const id = encodeURIComponent(videoId);
  return provider === "youtube"
    ? `${VIDEO_HOSTS.youtube}/embed/${id}?autoplay=1&rel=0`
    : `${VIDEO_HOSTS.vimeo}/video/${id}?autoplay=1&dnt=1`;
}
