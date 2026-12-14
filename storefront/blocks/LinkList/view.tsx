import { cn } from "cn";

import type { ResolvedAction } from "@/blocks/shared/action-link";
import { boxPlacement } from "@/blocks/shared/box-placement";
import { surface } from "@/blocks/shared/options";
import type { Background } from "@/blocks/shared/options";
import type { BlockPlacement } from "@/blocks/shared/placement";
import { Link } from "@/components/ui/link";

/** A link of a list, as the footer draws it: muted, ink and underlined on hover. */
export const LIST_LINK =
  "wrap-label text-muted-foreground transition-colors outline-none hover:text-foreground hover:underline focus-visible:focus-ring";

/**
 * A link of the box: underlined, in the text colour (the boards' `wf-link`). Not
 * `textLinkVariants()`: it has no 2 px hover line; that line is the primitive's own, and no board
 * draws it (#537).
 */
const BOX_LINK =
  "wrap-label text-foreground underline underline-offset-3 outline-none focus-visible:focus-ring";

/**
 * A list's links as a named navigation region. `column`: its heading over the links, as the footer
 * draws its columns. `box`: on a page, the links in a row in a dashed box, its heading naming the
 * region only (the CmsPage boards' "On this page", D-108); a link to "#…" goes to a heading of the
 * page. `background` colours the box (#331, D-137); a column is the shop's chrome and has none.
 */
export function LinkListView({
  heading,
  links,
  variant = "column",
  background = "default",
  placement,
}: {
  heading: string;
  links: readonly ResolvedAction[];
  variant?: "column" | "box";
  background?: Background;
  placement?: BlockPlacement;
}) {
  if (links.length === 0) return null;
  if (variant === "box") {
    const fill = surface(background, { box: true });
    return boxPlacement("link-list", placement, ({ className, ...root }) => (
      <nav
        {...root}
        data-surface={fill["data-surface"]}
        aria-label={heading || undefined}
        className={cn(
          className,
          fill.className,
          "flex flex-wrap gap-x-5 gap-y-2 rounded-lg border border-dashed border-input px-4 py-3",
        )}
      >
        {/* The list keeps its semantics; its box is the nav's, so the links wrap as one row. */}
        {/* oxlint-disable-next-line jsx-a11y/no-redundant-roles -- `display: contents` and no list style drop the implicit role in Safari */}
        <ul role="list" className="contents">
          {links.map((link, index) => (
            <li key={index} className="contents">
              <Link href={link.href} className={BOX_LINK}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    ));
  }
  return (
    <nav
      data-block="link-list"
      data-width={placement?.width}
      aria-label={heading || undefined}
      className={cn(placement?.className, "flex min-w-0 flex-col gap-3")}
    >
      {heading ? <h2 className="heading text-base">{heading}</h2> : null}
      <ul className="flex flex-col gap-2">
        {links.map((link, index) => (
          <li key={index} className="min-w-0">
            <Link href={link.href} className={LIST_LINK}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
