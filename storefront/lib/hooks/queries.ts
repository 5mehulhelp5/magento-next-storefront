// The browser conditions as media queries, each named once (spec 00 section 3.1, #346; D-122): the
// hooks of `media.ts` read them in the browser, and a server component can name one too (a
// `<picture>` source's media, D-196), since this module holds no hook.

/**
 * The design system's breakpoints (spec 07 section 3: mobile first, Tailwind's defaults), the ones a
 * hook needs. `tests/unit/hooks.test.tsx` checks them against Tailwind's theme.
 */
export const BREAKPOINTS = { md: "48rem", lg: "64rem" } as const;

export const MEDIA = {
  /** From the desktop breakpoint (`lg`). */
  desktop: `(min-width: ${BREAKPOINTS.lg})`,
  reducedMotion: "(prefers-reduced-motion: reduce)",
  /** From `md` (the tablet and desktop layouts). */
  md: `(min-width: ${BREAKPOINTS.md})`,
  /** Below `md` (phones): the exact complement of `md`, for a `<picture>` source and its preload. */
  phone: `not all and (min-width: ${BREAKPOINTS.md})`,
  /**
   * Below Puck's own layout breakpoint (`PuckLayout`'s stylesheet, 0.24.1), not a design-system
   * width: Puck stacks its panels over the canvas's foot (the editor header's toggles).
   */
  puckStacked: "(max-width: 637px)",
} as const;

export type MediaName = keyof typeof MEDIA;
