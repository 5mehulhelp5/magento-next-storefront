import { SearchForm } from "@/components/search/search-form";
import { Hole } from "@/components/shell/hole";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { readInlineNavigation } from "@/components/shell/inline-navigation";
import { STATUS_HEADING, STATUS_MAIN, STATUS_SECTION } from "@/components/shell/status-frame";
import { getNavigation } from "@/lib/catalog/server";
import type { NavCategory } from "@/lib/catalog/types";
import { translator } from "@/lib/i18n/messages";
import type { Translate } from "@/lib/i18n/messages";
import type { StoreContext } from "@/lib/store/request";
import { storeLocale } from "@/lib/store/root";

// The 404 page's body (canvas "404 · desktop" and "404 · mobile", #232), rendered only by
// app/global-not-found.tsx, which always answers 404: the status figure, a search box and the menu's
// top categories. The categories are the cached menu the header and footer read, rendered in place
// (`readInlineNavigation`, #585), so the page adds no Magento request and the shell paints them; after
// a failed read they fall back to a hole over `getNavigation`. The route boundaries render the
// lighter not-found-message.tsx. The `main` region is drawn to the 404 board and checked against it
// (design/manifest.ts, spec 11; DS-5): the page gutter, the 640 px column, the board's chips.

/** How many chips stand for the menu's top categories while it is read (their count is unknown). */
export const TOP_CATEGORY_PLACEHOLDERS = 4;

/**
 * The menu's top categories as small outline buttons (the canvas's chips). `categories` null: the
 * hole's placeholder while the menu is read (D-113), one row of chips of placeholder text.
 */
export function TopCategoryLinks({
  categories,
  label,
}: {
  categories: readonly NavCategory[] | null;
  /** The landmark's name, or the id of the visible text that names it (`aria-labelledby`). */
  label: string | { labelledBy: string };
}) {
  if (categories?.length === 0) return null;
  return (
    <nav
      {...(typeof label === "string"
        ? { "aria-label": label }
        : { "aria-labelledby": label.labelledBy })}
      aria-busy={categories ? undefined : true}
      data-slot="top-categories"
    >
      <ul aria-hidden={categories ? undefined : true} className="flex flex-wrap gap-2">
        {categories
          ? categories.map((category) => (
              <li key={category.uid} className="min-w-0">
                <Link
                  href={category.path}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {category.name}
                </Link>
              </li>
            ))
          : Array.from({ length: TOP_CATEGORY_PLACEHOLDERS }, (_, index) => (
              <li key={index} className="min-w-0">
                <span className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <Placeholder chars={6} />
                </span>
              </li>
            ))}
      </ul>
    </nav>
  );
}

async function TopCategories({ store, t }: { store: StoreContext; t: Translate }) {
  return (
    <TopCategoryLinks categories={await getNavigation(store)} label={t("notFound.categories")} />
  );
}

export async function NotFoundView({ store }: { store: StoreContext }) {
  const [locale, known] = await Promise.all([storeLocale(store), readInlineNavigation(store)]);
  const t = translator(locale);
  return (
    <main data-template="not-found" className={STATUS_MAIN}>
      <section className={STATUS_SECTION}>
        <p className="figure text-sm text-muted-foreground">{t("notFound.status")}</p>
        <h1 className={STATUS_HEADING}>{t("notFound.title")}</h1>
        <p className="text-base">{t("notFound.body")}</p>
        <SearchForm variant="notFound" />
        {/* In place, so the shell paints the chips the page settles on: names that wrap to a second
            row on a phone move nothing (#585). After a failed read, the hole, as before. */}
        {known ? (
          <TopCategoryLinks categories={known} label={t("notFound.categories")} />
        ) : (
          <Hole fallback={<TopCategoryLinks categories={null} label={t("notFound.categories")} />}>
            <TopCategories store={store} t={t} />
          </Hole>
        )}
      </section>
    </main>
  );
}
