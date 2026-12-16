import { z } from "zod";

// A top-level block's width and space on a page (#330, D-133; spec 04, section 4.4): choices from the
// design system, never free values. No React or Puck here: the registry, the server config, the
// editor config and the views all use it.

/** The widths an editor can choose: `bleed` only for a block whose content can bleed. */
export const BLOCK_WIDTHS = ["contained", "full", "bleed"] as const;
/** The space above or below a block, in steps of the spacing scale (spec 07). */
export const BLOCK_SPACES = ["none", "s", "m", "l"] as const;
/** The stored default: what the page draws for the block's type, the look before #330. */
export const PAGE_DEFAULT = "auto";

export type BlockWidth = (typeof BLOCK_WIDTHS)[number];
export type BlockSpace = (typeof BLOCK_SPACES)[number];
export type StoredWidth = BlockWidth | typeof PAGE_DEFAULT;
export type StoredSpace = BlockSpace | typeof PAGE_DEFAULT;

/** The page a tree is drawn on: the full-width home page, or a CMS page. Anywhere else, none. */
export type PageKind = "home" | "page";

/** The stored props every block has (the registry adds them to each block's schema). */
export type PlacementProps = {
  readonly width: StoredWidth;
  readonly spaceAbove: StoredSpace;
  readonly spaceBelow: StoredSpace;
};

export const PLACEMENT_KEYS = ["width", "spaceAbove", "spaceBelow"] as const;

/** Blocks whose content can go edge to edge: a Hero's image, a Banner's colour, an image, a video. */
const BLEEDS: ReadonlySet<string> = new Set(["Hero", "Banner", "Image", "Video"]);

/**
 * Blocks that draw their own content column inside a full-width band (`BLOCK_COLUMN` with the
 * `band` variant), such as CategoryTiles, whose grid keeps to the column inside a band that spans
 * the window. On the home page they are full width by default (D-108).
 */
const BANDS: ReadonlySet<string> = new Set([
  "Hero",
  "UspBar",
  "CategoryTiles",
  "BrandStrip",
  "ProductCarousel",
  "Banner",
  "MediaText",
]);

/**
 * Blocks with no section space on the home page by default: the bands that sit flush against their
 * neighbours, and the blocks whose root is a box of its own (a bordered notice, the "On this page"
 * box, a video's frame), whose own padding won over the section space before #330 (D-133).
 */
const FLUSH: ReadonlySet<string> = new Set([
  "Hero",
  "UspBar",
  "Banner",
  "Notice",
  "LinkList",
  "Video",
]);

export function canBleed(type: string): boolean {
  return BLEEDS.has(type);
}

/** The Zod shape of the three props for a block type, each defaulting to the page's default. */
export function placementShape(type: string) {
  const widths = canBleed(type) ? BLOCK_WIDTHS : (["contained", "full"] as const);
  return {
    width: z.enum([PAGE_DEFAULT, ...widths]).default(PAGE_DEFAULT),
    spaceAbove: z.enum([PAGE_DEFAULT, ...BLOCK_SPACES]).default(PAGE_DEFAULT),
    spaceBelow: z.enum([PAGE_DEFAULT, ...BLOCK_SPACES]).default(PAGE_DEFAULT),
  };
}

/** A block's width and space as drawn, with the classes of its root element. */
export type BlockPlacement = {
  readonly width: BlockWidth;
  readonly above: BlockSpace;
  readonly below: BlockSpace;
  /** Classes for the block's root: they act only on a top-level block of a full-width page (`top`). */
  readonly className: string;
};

// Literal class names, so Tailwind sees each one. The section space `m` is the boards' `pad-section`.
const ABOVE: Readonly<Record<BlockSpace, string>> = {
  none: "",
  s: "top:pt-4",
  m: "top:pt-8 md:top:pt-12",
  l: "top:pt-12 md:top:pt-16",
};
const BELOW: Readonly<Record<BlockSpace, string>> = {
  none: "",
  s: "top:pb-4",
  m: "top:pb-8 md:top:pb-12",
  l: "top:pb-12 md:top:pb-16",
};

/**
 * What the page draws for a block whose props say `auto` (the look before #330, D-108): on the home
 * page a band spans the window and every other block keeps to the column, the flush bands with no
 * space and the rest with a section's; on a CMS page every block keeps to the column with no space of
 * its own (the page sets its blocks 32 px apart, the CmsPage boards).
 */
function pageDefault(
  type: string,
  page: PageKind | undefined,
): { width: BlockWidth; space: BlockSpace } {
  if (page !== "home") return { width: "contained", space: "none" };
  return {
    width: BANDS.has(type) ? "full" : "contained",
    space: FLUSH.has(type) ? "none" : "m",
  };
}

/**
 * The width and space a block is drawn with, from its stored props and the page it is on. Off a
 * full-width page (`page` undefined: a category's, a product's or a slot's block, or a block inside
 * Columns, which `readTree` gives the default), the stored choices do not apply: the block keeps to
 * its box, its image sized for it.
 */
export function resolvePlacement(
  type: string,
  props: object,
  page: PageKind | undefined,
): BlockPlacement {
  const fallback = pageDefault(type, page);
  const own = page === undefined ? {} : props;
  const {
    width: stored,
    spaceAbove,
    spaceBelow,
  } = own as Partial<Record<(typeof PLACEMENT_KEYS)[number], unknown>>;
  const width: BlockWidth =
    stored === "contained" || stored === "full" || (stored === "bleed" && canBleed(type))
      ? stored
      : fallback.width;
  const space = (value: unknown): BlockSpace =>
    (BLOCK_SPACES as readonly unknown[]).includes(value) ? (value as BlockSpace) : fallback.space;
  const above = space(spaceAbove);
  const below = space(spaceBelow);
  // Contained: the block's box in the page column (margins, so a block keeps its own maximum width
  // from the column's start). Full: a band draws its column itself; any other block pads its content
  // into the column, so a background (#331) can span the window. Bleed: edge to edge.
  const inline =
    width === "contained"
      ? "top:page-inset"
      : width === "full" && !BANDS.has(type)
        ? "top:page-pad"
        : "";
  return {
    width,
    above,
    below,
    className: [inline, ABOVE[above], BELOW[below]].filter(Boolean).join(" "),
  };
}

/** The page kind `CmsContent` passed in Puck's metadata (`page`), if any. */
export function pageKindOf(metadata: unknown): PageKind | undefined {
  const page = (metadata as { page?: unknown } | undefined)?.page;
  return page === "home" || page === "page" ? page : undefined;
}
