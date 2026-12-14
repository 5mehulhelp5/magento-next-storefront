import { isTrackingParam } from "@/lib/catalog/tracking";
import type { FacetOption, ListingParams, ListingSort } from "@/lib/catalog/types";

// A listing's URL state (spec 03, section 3.2): `parseListingParams` is the single parser and
// `buildListingUrl` the single serialiser. Pure, so the server (pages) and the browser (the filter
// panel, the sort control) build the same links.

/** Magento caps a listing at 10,000 results; pages beyond that are not offered (spec 03, 3.1). */
export const MAX_LISTING_RESULTS = 10_000;

/** Magento's price facet and filter. Its option values are `from_to`; the URL writes `from-to`. */
export const PRICE_CODE = "price";

const PAGE = "p";
const SORT = "sort";
const DIRECTION = "dir";

/** Bounds on what a URL may ask for, so a crafted URL cannot build an unbounded Magento query. */
const MAX_VALUES_PER_FILTER = 50;
const MAX_VALUE_LENGTH = 64;
const MAX_PAGE = 100_000;

// Option ids, category uids (base64: letters, digits, `+`, `/`, `=`) and the like.
const OPTION_VALUE = /^[\w+/=.-]+$/;
// `from-to` with either end open, as Magento's price filter takes them.
const PRICE_VALUE = /^(\d{1,9}(?:\.\d{1,4})?)?-(\d{1,9}(?:\.\d{1,4})?)?$/;

/** Search parameters as a URL holds them, or as a page's `searchParams` resolve. */
export type SearchInput =
  | URLSearchParams
  | Readonly<Record<string, string | readonly string[] | undefined>>;

export type ParseListingOptions = {
  /** The sort fields the listing offers (`SortOption.value`); any other `sort` is dropped. */
  readonly sorts?: readonly string[];
  /**
   * Per filter code, the only values accepted. A category's `category_uid` filter replaces the
   * category itself in Magento's query, so it may only name the subcategories its facet lists.
   */
  readonly allowedValues?: Readonly<Record<string, readonly string[]>>;
  /** The listing's default sort field: it is offered in one direction only, so it is no sort. */
  readonly defaultSort?: string | null;
};

function first(search: SearchInput, name: string): string | undefined {
  if (search instanceof URLSearchParams) return search.get(name) ?? undefined;
  const value = search[name];
  return typeof value === "string" ? value : value?.[0];
}

function all(search: SearchInput, name: string): string[] {
  if (search instanceof URLSearchParams) return search.getAll(name);
  const value = search[name];
  if (value === undefined) return [];
  return typeof value === "string" ? [value] : [...value];
}

function parsePage(value: string | undefined): number {
  if (!value || !/^\d{1,6}$/.test(value)) return 1;
  const page = Number(value);
  return page >= 1 && page <= MAX_PAGE ? page : 1;
}

function parseSort(search: SearchInput, options: ParseListingOptions): ListingSort | null {
  const field = first(search, SORT);
  if (!field || !options.sorts?.includes(field)) return null;
  if (field === options.defaultSort) return null;
  const direction = first(search, DIRECTION)?.toLowerCase() === "desc" ? "DESC" : "ASC";
  return { field, direction };
}

/** A filter's values in one order (so equal states have one URL), without duplicates. */
function filterValues(code: string, raw: readonly string[]): string[] {
  const values = raw
    .flatMap((entry) => entry.split(","))
    .map((value) => value.trim())
    .filter((value) => value.length > 0 && value.length <= MAX_VALUE_LENGTH);
  if (code === PRICE_CODE) {
    // One range: the last one written, if it is a range.
    const range = values.findLast((value) => PRICE_VALUE.test(value) && value !== "-");
    return range ? [range] : [];
  }
  const unique = [...new Set(values.filter((value) => OPTION_VALUE.test(value)))];
  return unique.sort().slice(0, MAX_VALUES_PER_FILTER);
}

/**
 * The listing state a URL describes. Only the attribute codes in `validCodes` are filters (for a
 * category, the aggregations of its default listing); any other parameter is dropped, and so is a
 * sort the listing does not offer. A page that is not a positive integer is page 1.
 */
export function parseListingParams(
  search: SearchInput,
  validCodes: Iterable<string>,
  options: ParseListingOptions = {},
): ListingParams {
  const filters: Record<string, readonly string[]> = {};
  for (const code of new Set(validCodes)) {
    const allowed = options.allowedValues?.[code];
    const values = filterValues(code, all(search, code)).filter(
      (value) => !allowed || allowed.includes(value),
    );
    if (values.length > 0) filters[code] = values;
  }
  return { page: parsePage(first(search, PAGE)), sort: parseSort(search, options), filters };
}

/**
 * Whether a listing's query asks for a filter: a parameter besides the page, the sort, tracking ones
 * and `kept` (parameters the listing keeps, such as the search's `q`). From the URL's names alone,
 * before the listing's filter codes are known, for the refine view's placeholder (#577, #592);
 * `parseListingParams` decides what is a filter.
 */
export function hasFilterParams(
  search: { keys(): Iterable<string> },
  kept: readonly string[] = [],
): boolean {
  for (const name of search.keys()) {
    if (name === PAGE || name === SORT || name === DIRECTION || kept.includes(name)) continue;
    if (!isTrackingParam(name)) return true;
  }
  return false;
}

/** True when the state differs from the default view: a filter, a sort or a page after the first. */
export function hasActiveListingParams(params: ListingParams): boolean {
  return params.page > 1 || params.sort !== null || Object.keys(params.filters).length > 0;
}

/** True when a filter or a non-default sort is applied: such a page is `noindex` (spec 03, 3.3). */
export function isRefined(params: ListingParams): boolean {
  return params.sort !== null || Object.keys(params.filters).length > 0;
}

function encodeValue(value: string): string {
  return encodeURIComponent(value);
}

/**
 * A listing URL: `path`, then `query` (parameters the listing keeps, such as the search's `q`),
 * then the filters by attribute code, the sort and the page, in that fixed order, so equivalent
 * states have one URL. Page 1, no sort and empty filters are left out.
 */
export function buildListingUrl(
  path: string,
  params: ListingParams,
  query: Readonly<Record<string, string>> = {},
): string {
  const parts: string[] = [];
  for (const [name, value] of Object.entries(query)) {
    parts.push(`${encodeURIComponent(name)}=${encodeURIComponent(value)}`);
  }
  for (const code of Object.keys(params.filters).sort()) {
    const values = params.filters[code] ?? [];
    if (values.length === 0) continue;
    parts.push(`${encodeURIComponent(code)}=${values.map(encodeValue).join(",")}`);
  }
  if (params.sort) {
    parts.push(`${SORT}=${encodeURIComponent(params.sort.field)}`);
    if (params.sort.direction === "DESC") parts.push(`${DIRECTION}=desc`);
  }
  if (params.page > 1) parts.push(`${PAGE}=${params.page}`);
  return parts.length > 0 ? `${path}?${parts.join("&")}` : path;
}

/** What a facet option writes into the URL: Magento's value, a price range as `from-to`. */
export function filterValue(code: string, option: Pick<FacetOption, "value">): string {
  return code === PRICE_CODE ? option.value.replace("_", "-") : option.value;
}

/** Whether a facet option is among the active filters. */
export function isFilterActive(params: ListingParams, code: string, value: string): boolean {
  return params.filters[code]?.includes(value) ?? false;
}

function withFilters(
  params: ListingParams,
  code: string,
  values: readonly string[],
): ListingParams {
  const { [code]: _removed, ...rest } = params.filters;
  const filters = values.length > 0 ? { ...rest, [code]: [...values].sort() } : rest;
  // A different result set starts on its first page.
  return { ...params, page: 1, filters };
}

/** Adds the value to the filter, or removes it if active. A price range replaces the current one. */
export function toggleFilter(params: ListingParams, code: string, value: string): ListingParams {
  const current = params.filters[code] ?? [];
  if (current.includes(value)) {
    return withFilters(
      params,
      code,
      current.filter((entry) => entry !== value),
    );
  }
  return withFilters(params, code, code === PRICE_CODE ? [value] : [...current, value]);
}

/** Without that one value (a chip's remove link). */
export function removeFilter(params: ListingParams, code: string, value: string): ListingParams {
  return withFilters(
    params,
    code,
    (params.filters[code] ?? []).filter((entry) => entry !== value),
  );
}

/** Without any filter; the sort is kept. */
export function clearFilters(params: ListingParams): ListingParams {
  return { ...params, page: 1, filters: {} };
}

/** A different sort starts on the first page. */
export function withSort(params: ListingParams, sort: ListingSort | null): ListingParams {
  return { ...params, page: 1, sort };
}

export function withPage(params: ListingParams, page: number): ListingParams {
  return { ...params, page };
}

/** The last page a listing offers, within Magento's cap on results. */
export function lastListingPage(totalCount: number, pageSize: number): number {
  const results = Math.min(totalCount, MAX_LISTING_RESULTS);
  return Math.max(1, Math.ceil(results / pageSize));
}

/**
 * Magento's price facet buckets are half-open, [from, to), but its range filter includes `to`, so a
 * product priced on a boundary would match two buckets. Magento's own layered navigation lowers
 * `to` by this much (`PRICE_DELTA`); checked against local Magento (a product at 20.00 came back for
 * both 10-20 and 20-30).
 */
const PRICE_DELTA = 0.001;

/** A price range from the URL (`from-to`, either end open) as Magento's range input. */
export function priceRange(value: string): { from?: string; to?: string } | null {
  const match = PRICE_VALUE.exec(value);
  if (!match || value === "-") return null;
  return {
    ...(match[1] !== undefined ? { from: match[1] } : {}),
    ...(match[2] !== undefined ? { to: match[2] } : {}),
  };
}

type EqualInput = { eq: string } | { in: string[] };

/**
 * The active filters as Magento's `ProductAttributeFilterInput` (spec 03, section 3.2): option
 * attributes as `{ in }` (one value: `{ eq }`), price as `{ from, to }`. `base` holds what the
 * listing is filtered by anyway (a category's `category_uid`); an active filter on the same code
 * narrows it instead.
 */
export function toMagentoFilter(
  params: ListingParams,
  base: Readonly<Record<string, EqualInput>> = {},
): Record<string, EqualInput | { from?: string; to?: string }> {
  const filter: Record<string, EqualInput | { from?: string; to?: string }> = { ...base };
  for (const [code, values] of Object.entries(params.filters)) {
    if (code === PRICE_CODE) {
      const range = values[0] === undefined ? null : priceRange(values[0]);
      if (range?.from !== undefined && range.to !== undefined) {
        // A query bound, not a price shown to anyone (spec 00, rule 17).
        filter[code] = { from: range.from, to: (Number(range.to) - PRICE_DELTA).toFixed(3) };
      } else if (range) {
        filter[code] = range;
      }
    } else if (values.length === 1 && values[0] !== undefined) {
      filter[code] = { eq: values[0] };
    } else if (values.length > 1) {
      filter[code] = { in: [...values] };
    }
  }
  return filter;
}

/** The sort as Magento's `ProductAttributeSortInput`; `fallback` when the state has none. */
export function toMagentoSort(
  sort: ListingSort | null,
  fallback: ListingSort,
): Record<string, "ASC" | "DESC"> {
  const { field, direction } = sort ?? fallback;
  return { [field]: direction };
}
