import { buttonVariants } from "@/components/ui/button-variants";
import { translator } from "@/lib/i18n/messages";

/**
 * What follows the header: the skip link's target. The underscore keeps it apart from the anchors of
 * CMS headings (`headingAnchor`, D-108), which never hold one: a heading "Content" is `content`.
 */
export const CONTENT_ID = "page_content";

/**
 * "Skip to content" (#82): the page's first stop for the keyboard, past the announcement and the
 * menu. Hidden until it has the focus; then the design system's outline button over the header.
 */
export function SkipLink({ locale }: { locale: string }) {
  return (
    <a
      href={`#${CONTENT_ID}`}
      data-slot="skip-link"
      className={buttonVariants({
        variant: "outline",
        className: "not-focus:sr-only focus:fixed focus:top-2 focus:left-4 focus:z-50",
      })}
    >
      {translator(locale)("header.skip")}
    </a>
  );
}
