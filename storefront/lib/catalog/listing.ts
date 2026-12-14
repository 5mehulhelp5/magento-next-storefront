import { filterValue } from "@/lib/catalog/listing-url";
import type {
  CategoryLink,
  Facet,
  FacetSwatch,
  ListingParams,
  ListingState,
  ProductListing,
  ProductTile,
  TileSwatch,
} from "@/lib/catalog/types";
import type {
  CategoryListingQuery,
  ProductListingFragment,
  ProductTileFragment,
} from "@/lib/graphql/graphql";

// Maps Magento's listing answers into the catalogue's listing types. Shared by every operation that
// reads a product listing (the category's default and refine views, search).

type Breadcrumbs = NonNullable<
  NonNullable<NonNullable<CategoryListingQuery["categories"]>["items"]>[number]
>["breadcrumbs"];

/** Products per listing page (spec 03, section 3.1). */
export const LISTING_PAGE_SIZE = 24;

/**
 * Cards per row at the widest layout: the first row prefetches fully and loads eagerly, and the
 * warm-up lists the first row of each listed category (spec 01, section 6).
 */
export const LISTING_FIRST_ROW = 4;

// Only a plain hex colour reaches a `style` attribute; anything else is shown as its label.
export const HEX_COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * A category's default sort (spec 03, section 3.1): Magento's position, ascending. Fixed rather than
 * taken from Magento's `sort_fields.default` (the store's `default_sort_by`), because the default
 * listing is asked for in one query that must name its sort before the answer arrives.
 */
export const CATEGORY_DEFAULT_SORT = "position";

/** No filters, the default sort, page 1: what a category's default view shows. */
export const DEFAULT_LISTING_PARAMS: ListingParams = { page: 1, sort: null, filters: {} };

/** The listing store's state for a listing rendered without parameters. */
export function defaultListingState(listing: ProductListing): ListingState {
  return {
    params: DEFAULT_LISTING_PARAMS,
    facets: listing.facets,
    totalCount: listing.totalCount,
  };
}

/**
 * The parameters whose answer lists a facet's options while that facet has an active filter
 * (D-184): every other active filter, page 1 and no sort (aggregations depend on neither), so one
 * answer serves every sort and page. Null when no other filter is active: the default listing's
 * answer, already read.
 */
export function facetCountParams(params: ListingParams, code: string): ListingParams | null {
  const { [code]: _own, ...others } = params.filters;
  return Object.keys(others).length > 0 ? { page: 1, sort: null, filters: others } : null;
}

/**
 * For each facet with an active filter and another filter beside it, its answer from `read`
 * (`facetCountParams`), all at once. The facets missing from the result take the default listing's.
 */
export async function readFacetCounts(
  params: ListingParams,
  read: (params: ListingParams) => Promise<readonly Facet[]>,
): Promise<Readonly<Record<string, readonly Facet[]>>> {
  const reads = Object.keys(params.filters).flatMap((code) => {
    const others = facetCountParams(params, code);
    return others ? [read(others).then((facets) => [code, facets] as const)] : [];
  });
  return Object.fromEntries(await Promise.all(reads));
}

/**
 * The facets the panel shows for a listing, in the default listing's order (spec 03, section 3.2,
 * D-184). Every count is Magento's (spec 00, rule 17).
 *
 * - A facet without an active filter shows the listing's own answer: each option's count is what
 *   choosing it as well gives, and an option that would give nothing is not in it.
 * - A facet with an active filter offers the default listing's options, in their order, that the
 *   answer read without its own filter counts (`counts`; the default listing's when no other filter
 *   is active). Each count is what the listing gives with that option as the facet's only value and
 *   the other filters kept: for price and a subcategory what choosing it gives, and beside a value
 *   already chosen in a multiselect facet the value alone (choosing it adds it, and the page shows
 *   the union). An active value that answer leaves out stays where the default panel has it, so it
 *   can be cleared, counting the listing's own total when it is the facet's only value (a price
 *   range the answer buckets differently: Magento's step follows the results) and 0 beside others.
 * - A listing that matches nothing (Magento answers no facets) keeps the default panel's options for
 *   a facet without an active filter, each counting 0, as choosing any of them gives.
 */
export function panelFacets(
  defaults: readonly Facet[],
  refined: readonly Facet[],
  params: ListingParams,
  counts: Readonly<Record<string, readonly Facet[]>> = {},
  total = 0,
): readonly Facet[] {
  const nothing = total === 0 && refined.length === 0;
  return defaults.flatMap((facet) => {
    const active = params.filters[facet.code] ?? [];
    if (active.length === 0) {
      const narrowed = refined.find((entry) => entry.code === facet.code);
      if (narrowed) return [narrowed];
      return nothing
        ? [{ ...facet, options: facet.options.map((option) => ({ ...option, count: 0 })) }]
        : [];
    }
    const answer = (counts[facet.code] ?? defaults).find((entry) => entry.code === facet.code);
    const options = facet.options.flatMap((option) => {
      const value = filterValue(facet.code, option);
      const counted = answer?.options.find((entry) => filterValue(facet.code, entry) === value);
      if (counted) return [{ ...option, count: counted.count }];
      if (active.includes(value)) return [{ ...option, count: active.length === 1 ? total : 0 }];
      return [];
    });
    return options.length > 0 ? [{ ...facet, options }] : [];
  });
}

/** A category's ancestors below the store root, top first, as links. */
export function toBreadcrumbs(breadcrumbs: Breadcrumbs): CategoryLink[] {
  return (breadcrumbs ?? []).flatMap((crumb) =>
    crumb?.category_name && crumb.category_url_path
      ? [
          {
            uid: crumb.category_uid,
            name: crumb.category_name,
            path: `/${crumb.category_url_path}`,
          },
        ]
      : [],
  );
}

/** One page of a listing. `pageSize` is the size asked for, used when Magento omits its own. */
export function toProductListing(
  products: ProductListingFragment | null | undefined,
  pageSize: number,
): ProductListing {
  const totalCount = products?.total_count ?? 0;
  const size = products?.page_info?.page_size ?? pageSize;
  return {
    totalCount,
    currentPage: products?.page_info?.current_page ?? 1,
    pageSize: size,
    totalPages: products?.page_info?.total_pages ?? Math.max(1, Math.ceil(totalCount / size)),
    facets: toFacets(products?.aggregations),
    sorts: (products?.sort_fields?.options ?? []).flatMap((option) =>
      option?.label && option.value ? [{ label: option.label, value: option.value }] : [],
    ),
    defaultSort: products?.sort_fields?.default || null,
    products: (products?.items ?? []).flatMap((item) => {
      const tile = item ? toProductTile(item) : null;
      return tile ? [tile] : [];
    }),
  };
}

function toFacets(aggregations: ProductListingFragment["aggregations"] | undefined): Facet[] {
  return (aggregations ?? []).flatMap((aggregation) => {
    if (!aggregation) return [];
    const options = (aggregation.options ?? []).flatMap((option) =>
      option?.label
        ? [
            {
              label: option.label,
              value: option.value,
              count: option.count ?? 0,
              swatch: toFacetSwatch(option.swatch_data),
            },
          ]
        : [],
    );
    if (options.length === 0) return [];
    return [
      {
        code: aggregation.attribute_code,
        label: aggregation.label || aggregation.attribute_code,
        options,
      },
    ];
  });
}

/**
 * A facet option's swatch from Magento's `swatch_data` (Shubo_HeadlessGraphQl, D-091): a `#rgb` or
 * `#rrggbb` colour, or an image swatch's thumbnail. A text swatch (a size) or anything else is none.
 */
function toFacetSwatch(
  swatch:
    | {
        readonly __typename: string;
        readonly value: string | null;
        readonly thumbnail?: string | null;
      }
    | null
    | undefined,
): FacetSwatch | null {
  const value = swatch?.value?.trim() ?? "";
  if (swatch?.__typename === "ColorSwatchData" && HEX_COLOUR.test(value)) {
    return { color: value, image: null };
  }
  if (swatch?.__typename === "ImageSwatchData" && swatch.thumbnail) {
    return { color: null, image: swatch.thumbnail };
  }
  return null;
}

/** A tile, or null for an item Magento answered without the fields a tile links with. */
export function toProductTile(item: ProductTileFragment): ProductTile | null {
  if (!item.sku || !item.name || !item.url_key) return null;
  const minimum = item.price_range.minimum_price.final_price.value;
  const imageUrl = item.small_image?.url;
  return {
    uid: item.uid,
    sku: item.sku,
    name: item.name,
    urlKey: item.url_key,
    image: imageUrl ? { url: imageUrl, label: item.small_image?.label || item.name } : null,
    price:
      minimum == null
        ? null
        : {
            minimum,
            maximum: item.price_range.maximum_price?.final_price.value ?? minimum,
            regular: item.price_range.minimum_price.regular_price.value ?? minimum,
          },
    attributes: (item.listing_attributes ?? []).flatMap((attribute) =>
      attribute?.code && attribute.value.trim()
        ? [{ code: attribute.code, label: attribute.label, value: attribute.value.trim() }]
        : [],
    ),
    swatches: "configurable_options" in item ? toSwatches(item.configurable_options) : null,
  };
}

type ConfigurableOptions = Extract<
  ProductTileFragment,
  { configurable_options: unknown }
>["configurable_options"];

/**
 * The option a tile shows as dots: the first (by Magento's position) whose values carry a colour or
 * an image swatch. A value without one is left out; an option without any is not shown, nor are
 * text swatches such as sizes (spec 03, section 3.1).
 */
function toSwatches(options: ConfigurableOptions): ProductTile["swatches"] {
  const chosen = (options ?? [])
    .flatMap((option) => {
      if (!option?.label) return [];
      const values = (option.values ?? []).flatMap((value): TileSwatch[] => {
        const swatch = value?.swatch_data;
        if (!value?.label || !swatch) return [];
        const uid = value.uid ?? value.label;
        const colour = swatch.value?.trim() ?? "";
        if (swatch.__typename === "ColorSwatchData" && HEX_COLOUR.test(colour)) {
          return [{ uid, label: value.label, color: colour, image: null }];
        }
        if (swatch.__typename === "ImageSwatchData" && "thumbnail" in swatch && swatch.thumbnail) {
          return [{ uid, label: value.label, color: null, image: swatch.thumbnail }];
        }
        return [];
      });
      return values.length > 0 ? [{ option, values }] : [];
    })
    .sort((a, b) => (a.option.position ?? 0) - (b.option.position ?? 0))[0];
  return chosen?.option.label ? { label: chosen.option.label, values: chosen.values } : null;
}
