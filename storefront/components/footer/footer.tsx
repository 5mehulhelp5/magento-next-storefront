import { LinkListView } from "@/blocks/LinkList/view";
import { Hole } from "@/components/shell/hole";
import { Wordmark } from "@/components/shell/wordmark";
import { Link } from "@/components/ui/link";
import { Placeholder, placeholderWidth } from "@/components/ui/placeholder";
import type { NavCategory } from "@/lib/catalog/types";
import type { FooterColumn } from "@/lib/cms/slots";
import { translator } from "@/lib/i18n/messages";
import type { StoreChrome } from "@/lib/store/root";

async function FooterCategories({ navigation }: { navigation: Promise<NavCategory[]> }) {
  return <FooterCategoryList categories={await navigation} />;
}

/** How many lines stand for the menu's top categories while it is read (their count is unknown). */
export const FOOTER_CATEGORY_PLACEHOLDERS = 5;

/** The menu's top categories as the column's links; `categories` null while the menu is read. */
export function FooterCategoryList({ categories }: { categories: readonly NavCategory[] | null }) {
  return (
    // The placeholder's lines are hidden: a list would announce a count the page does not know.
    <ul aria-hidden={categories ? undefined : true} className="flex flex-col gap-2">
      {categories
        ? categories.map((category) => (
            <li key={category.uid} className="min-w-0">
              <Link
                href={category.path}
                className="text-muted-foreground wrap-label transition-colors outline-none hover:text-foreground hover:underline focus-visible:focus-ring"
              >
                {category.name}
              </Link>
            </li>
          ))
        : Array.from({ length: FOOTER_CATEGORY_PLACEHOLDERS }, (_, index) => (
            <li key={index} className="min-w-0">
              <Placeholder chars={placeholderWidth(index)} />
            </li>
          ))}
    </ul>
  );
}

/**
 * The columns of the CMS block `storefront-footer` (spec 04, section 2): one per link list, as grid
 * items beside the shop's own column. Rendered in place, with no boundary: the read is cached and
 * never rejects, so the columns are part of the static shell and their arrival moves nothing (#571).
 */
async function FooterCmsColumns({ columns }: { columns: Promise<FooterColumn[]> }) {
  return (await columns).map((column, index) => (
    <LinkListView key={index} heading={column.heading} links={column.links} />
  ));
}

/**
 * The shop's footer ("Shell · footer", spec 11, DS-6): the page frame's gutter, 48 px above and
 * 32 px below, the link columns on four columns (two on phones), a hairline and the shop's name as
 * the wordmark (spec 07, section 3.1). The first column is the menu's top categories; the others are
 * the CMS block `storefront-footer` (spec 04, section 2). Both are rendered in place, so the static
 * shell paints the footer the page settles on (#571). A failed read of the menu shows the column's
 * error box, as the hole it falls back to does. A failed read of the block leaves out its
 * columns, with no error box, and keeps the shop's own (rule 21; spec 04 section 4.6): `columns`
 * never rejects.
 */
export async function Footer({
  navigation,
  categories,
  columns,
  chrome,
}: {
  navigation: Promise<NavCategory[]>;
  /** The menu read in place (`getInlineNavigation`); null when that read failed. Never rejects. */
  categories: Promise<NavCategory[] | null>;
  columns: Promise<FooterColumn[]>;
  chrome: StoreChrome;
}) {
  const t = translator(chrome.locale);
  const known = await categories;
  return (
    <footer className="mt-auto border-t bg-background" data-slot="footer">
      <div className="mx-auto flex max-w-360 flex-col gap-8 px-4 pt-12 pb-8 md:px-8">
        <div
          className="grid grid-cols-2 gap-x-6 gap-y-8 *:min-w-0 md:grid-cols-4"
          data-slot="footer-columns"
        >
          <nav aria-label={t("footer.categories")} className="flex flex-col gap-3">
            <h2 className="heading text-base">{t("footer.categories")}</h2>
            {/* In place, so the shell paints the list it settles on (#571); after a failed read, the
                hole, whose error box replaces the list (rule 21). */}
            {known ? (
              <FooterCategoryList categories={known} />
            ) : (
              <Hole fallback={<FooterCategoryList categories={null} />}>
                <FooterCategories navigation={navigation} />
              </Hole>
            )}
          </nav>
          <FooterCmsColumns columns={columns} />
        </div>
        <hr />
        {chrome.name && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <Wordmark wrap>{chrome.name}</Wordmark>
          </div>
        )}
      </div>
    </footer>
  );
}
