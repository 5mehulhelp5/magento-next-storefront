import { cva } from "class-variance-authority";

// The boards' text link (`wf-link`, #397): an underlined text action, 3 px below the text, in the
// text's own colour, its line thickening to 2 px on hover. No board draws a hover; the owner chose
// this one for every text link (#537). Links, buttons and inline actions that read as a word in the
// text take it: the account views' links, the menu drawer's account links, the full cart line's
// Remove and "change options", the product page's "Contact us", the cart drawer's "View cart", the
// empty cart's "Sign in", the listing's "Clear all" and "Show N more", the product blocks' "View
// all" and the link list's box links (#537). The downloadable product's sample link is another look
// (muted, `foreground` on hover) and says so beside it; the menu's and the Promo block's promotion
// links are not on it yet (#600).
//
// Its own `cva`, not a Button variant: Button's base sets a box (`inline-flex`, a minimum height, a
// 1 px edge, `radius-md`), weight 500 and centred text, which the text link has none of, and a
// variant cannot take a base's parts away without tailwind-merge (`button-variants.ts`). Like it,
// the module imports only `cva` and no two parts set one property, so the classes join as they are
// and a light module (the menu drawer every shop route loads) can use them. The colour is the
// text's own: the boards draw it in `foreground` on `foreground` text, and the address's Delete
// (`text-destructive`) and the order number (`figure font-medium`) add theirs through `className`.

/** The pointer and the hover's 2 px line only while it can be pressed; disabled, it only dims. */
const BASE =
  "underline underline-offset-3 outline-none not-disabled:not-aria-disabled:cursor-pointer not-disabled:not-aria-disabled:hover:decoration-2 focus-visible:focus-ring disabled:opacity-50 aria-disabled:opacity-50";

const SIZES = {
  /** The surrounding text's size and line. */
  default: "",
  /** The boards' `font-size: 13px`, on the surrounding line (the cart line, the account rows). */
  sm: "text-[13px]",
} as const;

export type TextLinkSize = keyof typeof SIZES;

const variants = cva(BASE, {
  variants: { size: SIZES },
  defaultVariants: { size: "default" },
});

/**
 * The classes of a text link. `className` is appended as it is, so it must not set what the link
 * already sets (its size, underline or focus ring); a colour, a weight or a margin is the caller's.
 */
export function textLinkVariants({
  size,
  className,
}: { size?: TextLinkSize; className?: string } = {}): string {
  return variants({ size, className });
}

export const TEXT_LINK_SIZES = Object.keys(SIZES) as TextLinkSize[];
