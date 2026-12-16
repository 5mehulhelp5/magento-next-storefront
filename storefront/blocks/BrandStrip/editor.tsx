"use client";

import type { ComponentConfig } from "@puckeditor/core";

import type { BrandStripProps } from "@/blocks/BrandStrip/schema";
import { BrandStripView } from "@/blocks/BrandStrip/view";
import { editorMetadata } from "@/blocks/shared/preview.editor";
import type { Placed } from "@/blocks/shared/placement.editor";
import { en } from "@/messages/en";
import { headingOptions } from "@/blocks/shared/options";
import { HEADING_DEFAULTS, HEADING_FIELDS } from "@/blocks/shared/options.editor";

const m = en.blocks.brandStrip;

/** The BrandStrip on the canvas: the store's brands, which the editor page passes as metadata. */
export const brandStripEditor: ComponentConfig<Placed<Omit<BrandStripProps, "id">>> = {
  label: m.label,
  fields: {
    heading: { type: "text", label: en.blocks.fields.heading },
    headingLevel: HEADING_FIELDS.headingLevel,
  },
  defaultProps: { heading: m.defaultHeading, headingLevel: HEADING_DEFAULTS.headingLevel },
  render: ({ puck, heading, placement, ...props }) => {
    const { brands } = editorMetadata(puck);
    if (brands.length === 0) {
      return (
        <p
          data-editor-empty=""
          className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground"
        >
          {m.empty}
        </p>
      );
    }
    return (
      <BrandStripView
        placement={placement}
        heading={heading.trim()}
        brands={brands}
        headingLevel={headingOptions(props).level}
        labels={{ list: m.list }}
      />
    );
  },
};
