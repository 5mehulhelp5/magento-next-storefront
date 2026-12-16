import { BreadcrumbTrail } from "@/components/ui/breadcrumb";
import type { CategoryListing } from "@/lib/catalog/types";
import { SanitizedHtml } from "@/lib/html/sanitized-html";
import type { Translate } from "@/lib/i18n/messages";

/**
 * A category's breadcrumbs (from "Home", D-101), then its name and description (spec 03, section 1: category content),
 * as the Category boards draw them: the trail and the header are items of the page's column, 20 px
 * apart; the name is the page heading (32 px on phones, 44 px from `md`).
 */
export function CategoryHeader({ category, t }: { category: CategoryListing; t: Translate }) {
  return (
    <>
      <BreadcrumbTrail
        label={t("category.breadcrumb")}
        home={t("header.home")}
        crumbs={category.breadcrumbs.map((crumb) => ({
          key: crumb.uid,
          name: crumb.name,
          path: crumb.path,
        }))}
        current={category.name}
      />
      <header className="flex flex-col gap-2" data-slot="category-header">
        <h1 className="heading text-2xl wrap-label md:text-3xl">{category.name}</h1>
        <SanitizedHtml html={category.description} className="max-w-prose text-muted-foreground" />
      </header>
    </>
  );
}
