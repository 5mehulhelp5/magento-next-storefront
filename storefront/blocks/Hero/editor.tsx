"use client";

import type { ComponentConfig } from "@puckeditor/core";

import { HERO_ASPECTS, HERO_LAYOUTS } from "@/blocks/Hero/schema";
import type { HeroProps } from "@/blocks/Hero/schema";
import { HeroView } from "@/blocks/Hero/view";
import { cmsImageSrc } from "@/blocks/fields/schema";
import { imageField, videoField } from "@/blocks/fields/editor";
import { buttonField } from "@/blocks/shared/action.editor";
import { blockImage } from "@/blocks/shared/media";
import { editorMetadata, previewAction } from "@/blocks/shared/preview.editor";
import { noButton } from "@/blocks/shared/action";
import { headingOptions } from "@/blocks/shared/options";
import { HEADING_DEFAULTS, HEADING_FIELDS } from "@/blocks/shared/options.editor";
import type { Placed } from "@/blocks/shared/placement.editor";
import { en } from "@/messages/en";

const m = en.blocks.hero;

export const heroEditor: ComponentConfig<Placed<Omit<HeroProps, "id">>> = {
  label: m.label,
  fields: {
    eyebrow: { type: "text", label: m.eyebrow },
    title: { type: "text", label: m.title },
    ...HEADING_FIELDS,
    subtitle: { type: "textarea", label: m.subtitle },
    layout: {
      type: "radio",
      label: m.layout,
      options: HERO_LAYOUTS.map((value) => ({ value, label: m.layouts[value] })),
    },
    image: imageField({ label: m.image, frame: "4:3", aspects: HERO_ASPECTS }),
    phoneImage: imageField({ label: m.phoneImage, focus: false }),
    video: videoField({ label: m.video }),
    primary: buttonField(m.primary, "primary"),
    secondary: buttonField(m.secondary, "secondary"),
  },
  defaultProps: {
    eyebrow: "",
    title: m.defaultTitle,
    subtitle: "",
    image: null,
    primary: noButton("primary"),
    secondary: noButton("secondary"),
    video: null,
    layout: "split",
    phoneImage: null,
    ...HEADING_DEFAULTS,
  },
  render: ({ puck, image, primary, secondary, video, placement, layout, phoneImage, ...props }) => {
    const metadata = editorMetadata(puck);
    return (
      <HeroView
        placement={placement}
        eyebrow={props.eyebrow}
        title={props.title}
        subtitle={props.subtitle}
        image={blockImage(image ?? null, metadata.mediaOrigin)}
        layout={layout}
        phoneImage={blockImage(phoneImage ?? null, metadata.mediaOrigin)}
        headingStyle={headingOptions(props)}
        primary={previewAction(primary)}
        secondary={previewAction(secondary)}
        video={
          video && image && layout !== "overlay"
            ? {
                src: cmsImageSrc(metadata.mediaOrigin, video.path),
                pause: m.pauseVideo,
                play: m.playVideo,
              }
            : null
        }
      />
    );
  },
};
