import { cva } from "class-variance-authority";

// The one definition of the shop's button styles (#347): the design system's `nl-btn` (its README
// and bundle.css) as the boards draw it. A 1 px edge, `radius-md`, weight 500, colour transitions
// only, `accent` on hover of the quiet variants, the vermilion action shifting 10 % toward
// `foreground`.
//
// The variants are `cva`'s, as every primitive's are (D-120). `cva` joins its parts with `clsx` and
// merges nothing, and no two parts set the same property, so the result needs no tailwind-merge:
// the error boundaries, the not-found boundary and `Hole`'s region error use `buttonVariants()` on
// their own `<button>` and `<a>`, and a `cn()` there would put tailwind-merge into their chunk
// group a second time (spec 07 sections 4 and 7, DS-10). `Button` (`components/ui/button.tsx`)
// wraps the same classes in Base UI's button and merges a caller's `className` with `cn()`. The
// base sets the layout, the variant the colours, the edge colour, the weight and the alignment, the
// size the box, the text and the default icon size, and a compound variant the padding at the sides.

const BASE =
  "group/button inline-flex max-w-full shrink-0 items-center justify-center rounded-md border wrap-label transition-[color,background-color,border-color] outline-none focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0";

/** Weight 500, centred: every variant but the filter chip. */
const ACTION = "font-medium text-center";

/** `accent` on hover, as the outline, secondary and ghost buttons take it. */
const ACCENT_HOVER = "not-disabled:hover:bg-accent not-disabled:hover:text-accent-foreground";

const VARIANTS = {
  /** `nl-btn--default`: the one vermilion action of a view (spec 07 section 4, rule 6). */
  default: `${ACTION} border-transparent bg-primary text-primary-foreground not-disabled:hover:bg-[color-mix(in_oklab,var(--primary)_90%,var(--foreground))]`,
  /** `nl-btn--outline`: an `input` edge on the background. */
  outline: `${ACTION} border-input bg-background text-foreground ${ACCENT_HOVER}`,
  /** `nl-btn--secondary`. */
  secondary: `${ACTION} border-transparent bg-secondary text-secondary-foreground ${ACCENT_HOVER}`,
  /** `nl-btn--ghost`: no edge, `foreground` text. */
  ghost: `${ACTION} border-transparent text-foreground ${ACCENT_HOVER}`,
  /** A 10 % `destructive` tint of the page with `destructive` text, 15 % on hover (spec 07 section 4). */
  destructive: `${ACTION} border-transparent bg-[color-mix(in_oklab,var(--destructive)_10%,var(--background))] text-destructive not-disabled:hover:bg-[color-mix(in_oklab,var(--destructive)_15%,var(--background))]`,
  /** `nl-btn--link`: underlined `foreground` 3 px below, with no padding at the sides. */
  link: `${ACTION} border-transparent text-foreground underline underline-offset-3 not-disabled:hover:decoration-2`,
  /** The current page of a pagination: selection is ink (D-084). */
  current: `${ACTION} border-foreground bg-foreground text-background`,
  /**
   * The design system's FilterChip (`nl-btn--outline nl-filter-chip`): an applied, removable
   * filter, the outline button at weight 400 with its label start-aligned.
   */
  filter: `font-normal text-left border-input bg-background text-foreground ${ACCENT_HOVER}`,
} as const;

/** A 16 px icon unless the icon names its own size (the design system's `Icon`). */
const ICON = "[&_svg:not([class*='size-'])]:size-4";
const ICON_SMALL = "[&_svg:not([class*='size-'])]:size-3";

/** Each size's box, text and icon. */
const SIZES = {
  /** 36 px, 14 px text, 8 px between icon and label. */
  default: `min-h-9 gap-2 py-1.5 text-sm ${ICON}`,
  /** `nl-btn--size-sm`: 32 px, 13 px text on an 18 px line, 6 px between icon and label. */
  sm: `min-h-8 gap-1.5 py-[5px] text-[13px] leading-[18px] ${ICON}`,
  /** `nl-btn--size-lg`: 44 px, 16 px text on a 22 px line, 20 px across. */
  lg: `min-h-11 gap-2 py-2.5 text-base leading-[22px] ${ICON}`,
  /** 24 px, 12 px text: dense editor rows only. */
  xs: `min-h-6 gap-1 py-0.5 text-xs ${ICON_SMALL}`,
  /** `nl-btn--size-icon`: a 36 px square. An icon-only button needs an `aria-label`. */
  icon: `size-9 gap-2 text-sm ${ICON}`,
  /** `nl-btn--size-icon-sm`: a 28 px square. */
  "icon-sm": `size-7 gap-2 text-sm ${ICON}`,
  /** A 24 px square: dense editor rows only. */
  "icon-xs": `size-6 gap-1 text-xs ${ICON_SMALL}`,
  /** A 44 px square, the touch target of `lg`. */
  "icon-lg": `size-11 gap-2 text-base ${ICON}`,
} as const;

/** The padding at the sides of the sizes that are not squares. */
const SIDES = { default: "px-3.5", sm: "px-2.5", lg: "px-5", xs: "px-2" } as const;

/**
 * `busy`: a submit that is sending (an account form's, #555, D-195). The button stays disabled, so
 * it cannot be sent twice, but keeps its colour and shows the pointer as waiting, with a spinner and
 * words from the caller. It overrides the base's dimming by specificity (`:disabled[aria-busy]`
 * beats `:disabled`), not by order, so the joined classes need no merge; it applies only while the
 * button carries `aria-busy="true"`.
 */
const BUSY = { true: "aria-busy:disabled:cursor-progress aria-busy:disabled:opacity-100" } as const;

export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

/** No `null`: `cva` would drop the variant's classes for it, and the default is meant. */
export type ButtonVariantProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  busy?: boolean;
};

/** `nl-btn--link` has no padding at the sides (`padding-inline: 0`): every other variant takes it. */
const PADDED = (Object.keys(VARIANTS) as ButtonVariant[]).filter((variant) => variant !== "link");

const variants = cva(BASE, {
  variants: { variant: VARIANTS, size: SIZES, busy: BUSY },
  defaultVariants: { variant: "default", size: "default" },
  compoundVariants: (Object.keys(SIDES) as (keyof typeof SIDES)[]).map((size) => ({
    variant: PADDED,
    size,
    class: SIDES[size],
  })),
});

/**
 * The classes of a button (or of a link drawn as one). `className` is appended as it is, so in a
 * light module it must not set what the button already sets; anywhere else, use `Button`, or
 * `cn(buttonVariants(…), className)` to override a part.
 */
export function buttonVariants({
  variant,
  size,
  busy,
  className,
}: ButtonVariantProps & { className?: string } = {}): string {
  return variants({ variant, size, busy: busy || undefined, className });
}

export const BUTTON_VARIANTS = Object.keys(VARIANTS) as ButtonVariant[];
export const BUTTON_SIZES = Object.keys(SIZES) as ButtonSize[];
