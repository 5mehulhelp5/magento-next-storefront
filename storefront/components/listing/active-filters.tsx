import { XIcon } from "lucide-react";

import { filterLabel } from "@/components/listing/facet-label";
import { ListingLink } from "@/components/listing/listing-link";
import { buttonVariants } from "@/components/ui/button-variants";
import { buildListingUrl, clearFilters, removeFilter } from "@/lib/catalog/listing-url";
import type { Facet, ListingParams } from "@/lib/catalog/types";
import type { MoneyFormat } from "@/lib/format/money";
import type { Translate } from "@/lib/i18n/messages";

/**
 * The active filters as chips (spec 02, section 4), rendered by the page from its own parameters,
 * so they are right in the server HTML: each chip names the facet and the value ("Colour: Black")
 * and is a link to the same listing without that value, keeping the other filters and the sort.
 * Labels come from `facets` (the response's, then the default listing's). Drawn as the design
 * system's FilterChip, the facet's name muted, in a group named "Active filters", then "Clear all".
 */
export function ActiveFilters({
  path,
  params,
  facets,
  money,
  t,
  query,
}: {
  path: string;
  params: ListingParams;
  facets: readonly Facet[];
  money: MoneyFormat;
  t: Translate;
  query?: Readonly<Record<string, string>>;
}) {
  const chips = Object.entries(params.filters).flatMap(([code, values]) =>
    values.map((value) => ({ code, value })),
  );
  if (chips.length === 0) return null;
  return (
    <div
      role="group"
      aria-label={t("listing.activeFilters")}
      data-slot="active-filters"
      className="flex flex-wrap items-center gap-2"
    >
      {chips.map(({ code, value }) => {
        const facet = facets.find((entry) => entry.code === code)?.label ?? code;
        const shown = filterLabel(code, value, facets, money, t);
        const label = t("listing.filterChip", { facet, value: shown });
        return (
          <ListingLink
            key={`${code}:${value}`}
            href={buildListingUrl(path, removeFilter(params, code, value), query)}
            aria-label={t("listing.removeFilter", { filter: label })}
            data-slot="filter-chip"
            data-filter={code}
            data-value={value}
            className={buttonVariants({ variant: "filter", size: "sm" })}
          >
            <span className="wrap-label">
              <span className="text-muted-foreground">
                {t("listing.filterChipName", { facet })}
              </span>{" "}
              {shown}
            </span>
            <XIcon aria-hidden="true" className="size-3.5" />
          </ListingLink>
        );
      })}
      {/* Not `textLinkVariants({ size: "sm" })`: the boards' 13 px text link with no
          2 px hover line: that line is the primitive's own, and no board draws it (#537). */}
      <ListingLink
        href={buildListingUrl(path, clearFilters(params), query)}
        data-slot="filter-chips-clear"
        className="text-[13px] leading-5 underline underline-offset-3 outline-none focus-visible:focus-ring"
      >
        {t("listing.clearFilters")}
      </ListingLink>
    </div>
  );
}

/**
 * The active filters' row kept free while the chips are read (#577): one row of chips' height,
 * drawing nothing, so the chips arrive without moving what is below. The owner chose to reserve the
 * row's space on filtered pages only; a row of chips that wraps on a phone still grows below it.
 */
export function ActiveFiltersSpace() {
  return <div aria-hidden="true" data-slot="active-filters-space" className="h-8" />;
}
