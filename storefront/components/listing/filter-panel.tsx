"use client";

import { cn } from "cn";
import { CheckIcon } from "lucide-react";
import { Image } from "@/components/ui/image";
import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";

import { filterLabel } from "@/components/listing/facet-label";
import { ListingLink } from "@/components/listing/listing-link";
import { useListingState } from "@/components/listing/listing-store";
import { useLocale, useTranslator } from "@/components/shell/locale-provider";
import { Placeholder, placeholderWidth } from "@/components/ui/placeholder";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import {
  Disclosure,
  DisclosureIcon,
  DisclosureState,
  DisclosureTrigger,
} from "@/components/ui/disclosure";
import {
  buildListingUrl,
  filterValue,
  isFilterActive,
  PRICE_CODE,
  priceRange,
  toggleFilter,
} from "@/lib/catalog/listing-url";
import type { Facet, FacetOption, FacetSwatch, ListingParams } from "@/lib/catalog/types";
import type { MoneyFormat } from "@/lib/format/money";
import { formatNumber } from "@/lib/format/number";

/** Facets open at first, in Magento's order; the rest start closed (spec 03, section 3.2). */
const FACETS_OPEN = 5;
/** Options a facet lists before the rest are folded behind "Show N more". */
const OPTIONS_SHOWN = 8;

/**
 * The filter panel (spec 02, section 4; spec 03, section 3.2): the facets of the listing the page
 * rendered, with their counts, read from the listing store. Each facet is a disclosure between
 * hairlines and a facet's options past the eighth fold behind "Show N more"; both are `<details>`,
 * so they open and close without the app's bundle. The first five facets start open. With the
 * bundle, a facet (or its "Show N more" list) also opens when one of its options becomes active,
 * and otherwise stays as the shopper left it: nothing closes it under their finger. The server
 * HTML (and a page without the bundle) shows the default listing's facets, without highlighting,
 * so there only the first five are open, and its links start from the default state. With `path`,
 * every option is a link that adds or removes it, built from the store's parameters.
 */
export function FilterPanel({
  money,
  path,
  query,
  className,
  variant = "panel",
  headingLevel,
}: {
  money: MoneyFormat | null;
  /** The listing's public path; without it the options are not links. */
  path?: string;
  /** Parameters every link keeps, such as the search's `q`. */
  query?: Readonly<Record<string, string>>;
  className?: string;
  /**
   * `panel`: the desktop column, facets headed by `h2`, options 8 px apart. `drawer`: inside the
   * filter drawer (whose title is the `h2`), facets headed by `h3`, options 24 px tall and 10 px
   * apart, as the boards draw each.
   */
  variant?: "panel" | "drawer";
  /**
   * The facets' heading level where the page's outline needs another: the search page's panel
   * sits under its results heading (an `h2`), so its facets are `h3`, as its board draws them.
   */
  headingLevel?: 2 | 3;
}) {
  const { facets, params } = useListingState();
  return (
    <div
      data-slot="filter-panel"
      aria-busy={money ? undefined : true}
      className={cn("flex flex-col border-t", className)}
    >
      {facets.map((facet, index) => (
        <FacetSection
          key={facet.code}
          facet={facet}
          initiallyOpen={index < FACETS_OPEN}
          params={params}
          money={money}
          path={path}
          query={query}
          variant={variant}
          headingLevel={headingLevel ?? (variant === "drawer" ? 3 : 2)}
        />
      ))}
    </div>
  );
}

/**
 * The Disclosure primitive whose open state is its own after mount: it starts as `initiallyOpen`,
 * opens when `opened` turns true, follows the shopper's toggles, and never closes by itself.
 */
function FacetDisclosure({
  initiallyOpen,
  opened,
  summary,
  lazy = false,
  children,
  ...props
}: Omit<ComponentProps<typeof Disclosure>, "open" | "onToggle" | "children"> & {
  initiallyOpen: boolean;
  opened: boolean;
  summary: ReactNode;
  /**
   * Render the content only while open (the drawer's panel, which needs the bundle anyway): fewer
   * links in the drawer when it opens, so opening it does less work (DS-7). Without it the content
   * is always there, as a page without the bundle needs (the desktop panel's server HTML).
   */
  lazy?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initiallyOpen || opened);
  const [wasOpened, setWasOpened] = useState(opened);
  // Opens when `opened` turns true, decided while rendering rather than in an effect.
  if (opened !== wasOpened) {
    setWasOpened(opened);
    if (opened) setOpen(true);
  }
  return (
    <Disclosure {...props} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      {summary}
      {(!lazy || open) && children}
    </Disclosure>
  );
}

function FacetSection({
  facet,
  initiallyOpen,
  params,
  money,
  path,
  query,
  variant,
  headingLevel,
}: {
  facet: Facet;
  initiallyOpen: boolean;
  params: ListingParams;
  money: MoneyFormat | null;
  path: string | undefined;
  query: Readonly<Record<string, string>> | undefined;
  variant: "panel" | "drawer";
  headingLevel: 2 | 3;
}) {
  const t = useTranslator();
  const locale = useLocale();
  const active = params.filters[facet.code] ?? [];
  const shown = facet.options.slice(0, OPTIONS_SHOWN);
  const rest = facet.options.slice(OPTIONS_SHOWN);
  const row = (option: FacetOption) => (
    <li key={option.value}>
      <FacetOptionRow
        facet={facet}
        option={option}
        params={params}
        money={money}
        path={path}
        query={query}
        variant={variant}
      />
    </li>
  );
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const list = cn("flex flex-col text-sm", variant === "drawer" ? "gap-2.5" : "gap-2");
  const lazy = variant === "drawer";
  return (
    <FacetDisclosure
      data-facet={facet.code}
      initiallyOpen={initiallyOpen}
      opened={active.length > 0}
      lazy={lazy}
      closed="hidden"
      className="border-b py-3.5"
      summary={
        // The 20 px heading row is the control: the next row is 10 px below, so its 24 px target
        // area meets no other (WCAG 2.5.8's spacing exception).
        <DisclosureTrigger>
          <Heading className="flex items-center justify-between text-sm font-semibold wrap-label">
            {facet.label}
            <DisclosureIcon turn="down" />
          </Heading>
        </DisclosureTrigger>
      }
    >
      <ul className={cn(list, "mt-2.5")}>{shown.map(row)}</ul>
      {rest.length > 0 && (
        <FacetDisclosure
          data-slot="facet-more"
          initiallyOpen={false}
          opened={rest.some((option) => active.includes(filterValue(facet.code, option)))}
          lazy={lazy}
          closed="hidden"
          className="mt-2.5"
          summary={
            // The disclosure's own trigger, drawn as the boards' 13 px text link (#537). Both set the
            // pointer, `outline-none` and the focus ring, to the same values: the classes repeat, and
            // neither may change one of them without the other.
            <DisclosureTrigger className={textLinkVariants({ size: "sm" })}>
              <DisclosureState when="closed">
                {t("listing.facetMore", { count: formatNumber(rest.length, locale) })}
              </DisclosureState>
              <DisclosureState when="open">{t("listing.facetLess")}</DisclosureState>
            </DisclosureTrigger>
          }
        >
          <ul className={cn(list, "mt-2.5")}>{rest.map(row)}</ul>
        </FacetDisclosure>
      )}
    </FacetDisclosure>
  );
}

function FacetOptionRow({
  facet,
  option,
  params,
  money,
  path,
  query,
  variant,
}: {
  facet: Facet;
  option: FacetOption;
  params: ListingParams;
  money: MoneyFormat | null;
  path: string | undefined;
  query: Readonly<Record<string, string>> | undefined;
  variant: "panel" | "drawer";
}) {
  const locale = useLocale();
  const t = useTranslator();
  const value = filterValue(facet.code, option);
  // A price option is labelled by its range in the store's currency, the rest by Magento's label.
  // Without the store config (its hole is still read) a price range is a placeholder (D-113).
  const label =
    facet.code === PRICE_CODE && priceRange(value) ? (
      money ? (
        filterLabel(facet.code, value, [], money, t)
      ) : (
        <Placeholder chars={15} />
      )
    ) : (
      option.label
    );
  // The design system's checkbox row (`nl-check`): a 16 px box, then the label and its count.
  const text = (
    <span className="flex min-w-0 flex-1 justify-between gap-2">
      <span className="inline-flex items-center gap-2 wrap-label">
        <OptionSwatch swatch={option.swatch} />
        {label}
      </span>
      <data value={option.count} className="figure text-[12px] leading-5 text-muted-foreground">
        {formatNumber(option.count, locale)}
      </data>
    </span>
  );
  if (path === undefined) {
    return <span className="flex">{text}</span>;
  }
  const active = isFilterActive(params, facet.code, value);
  return (
    <ListingLink
      href={buildListingUrl(path, toggleFilter(params, facet.code, value), query)}
      aria-current={active ? "true" : undefined}
      data-active={active ? "" : undefined}
      data-slot="filter-option"
      prefetch={variant === "drawer" ? "hover" : "shell"}
      className={cn(
        "group/option flex items-start gap-2 outline-none focus-visible:focus-ring",
        variant === "drawer" && "min-h-6",
      )}
    >
      <span
        aria-hidden="true"
        className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-sm border border-input bg-background text-background group-data-active/option:border-foreground group-data-active/option:bg-foreground"
      >
        <CheckIcon className="hidden size-3 group-data-active/option:block" />
      </span>
      {text}
    </ListingLink>
  );
}

/** A colour option's swatch beside its name (D-091): a dot of its colour, or of its image. */
function OptionSwatch({ swatch }: { swatch: FacetSwatch | null | undefined }) {
  if (swatch?.color) {
    return (
      <span
        aria-hidden="true"
        data-slot="facet-swatch"
        className="size-3.5 shrink-0 rounded-[9999px] border border-input"
        style={{ backgroundColor: swatch.color }}
      />
    );
  }
  if (swatch?.image) {
    return (
      <Image
        src={swatch.image}
        alt=""
        width={14}
        height={14}
        data-slot="facet-swatch"
        className="size-3.5 shrink-0 rounded-[9999px] border border-input object-cover"
      />
    );
  }
  return null;
}

/** How many facets and options stand for a listing's facets while they are unknown (D-123). */
const PLACEHOLDER_FACETS = 3;
const PLACEHOLDER_OPTIONS = 4;

/**
 * The panel while its facets are not known (a search before it has run, a category never
 * rendered): facets of the panel's own rows, headings and option labels as placeholders (D-123).
 * Where the facets are known, the panel itself is the placeholder (`FilterPanel` without `money`).
 */
export function FilterPanelPlaceholder({ className }: { className?: string }) {
  return (
    <div
      data-slot="filter-panel"
      aria-busy="true"
      className={cn("flex flex-col border-t", className)}
    >
      {Array.from({ length: PLACEHOLDER_FACETS }, (_, facet) => (
        <div key={facet} aria-hidden="true" className="border-b py-3.5">
          <p className="flex items-center justify-between text-sm font-semibold">
            <Placeholder chars={placeholderWidth(facet)} />
          </p>
          <ul className="mt-2.5 flex flex-col gap-2 text-sm">
            {Array.from({ length: PLACEHOLDER_OPTIONS }, (_, option) => (
              <li key={option} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 rounded-sm border border-input bg-background"
                />
                <span className="flex min-w-0 flex-1 justify-between gap-2">
                  <Placeholder chars={placeholderWidth(facet + option + 1)} />
                  <span className="figure text-[12px] leading-5">
                    <Placeholder chars={2} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
