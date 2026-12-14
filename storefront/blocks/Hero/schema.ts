import { z } from "zod";

import { framedImageSchema, imageSchema, videoSchema } from "@/blocks/fields/schema";
import { buttonSchema, noButton } from "@/blocks/shared/action";
import { headingShape } from "@/blocks/shared/options";

/** The frames the Hero's image can take besides its own 4:3 (#331, D-137). */
export const HERO_ASPECTS = ["16:9", "21:9"] as const;

/**
 * The Hero's layouts (D-196): `split`, its words beside the image (the look before, the stored
 * default); `overlay`, the image across the block's box with the words in a panel over its foot from
 * md and under it on phones, the image's own frame then 21:9.
 */
export const HERO_LAYOUTS = ["split", "overlay"] as const;
export type HeroLayout = (typeof HERO_LAYOUTS)[number];

/**
 * The Hero's stored props (spec 04, section 4.1): the single definition of its data. The fields P3-6
 * added have defaults, so P3-5's trees (`title`, `subtitle`) still validate, and so does a tree saved
 * before the background video (#227), whose poster is `image`, and one saved before #331's options
 * (D-137): its heading `h2` at the start, its frame 4:3, its buttons the signal and the outline one;
 * and one saved before D-196's layout, which stays `split` with no image of its own for phones.
 * `phoneImage`: the overlay's image below md, at its own proportions (an upright photo); without
 * one, phones show `image` at its own proportions.
 */
export const heroSchema = z.strictObject({
  id: z.string().min(1),
  eyebrow: z.string().max(80).default(""),
  title: z.string().max(200),
  subtitle: z.string().max(500),
  image: framedImageSchema(HERO_ASPECTS).nullable().default(null),
  primary: buttonSchema("primary").default(noButton("primary")),
  secondary: buttonSchema("secondary").default(noButton("secondary")),
  video: videoSchema.nullable().default(null),
  layout: z.enum(HERO_LAYOUTS).default("split"),
  phoneImage: imageSchema.nullable().default(null),
  ...headingShape,
});

export type HeroProps = z.infer<typeof heroSchema>;
