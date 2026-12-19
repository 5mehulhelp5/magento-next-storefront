import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

/**
 * `field` is the design system's `nl-label` (14 px on 20, weight 500) above a field; `choice` is
 * `nl-check`, the label a checkbox or radio sits in: the control 8 px before its text at weight
 * 400, 2 px down so the 16 px box centres on the first 20 px line; `switch` is the text beside a
 * Switch (`nl-switch-label`); `card` a radio's card. `sm` is the editor's dense 12 px.
 */
const labelVariants = cva(
  "flex select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
  {
    variants: {
      variant: {
        field: "items-center font-medium",
        choice:
          "relative max-w-full cursor-pointer items-start gap-2 font-normal has-disabled:cursor-not-allowed has-disabled:opacity-50",
        /**
         * A choice drawn as a card (the checkout's saved addresses): the radio 12 px before its
         * text, 12 px inside a rounded `input` edge that turns 2 px of ink when chosen.
         */
        card: "relative cursor-pointer items-start gap-3 rounded-lg border border-input p-3 font-normal has-checked:border-2 has-checked:border-foreground has-disabled:cursor-not-allowed has-disabled:opacity-50",
        /** A method's card (the checkout's delivery methods): the `card`, 14 px inside. */
        option:
          "relative cursor-pointer items-start gap-3 rounded-lg border border-input p-3.5 font-normal has-checked:border-2 has-checked:border-foreground has-disabled:cursor-not-allowed has-disabled:opacity-50",
        /** `nl-switch-label`: the switch's text beside it, weight 400. */
        switch: "min-w-0 cursor-pointer font-normal wrap-label",
      },
      size: {
        default: "text-sm leading-5",
        sm: "text-xs leading-4",
      },
    },
    defaultVariants: {
      variant: "field",
      size: "default",
    },
  },
);

function Label({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<"label"> & VariantProps<typeof labelVariants>) {
  return (
    // oxlint-disable-next-line jsx-a11y/label-has-associated-control -- the caller passes htmlFor or the control as children
    <label
      data-slot="label"
      className={cn(labelVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { Label, labelVariants };
