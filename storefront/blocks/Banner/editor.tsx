"use client";

import type { ComponentConfig, ObjectField } from "@puckeditor/core";

import { BANNER_SIZES } from "@/blocks/Banner/schema";
import type { BannerProps } from "@/blocks/Banner/schema";
import { BannerView } from "@/blocks/Banner/view";
import { buttonField, buttonStyleField } from "@/blocks/shared/action.editor";
import { previewAction } from "@/blocks/shared/preview.editor";
import { noButton } from "@/blocks/shared/action";
import { headingOptions } from "@/blocks/shared/options";
import { HEADING_DEFAULTS, HEADING_FIELDS } from "@/blocks/shared/options.editor";
import type { Placed } from "@/blocks/shared/placement.editor";
import { en } from "@/messages/en";

const m = en.blocks.banner;

export const bannerEditor: ComponentConfig<Placed<Omit<BannerProps, "id">>> = {
  label: m.label,
  fields: {
    heading: { type: "text", label: en.blocks.fields.heading },
    ...HEADING_FIELDS,
    text: { type: "textarea", label: m.text },
    action: buttonField(m.action, "secondary"),
    tone: {
      type: "radio",
      label: m.tone,
      options: [
        { label: m.toneMuted, value: "muted" },
        { label: m.toneSignal, value: "signal" },
        { label: m.toneInverse, value: "inverse" },
      ],
    },
    size: {
      type: "radio",
      label: m.size,
      options: BANNER_SIZES.map((value) => ({ value, label: m.sizes[value] })),
    },
  },
  defaultProps: {
    heading: m.defaultHeading,
    text: "",
    action: noButton("secondary"),
    tone: "muted",
    size: "default",
    ...HEADING_DEFAULTS,
  },
  // The signal band is the signal colour: its button is the outline one or a link (D-137).
  resolveFields: (data, { fields }) => {
    if (data.props.tone !== "signal") return fields;
    const action = fields.action as ObjectField;
    return {
      ...fields,
      action: {
        ...action,
        objectFields: {
          ...action.objectFields,
          style: buttonStyleField("secondary", ["secondary", "link"]),
        },
      },
    } as typeof fields;
  },
  render: ({ heading, text, action, tone, size, placement, ...props }) => (
    <BannerView
      heading={heading}
      text={text}
      action={previewAction(action)}
      tone={tone}
      size={size}
      headingStyle={headingOptions(props)}
      placement={placement}
    />
  ),
};
