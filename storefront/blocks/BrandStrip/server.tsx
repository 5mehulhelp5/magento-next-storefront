import type { BrandStripProps } from "@/blocks/BrandStrip/schema";
import { BrandStripView } from "@/blocks/BrandStrip/view";
import type { StripBrand } from "@/blocks/BrandStrip/view";
import { storeOf } from "@/blocks/shared/server-props";
import type { ServerBlockProps } from "@/blocks/shared/server-props";
import { buildListingUrl } from "@/lib/catalog/listing-url";
import { BRAND_ATTRIBUTE } from "@/lib/catalog/product";
import { getBrands } from "@/lib/catalog/server";
import type { Brand } from "@/lib/catalog/types";
import { translator } from "@/lib/i18n/messages";
import { isSearchable, SEARCH_PATH } from "@/lib/search/request";
import { getStoreConfig } from "@/lib/store/server";
import { headingOptions } from "@/blocks/shared/options";

/**
 * A brand's page: the search for its name, filtered to the brand (spec 03, section 5); null for a name
 * shorter than a search accepts, since the search page applies no filter without a searchable query.
 */
export function brandHref(brand: Brand): string | null {
  if (!isSearchable(brand.label)) return null;
  return buildListingUrl(
    SEARCH_PATH,
    { page: 1, sort: null, filters: { [BRAND_ATTRIBUTE]: [brand.value] } },
    { q: brand.label },
  );
}

/** The BrandStrip on the live site: the store's brands from Magento, its labels in the store's language. */
export async function BrandStripServer({
  puck,
  placement,
  heading,
  headingLevel,
}: ServerBlockProps<BrandStripProps>) {
  const store = storeOf(puck);
  const [brands, config] = await Promise.all([getBrands(store), getStoreConfig(store)]);
  const t = translator(config.locale);
  const strip: StripBrand[] = brands.map((brand) => ({
    label: brand.label,
    href: brandHref(brand),
  }));
  return (
    <BrandStripView
      placement={placement}
      heading={heading.trim()}
      brands={strip}
      headingLevel={headingOptions({ headingLevel }).level}
      labels={{ list: t("blocks.brandStrip.list") }}
    />
  );
}
