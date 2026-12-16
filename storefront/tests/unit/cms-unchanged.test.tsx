import { createElement } from "react";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { storeFromCode } from "@/lib/store/request";
import { ACCEPTANCE_TREE } from "@/tests/fixtures/cms/acceptance-tree";

// Every block type, as stored before #331 (the acceptance examples, and a few more of the cases its
// options touch: wide images under a crop, the Banner's three bands, a poster, a promotion, an image,
// a notice and the "On this page" box), rendered by the live site's code on the home page, on a CMS
// page and off a full-width page. The markup is compared byte for byte with
// `__snapshots__/cms-unchanged.html`, which was written by this same test on `main` before #331's
// options (D-137): a stored tree renders exactly as it did. One change since, on purpose: the Hero's
// image box takes its column's width (`w-full`, #414, D-155), so words taller than its frame no
// longer widen it past its column and the page. And the product blocks' "View all" and the "On this
// page" box's links are the text link primitive, with its 2 px hover line and pointer (#537). And
// the BrandStrip is a still grid of the brands under its heading, with its section's space, no
// longer the loop (D-196).

vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) => <a {...props} />,
}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, useRouter: () => ({}) }));
vi.mock("@/blocks/Hero/lazy", () => ({ LazyHeroVideo: () => <span data-video-slot="" /> }));
vi.mock("@/blocks/Faq/lazy", () => ({ LazyFaq: ({ frame }: { frame: ReactNode }) => frame }));
vi.mock("@/blocks/Video/lazy", () => ({ LazyVideo: ({ frame }: { frame: ReactNode }) => frame }));
// The image as its inputs: what the shop's `Image` builds its srcset, sizes and preload from.
vi.mock("@/components/ui/image", () => ({
  Image: ({ style, preload, ...props }: Record<string, unknown>) => (
    <span
      data-image={JSON.stringify(props)}
      data-preload={String(Boolean(preload))}
      data-style={style === undefined ? undefined : JSON.stringify(style)}
    />
  ),
}));
vi.mock("@/lib/config/env", () => ({
  env: { magentoMediaOrigin: "https://media.example", storefrontOrigin: "https://shop.example" },
  currentDeployment: () => "local",
}));
vi.mock("@/lib/catalog/server", () => ({
  getProductsBySku: async (_store: unknown, skus: string[]) =>
    skus.map((sku, index) => ({
      uid: btoa(String(index + 1)),
      sku,
      name: `Name of ${sku}`,
      urlKey: sku.toLowerCase(),
      image: null,
      price: { minimum: 25, maximum: 25, regular: 25 },
      attributes: [],
      swatches: null,
    })),
  getCategoryBlockProducts: async () => [],
  getCategoriesByUid: async (_store: unknown, uids: string[]) =>
    uids.map((uid, index) => ({
      uid,
      id: index + 1,
      name: `Category ${uid}`,
      path: `/category-${index + 1}`,
      image: { url: `https://media.example/c${index}.png` },
    })),
  getBrands: async () => [
    { value: "1", label: "Northwind" },
    { value: "2", label: "Loom" },
  ],
}));
vi.mock("@/lib/store/server", () => ({
  getStoreConfig: async () => ({ locale: "en-US", currency: "USD" }),
}));

const { BLOCKS } = await import("@/blocks/registry");
const { serverConfig } = await import("@/blocks/config.server");
const { resolvePlacement } = await import("@/blocks/shared/placement");
const { HeroServer } = await import("@/blocks/Hero/server");
const { RichTextServer } = await import("@/blocks/RichText/server");
const { MediaTextServer } = await import("@/blocks/MediaText/server");
const { ProductCarouselServer } = await import("@/blocks/ProductCarousel/server");
const { ProductGridServer } = await import("@/blocks/ProductGrid/server");
const { CategoryTilesServer } = await import("@/blocks/CategoryTiles/server");
const { BannerServer } = await import("@/blocks/Banner/server");
const { UspBarServer } = await import("@/blocks/UspBar/server");
const { VideoServer } = await import("@/blocks/Video/server");
const { NoticeServer } = await import("@/blocks/Notice/server");
const { LinkListServer } = await import("@/blocks/LinkList/server");
const { PromoServer } = await import("@/blocks/Promo/server");
const { BrandStripServer } = await import("@/blocks/BrandStrip/server");
const { ImageServer } = await import("@/blocks/Image/server");

type Item = { type: string; props: Record<string, unknown> };
type Render = (props: never) => ReactNode | Promise<ReactNode>;

const store = storeFromCode("default");

/** The live site's render of each block type, as `blocks/config.server.tsx` calls it. */
const SERVERS: Readonly<Record<string, Render>> = {
  Hero: HeroServer,
  RichText: RichTextServer,
  MediaText: MediaTextServer,
  ProductCarousel: ProductCarouselServer,
  ProductGrid: ProductGridServer,
  CategoryTiles: CategoryTilesServer,
  Banner: BannerServer,
  UspBar: UspBarServer,
  Video: VideoServer,
  Notice: NoticeServer,
  LinkList: LinkListServer,
  Promo: PromoServer,
  BrandStrip: BrandStripServer,
  Image: ImageServer,
  // Static views the server config renders as they are, as elements, so their hooks run in a render.
  SpecTable: (props) => createElement(serverConfig.components.SpecTable.render as never, props),
  Faq: (props) => createElement(serverConfig.components.Faq.render as never, props),
};

const url = (path: string) => ({ kind: "url", url: path });
const WIDE = { path: "wysiwyg/storefront/e2e/wide.png", width: 2400, height: 1200, alt: "Wide" };
const TALL = { path: "wysiwyg/storefront/e2e/tall.png", width: 1200, height: 1500, alt: "" };

/** The cases besides the acceptance examples, each stored before #331. */
const EXTRA: Item[] = [
  {
    type: "Hero",
    props: {
      id: "x-hero-wide",
      title: "Wide",
      subtitle: "A wide image in the 4:3 frame",
      image: WIDE,
      primary: { label: "Main", link: url("/main") },
      secondary: { label: "Second", link: url("/second") },
    },
  },
  ...(["muted", "signal", "inverse"] as const).map((tone) => ({
    type: "Banner",
    props: {
      id: `x-banner-${tone}`,
      heading: `Banner ${tone}`,
      text: "Up to 40 % off",
      action: { label: "Shop", link: url("/sale") },
      tone,
    },
  })),
  {
    type: "MediaText",
    props: {
      id: "x-media-wide",
      image: WIDE,
      imagePosition: "end",
      heading: "Wide image",
      text: "One.\n\nTwo.",
      action: { label: "Read", link: url("/read") },
    },
  },
  {
    type: "Video",
    props: { id: "x-video", title: "Film", provider: "vimeo", videoId: "123", poster: TALL },
  },
  {
    type: "Promo",
    props: { id: "x-promo", image: TALL, label: "New in", link: url("/new"), category: [] },
  },
  {
    type: "Image",
    props: { id: "x-image", image: WIDE, caption: "A caption", link: url("/look") },
  },
  {
    type: "Notice",
    props: {
      id: "x-notice",
      text: "Free delivery over $100",
      action: { label: "More", link: url("/d") },
    },
  },
  {
    type: "LinkList",
    props: {
      id: "x-links",
      heading: "On this page",
      links: [{ label: "Delivery", link: url("#delivery") }],
      category: [],
    },
  },
  {
    type: "ProductGrid",
    props: {
      id: "x-grid",
      heading: "Grid",
      source: "products",
      products: [{ sku: "E2E-SIMPLE", id: 1, name: "Simple" }],
      category: [],
      sort: "position",
      count: 4,
    },
  },
];

/** Every block of the acceptance tree, the blocks of its Columns included, and the extra cases. */
function cases(): Item[] {
  const flat: Item[] = [];
  for (const block of ACCEPTANCE_TREE.content as Item[]) {
    const slots = BLOCKS[block.type]!.slots;
    if (!slots) {
      flat.push(block);
      continue;
    }
    for (const slot of slots) flat.push(...((block.props[slot] as Item[] | undefined) ?? []));
  }
  return [...flat, ...EXTRA];
}

async function live({ type, props }: Item, page: "home" | "page" | undefined, lead: boolean) {
  const parsed = BLOCKS[type]!.schema.parse(props) as Record<string, unknown>;
  const metadata = { store, page, ...(lead ? { leadBlock: parsed.id } : {}) };
  const puck = { metadata, isEditing: false, dragRef: null, renderDropZone: () => null };
  const Block = SERVERS[type]!;
  const element = (await Block({
    ...parsed,
    puck,
    placement: resolvePlacement(type, parsed, page),
  } as never)) as ReactElement | null;
  return element === null ? "" : renderToStaticMarkup(element);
}

describe("a tree stored before #331", () => {
  it("renders every block byte for byte as before #331's options", async () => {
    const out: string[] = [];
    for (const item of cases()) {
      for (const page of ["home", "page", undefined] as const) {
        const lead = item.type === "Hero" || item.type === "Image";
        out.push(`<!-- ${item.type} ${String(item.props.id)} ${page ?? "box"} -->`);
        out.push(await live(item, page, lead));
      }
    }
    await expect(out.join("\n") + "\n").toMatchFileSnapshot("__snapshots__/cms-unchanged.html");
  });
});
