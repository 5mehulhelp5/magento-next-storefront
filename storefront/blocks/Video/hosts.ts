/**
 * The Video block's players: YouTube's privacy-enhanced host and Vimeo's. `embedUrl()` builds its
 * addresses on them, and the Content Security Policy allows frames from them and no other outside
 * host (`lib/config/security-headers.ts`, read by next.config.ts, so this file imports nothing).
 */
export const VIDEO_HOSTS = {
  youtube: "https://www.youtube-nocookie.com",
  vimeo: "https://player.vimeo.com",
} as const;
