import type { BannerProps } from "@/blocks/Banner/schema";
import { BannerView } from "@/blocks/Banner/view";
import { resolveAction } from "@/blocks/shared/link.server";
import { storeOf } from "@/blocks/shared/server-props";
import type { ServerBlockProps } from "@/blocks/shared/server-props";
import { headingOptions } from "@/blocks/shared/options";

export async function BannerServer({
  puck,
  placement,
  heading,
  text,
  action,
  tone,
  size,
  headingLevel,
  headingAlign,
}: ServerBlockProps<BannerProps>) {
  return (
    <BannerView
      placement={placement}
      heading={heading}
      text={text}
      action={await resolveAction(storeOf(puck), action)}
      tone={tone}
      size={size}
      headingStyle={headingOptions({ headingLevel, headingAlign })}
    />
  );
}
