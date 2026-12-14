import { cacheLife } from "next/cache";

import { orThrow, settle, settleOr } from "@/lib/cache/failure";
import type { Settled } from "@/lib/cache/failure";
import { tagCmsBlock, tagCmsPage } from "@/lib/cache/tags";
import { fetchCmsBlock, fetchCmsPage } from "@/lib/cms/operations";
import type { CmsBlock, CmsPage } from "@/lib/cms/types";
import type { StoreContext } from "@/lib/store/request";

/** A published CMS page by identifier; NotFoundError when there is none. */
export async function getCmsPage(store: StoreContext, identifier: string): Promise<CmsPage> {
  return orThrow(await cachedCmsPage(store, identifier));
}

async function cachedCmsPage(store: StoreContext, identifier: string): Promise<Settled<CmsPage>> {
  "use cache: remote";
  cacheLife("cms");
  const page = await settle(fetchCmsPage(store, identifier));
  // cms_p_<id> once the page is found, so its publish refreshes this entry; bare cms_p always.
  tagCmsPage({ id: page.ok ? page.value.id : null });
  return page;
}

/**
 * An active CMS block by identifier, or by ID (a category's `landing_page`; Magento's `cmsBlocks`
 * takes either; spec 04, section 2); null when the store has none, cached like a block that exists: `cms_b_<identifier>`
 * arrives when one is created, `cms_b_<id>` when it is published or saved.
 */
export async function getCmsBlock(
  store: StoreContext,
  identifier: string,
): Promise<CmsBlock | null> {
  return orThrow(await cachedCmsBlock(store, identifier));
}

async function cachedCmsBlock(
  store: StoreContext,
  identifier: string,
): Promise<Settled<CmsBlock | null>> {
  "use cache: remote";
  cacheLife("cms");
  const block = await settle(fetchCmsBlock(store, identifier));
  // A block read by ID (a category's) is tagged with its identifier too, once found.
  const found = block.ok ? block.value : null;
  tagCmsBlock({ identifier: found?.identifier ?? identifier, id: found?.id });
  return block;
}

/**
 * A category's CMS block, read with the category so it arrives with the header (D-123): null when
 * the store has none, and also when Magento cannot be read, kept briefly (`settleOr`), so a failure
 * during a prerender leaves the category's frame in the shell without its block. A zero lifetime
 * (`settle`) would make the read a dynamic hole there and take the whole frame out of the shell
 * (cacheLife, "Prerendering behavior"). Tagged like `getCmsBlock`.
 */
export async function getCategoryBlock(
  store: StoreContext,
  identifier: string,
): Promise<CmsBlock | null> {
  return optionalCmsBlock(store, identifier);
}

/**
 * A global slot that its page renders inline, with no hole of its own (the delivery note, the
 * contact details, #577; the footer's columns, #571): read as a category's block is, so it is in the static shell where the
 * page's text is, and a failed read is no block.
 */
export async function getSlotBlock(
  store: StoreContext,
  identifier: string,
): Promise<CmsBlock | null> {
  return optionalCmsBlock(store, identifier);
}

async function optionalCmsBlock(store: StoreContext, identifier: string): Promise<CmsBlock | null> {
  "use cache: remote";
  cacheLife("cms");
  const block = await settleOr(fetchCmsBlock(store, identifier), null);
  tagCmsBlock({ identifier: block?.identifier ?? identifier, id: block?.id });
  return block;
}
