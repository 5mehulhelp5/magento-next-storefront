import { z } from "zod";

import { buttonSchema } from "@/blocks/shared/action";
import { headingShape } from "@/blocks/shared/options";

/**
 * The Banner's sizes (D-196): `default`, the look before (a 32 px heading, 40 px above and below);
 * `large`, a campaign band (a 44 px heading from md, 64 px above and below from md, the words and
 * the button on one baseline at the foot). Phones keep the default's sizes.
 */
export const BANNER_SIZES = ["default", "large"] as const;
export type BannerSize = (typeof BANNER_SIZES)[number];

/** A full-width message with a button (spec 04, section 4.4); `tone` picks its surface, `size` its scale. */
export const bannerSchema = z.strictObject({
  id: z.string().min(1),
  heading: z.string().max(200),
  text: z.string().max(500),
  action: buttonSchema("secondary"),
  tone: z.enum(["muted", "signal", "inverse"]),
  size: z.enum(BANNER_SIZES).default("default"),
  ...headingShape,
});

export type BannerProps = z.infer<typeof bannerSchema>;
