import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ProductTile } from "@/lib/catalog/types";
import { translator } from "@/lib/i18n/messages";
import { storeFromCode } from "@/lib/store/request";
import { en } from "@/messages/en";
import { ACCEPTANCE, ACCEPTANCE_TREE, PAGING, TYPES } from "@/tests/fixtures/cms/acceptance-tree";
import { DEFAULT_HEADING } from "@/blocks/shared/options";

// The blocks of spec 04, section 4.4 (task P3-6, and #227's BrandStrip and Hero video): each view's markup, the schemas against the
// acceptance examples, the live site's renders with Magento's reads mocked, and the editor's renders
// with preview data. The editor canvas and the CMS page are checked in the browser tests.

// The Video's and the Faq's code load with next/dynamic on the live site (#277), which a synchronous
// render cannot wait for: render the loaded components here.
vi.mock("@/blocks/Video/lazy", async () => {
  const { VideoPlayer } = await import("@/blocks/Video/player");
  return {
    LazyVideo: ({ frame: _frame, ...props }: Record<string, unknown>) => (
      <VideoPlayer {...(props as Parameters<typeof VideoPlayer>[0])} />
    ),
  };
});
vi.mock("@/blocks/Faq/lazy", async () => {
  const { FaqAccordion } = await import("@/blocks/Faq/accordion");
  return {
    // As the accordion is once it has hydrated: shown, the frame gone.
    LazyFaq: ({ items }: Pick<Parameters<typeof FaqAccordion>[0], "items">) => (
      <FaqAccordion items={items} ready onReady={() => {}} />
    ),
  };
});
vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) => <a {...props} />,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  unstable_rethrow: () => {},
}));
// The Hero's video slot renders nothing on the server; here it leaves a mark where it is placed.
vi.mock("@/blocks/Hero/lazy", async () => {
  const { createElement } = await import("react");
  return { LazyHeroVideo: () => createElement("span", { "data-video-slot": "" }) };
});
vi.mock("@/components/ui/image", () => ({
  Image: ({ alt, src, preload: _preload, fill: _fill, ...props }: Record<string, unknown>) => (
    <span
      data-image={src as string}
      data-alt={alt as string}
      data-sizes={props.sizes as string}
      data-preload={String(Boolean(_preload))}
      data-art={props.art ? JSON.stringify(props.art) : undefined}
    />
  ),
}));
vi.mock("@/lib/config/env", () => ({
  env: {
    magentoMediaOrigin: "https://media.example",
    storefrontOrigin: "https://shop.example",
  },
  currentDeployment: () => "local",
}));
const catalog = vi.hoisted(() => ({
  getProductsBySku: vi.fn(),
  getCategoryBlockProducts: vi.fn(),
  getCategoriesByUid: vi.fn(),
  getBrands: vi.fn(),
}));
vi.mock("@/lib/catalog/server", () => catalog);
vi.mock("@/lib/store/server", () => ({
  getStoreConfig: vi.fn(async () => ({ locale: "en-US", currency: "USD" })),
}));

const { BLOCKS } = await import("@/blocks/registry");
const { serverConfig } = await import("@/blocks/config.server");
const { editorConfig } = await import("@/blocks/config.editor");
const { readTree } = await import("@/lib/cms/tree");
const { CmsContent, leadsWithImage } = await import("@/lib/cms/render");
const { HeroView } = await import("@/blocks/Hero/view");
const { LinkListView } = await import("@/blocks/LinkList/view");
const { HeroServer } = await import("@/blocks/Hero/server");
const { HeroVideo } = await import("@/blocks/Hero/video");
const { RichTextServer } = await import("@/blocks/RichText/server");
const { MediaTextView } = await import("@/blocks/MediaText/view");
const { MediaTextServer } = await import("@/blocks/MediaText/server");
const { ProductPrices } = await import("@/blocks/MediaText/prices");
const { ProductCarouselView } = await import("@/blocks/ProductCarousel/view");
const { ProductCarouselServer } = await import("@/blocks/ProductCarousel/server");
const { ProductGridView, ProductGridPlaceholder } = await import("@/blocks/ProductGrid/view");
const { ProductGridServer } = await import("@/blocks/ProductGrid/server");
const { CategoryTilesView } = await import("@/blocks/CategoryTiles/view");
const { CategoryTilesServer } = await import("@/blocks/CategoryTiles/server");
const { SpecTableView } = await import("@/blocks/SpecTable/view");
const { BannerView } = await import("@/blocks/Banner/view");
const { bannerSchema } = await import("@/blocks/Banner/schema");
const { UspBarView } = await import("@/blocks/UspBar/view");
const { FaqView } = await import("@/blocks/Faq/view");
const { FaqFrame } = await import("@/blocks/Faq/frame");
const { VideoPlayer } = await import("@/blocks/Video/player");
const { embedUrl } = await import("@/blocks/Video/schema");
const { VideoServer } = await import("@/blocks/Video/server");
const { ColumnsView } = await import("@/blocks/Columns/view");
const { BrandStripView } = await import("@/blocks/BrandStrip/view");
const { BrandStripServer, brandHref } = await import("@/blocks/BrandStrip/server");
const { ImageView } = await import("@/blocks/Image/view");
const { ImageServer } = await import("@/blocks/Image/server");
const { resolveHref } = await import("@/blocks/shared/link.server");
const { EditorMissing, missingNames } = await import("@/blocks/shared/preview.editor");

const store = storeFromCode("default");
const t = translator("en-US");
const money = { locale: "en-US", currency: "USD" };
const puck = { metadata: { store }, isEditing: false, dragRef: null, renderDropZone: () => null };
const html = (element: ReactElement) => renderToStaticMarkup(element);
const text = (markup: string) =>
  markup
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function tile(sku: string, id: number): ProductTile {
  return {
    uid: btoa(String(id)),
    sku,
    name: `Name of ${sku}`,
    urlKey: sku.toLowerCase(),
    image: null,
    price: { minimum: 25, maximum: 25, regular: 25 },
    attributes: [],
    swatches: null,
  };
}

type Item = { type: string; props: Record<string, unknown> };
const blocks = ACCEPTANCE_TREE.content as Item[];
// The examples' props, typed loosely: each test passes them to the block it belongs to.
type Loose = any;
const example = (id: string): Loose => {
  const found = blocks.find((block) => block.props.id === id);
  if (!found) throw new Error(`no example ${id}`);
  return found.props;
};

beforeEach(() => {
  catalog.getProductsBySku.mockReset();
  catalog.getCategoryBlockProducts.mockReset();
  catalog.getCategoriesByUid.mockReset();
  catalog.getBrands.mockReset();
});

describe("the block set", () => {
  it("has the blocks of spec 04, section 4.4 in the registry and both configs", () => {
    const types = [
      "Hero",
      "RichText",
      "MediaText",
      "ProductCarousel",
      "ProductGrid",
      "CategoryTiles",
      "SpecTable",
      "Banner",
      "UspBar",
      "Faq",
      "Video",
      "Columns",
      // P3-9's blocks for the global slots (spec 04, section 4.4; tests/unit/cms-slots.test.tsx).
      "Notice",
      "LinkList",
      "Promo",
      // #227 (D-087).
      "BrandStrip",
      // P3-12 (D-114): the image Convert to visual makes.
      "Image",
    ];
    expect(Object.keys(BLOCKS).sort()).toEqual([...types].sort());
    expect(Object.keys(serverConfig.components).sort()).toEqual([...types].sort());
    expect(Object.keys(editorConfig.components).sort()).toEqual([...types].sort());
  });

  it("keeps every acceptance example, the blocks in Columns' slots included", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tree = readTree(JSON.stringify(ACCEPTANCE_TREE), 1, "test", {
      config: serverConfig as never,
    });
    expect(warn).not.toHaveBeenCalled();
    expect(tree?.content.map((block) => block.props.id)).toEqual(blocks.map((b) => b.props.id));
    const columns = tree?.content.at(-1)?.props as Record<string, Item[]>;
    expect(columns.first?.map((block) => block.props.id)).toEqual(["acc-column-start"]);
    expect(columns.second?.map((block) => block.props.id)).toEqual(["acc-column-end"]);
    warn.mockRestore();
  });

  it("every editor default is a valid block, but a Video's, which needs its ID entered", () => {
    for (const [type, component] of Object.entries(editorConfig.components)) {
      const slots = BLOCKS[type]!.slots ?? [];
      const own = Object.fromEntries(
        Object.entries({ id: "x", ...component.defaultProps }).filter(
          ([key]) => !slots.includes(key),
        ),
      );
      const parsed = BLOCKS[type]!.schema.safeParse(own);
      if (type === "Video") {
        expect(parsed.error?.issues.map((issue) => issue.path.join("."))).toEqual(["videoId"]);
      } else {
        expect(parsed.success, type).toBe(true);
      }
    }
  });

  it("drops blocks whose stored props break the rules of spec 04, section 4.3", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const products = Array.from({ length: 49 }, (_, index) => ({
      sku: `S-${index}`,
      id: "",
      name: "",
    }));
    const tree = {
      root: { props: {} },
      content: [
        // 49 product references: above the listing maximum (#138).
        {
          type: "ProductCarousel",
          props: { ...example("acc-carousel"), id: "too-many", products },
        },
        // A price copied into content.
        {
          type: "ProductGrid",
          props: {
            ...example("acc-grid-products"),
            id: "copied-price",
            products: [{ sku: "A", id: 1, name: "A", price: 10 }],
          },
        },
        // An embed URL instead of a video ID.
        {
          type: "Video",
          props: { ...example("acc-video"), id: "url", videoId: "https://x.example/v" },
        },
        // An image path out of /media/.
        {
          type: "MediaText",
          props: {
            ...example("acc-media-text"),
            id: "traversal",
            image: {
              path: "wysiwyg/storefront/../../app/etc/env.php",
              width: 1,
              height: 1,
              alt: "",
            },
          },
        },
        // A link to a script.
        {
          type: "Banner",
          props: {
            ...example("acc-banner"),
            id: "script-link",
            action: { label: "Go", link: { kind: "url", url: "javascript:alert(1)" } },
          },
        },
        // Columns inside a column's slot survive validation, but the editor does not allow them.
        { type: "Hero", props: { id: "p3-5-hero", title: "A P3-5 Hero", subtitle: "" } },
      ],
    };
    const read = readTree(JSON.stringify(tree), 1, "test", { config: serverConfig as never });
    expect(read?.content.map((block) => block.props.id)).toEqual(["p3-5-hero"]);
    expect(read?.content[0]?.props).toMatchObject({
      eyebrow: "",
      image: null,
      primary: { label: "", link: null },
    });
    expect(warn).toHaveBeenCalledTimes(5);
    warn.mockRestore();
  });
});

describe("Hero", () => {
  it("renders its heading as an h2, its eyebrow, subtitle, image and buttons, the first filled", () => {
    const markup = html(
      <HeroView
        eyebrow="Collection"
        title="The Linen Edit"
        subtitle="Cut for warm days."
        image={{ src: "https://media.example/media/a.png", width: 8, height: 10, alt: "Scarf" }}
        primary={{ label: "Shop", href: "/e2e/types" }}
        secondary={{ label: "More", href: "https://example.com/" }}
      />,
    );
    expect(markup).toContain('data-block="hero"');
    expect(markup).toMatch(/<h2[^>]*>The Linen Edit<\/h2>/);
    expect(markup).toMatch(/<h2[^>]*class="heading text-2xl md:text-3xl"/);
    expect(markup).not.toContain("<h1");
    expect(text(markup)).toBe("Collection The Linen Edit Cut for warm days. Shop More");
    expect(markup).toContain('data-image="https://media.example/media/a.png"');
    expect(markup).toContain('data-alt="Scarf"');
    expect(markup).toMatch(/href="\/e2e\/types" class="[^"]*bg-primary/);
    expect(markup).toMatch(/href="https:\/\/example.com\/" class="[^"]*border-input/);
    expect(
      html(<HeroView title="T" subtitle="" primary={{ label: "Call", href: "tel:+15550100" }} />),
    ).toContain('href="tel:+15550100"');
  });

  it("keeps the second button outlined when the main one's link no longer resolves", () => {
    const markup = html(
      <HeroView title="T" subtitle="" secondary={{ label: "More", href: "/more" }} />,
    );
    expect(markup).toMatch(/href="\/more" class="[^"]*border-input/);
    expect(markup).not.toContain("bg-primary");
  });

  it("preloads its image, sized for its column, only when it leads the page", async () => {
    catalog.getCategoriesByUid.mockResolvedValue([]);
    catalog.getProductsBySku.mockResolvedValue([]);
    const lead = { ...puck, metadata: { store, leadBlock: "acc-hero" } };
    const first = html(await HeroServer({ ...example("acc-hero"), puck: lead }));
    expect(first).toContain('data-preload="true"');
    expect(first).toContain(
      'data-sizes="(min-width: 1440px) 797px, (min-width: 768px) 58vw, 100vw"',
    );
    const later = html(await HeroServer({ ...example("acc-hero"), puck }));
    expect(later).toContain('data-preload="false"');
  });

  it("keeps its image and preload, without the buttons, when their lookups fail (#273)", async () => {
    catalog.getCategoriesByUid.mockRejectedValue(new Error("Magento down"));
    catalog.getProductsBySku.mockRejectedValue(new Error("Magento down"));
    const lead = { ...puck, metadata: { store, leadBlock: "acc-hero" } };
    const markup = html(await HeroServer({ ...example("acc-hero"), puck: lead }));
    expect(markup).toContain('data-preload="true"');
    expect(markup).not.toContain("<a ");
  });

  it("is the page's h1 when it heads the page (D-108), named by its title as a region", async () => {
    catalog.getCategoriesByUid.mockResolvedValue([]);
    catalog.getProductsBySku.mockResolvedValue([]);
    const heads = { ...puck, metadata: { store, leadBlock: "acc-hero", headingBlock: "acc-hero" } };
    const markup = html(await HeroServer({ ...example("acc-hero"), puck: heads }));
    expect(markup).toMatch(
      /<section data-block="hero" data-band="" aria-label="[^"]+"[\s\S]*<h1 id="/,
    );
    expect(html(await HeroServer({ ...example("acc-hero"), puck }))).not.toContain("<h1");
  });

  it("is one column without an image and has no buttons without actions (P3-5's shape)", () => {
    const markup = html(<HeroView title="Title" subtitle="" />);
    expect(markup).not.toContain("md:grid-cols");
    expect(markup).not.toContain("data-image");
    expect(markup).not.toContain("<a");
  });

  it("resolves its links on the live site; a link whose product is gone renders no button", async () => {
    catalog.getCategoriesByUid.mockResolvedValue([
      { uid: TYPES.uid, id: TYPES.id, name: TYPES.name, path: "/e2e/types", image: null },
    ]);
    catalog.getProductsBySku.mockResolvedValue([]);
    const markup = html(await HeroServer({ ...example("acc-hero"), puck }));
    expect(markup).toContain('href="/e2e/types"');
    expect(text(markup)).toContain(ACCEPTANCE.heroPrimary);
    expect(text(markup)).not.toContain(ACCEPTANCE.heroSecondary);
    expect(markup).toContain(
      'data-image="https://media.example/media/wysiwyg/storefront/e2e/linen-edit.png"',
    );
    expect(catalog.getProductsBySku).toHaveBeenCalledWith(store, ["E2E-SIMPLE"]);
  });
});

describe("Hero, layout overlay (D-196)", () => {
  const image = { src: "https://media.example/media/wide.png", width: 2400, height: 1200, alt: "" };
  const phone = {
    src: "https://media.example/media/upright.png",
    width: 1200,
    height: 1500,
    alt: "",
  };
  const video = { src: "https://media.example/media/loop.webm", pause: "Pause", play: "Play" };
  const placement = { width: "full", above: "none", below: "none", className: "" } as const;

  it("draws the image across the window in 21:9 from md, the words in a panel over it", () => {
    const markup = html(
      <HeroView
        layout="overlay"
        title="The Linen Edit"
        subtitle="Cut for warm days."
        image={image}
        primary={{ label: "Shop", href: "/linen" }}
        placement={placement}
        level={1}
      />,
    );
    expect(markup).toContain('data-layout="overlay"');
    expect(markup).toMatch(/data-slot="hero-image" class="[^"]*md:aspect-\[21\/9\]/);
    expect(markup).toMatch(/data-slot="hero-panel" class="[^"]*bg-background[^"]*md:border/);
    // From md the image and the panel share one grid cell, the panel at its foot: a taller panel
    // grows the section instead of spilling over the block above (#621's review).
    expect(markup).toMatch(/data-layout="overlay"[^>]*class="[^"]*md:grid md:grid-cols-1/);
    expect(markup).toMatch(/data-slot="hero-image" class="[^"]*md:row-start-1 md:self-stretch/);
    expect(markup).toContain("md:col-start-1 md:row-start-1 md:self-end md:py-8");
    expect(markup).not.toContain("md:absolute md:inset-x-0");
    expect(markup).toMatch(/<h1[^>]*>The Linen Edit<\/h1>/);
    // The display step (D-196), as a plain class string: 40/44 on phones, 64/64 from md.
    expect(markup).toMatch(
      /<h1[^>]*class="heading text-display-sm tracking-\[-0.01em\] md:text-display"/,
    );
    // 2:1 in a 21:9 frame crops top and bottom only: the window's width from md, and on phones.
    expect(markup).toContain('data-sizes="(min-width: 768px) 100vw, 100vw"');
    expect(text(markup)).toBe("The Linen Edit Cut for warm days. Shop");
  });

  it("takes the editor's 16:9 frame, and sizes for the column when it is not across the window", () => {
    const markup = html(
      <HeroView layout="overlay" title="T" subtitle="" image={{ ...image, aspect: "16:9" }} />,
    );
    expect(markup).toContain("md:aspect-video");
    // 2:1 cropped to 16:9 is drawn 1.13 times wider from md (coverSizes rounds up); on phones it is not cropped.
    expect(markup).toContain(
      'data-sizes="(min-width: 1440px) 1555px, (min-width: 768px) 113vw, 100vw"',
    );
  });

  it("gives phones the upright image when there is one, else the wide one at its own proportions", () => {
    const withPhone = html(
      <HeroView layout="overlay" title="T" subtitle="" image={image} phoneImage={phone} />,
    );
    const art = JSON.parse(
      withPhone.match(/data-art="([^"]*)"/)![1]!.replaceAll("&quot;", '"'),
    ) as Record<string, unknown>;
    expect(art).toMatchObject({
      media: "not all and (min-width: 48rem)",
      otherwise: "(min-width: 48rem)",
      src: phone.src,
      width: 1200,
      height: 1500,
    });
    expect(html(<HeroView layout="overlay" title="T" subtitle="" image={image} />)).not.toContain(
      "data-art",
    );
  });

  it("plays no background video, and without an image is the split Hero", () => {
    expect(
      html(<HeroView layout="overlay" title="T" subtitle="" image={image} video={video} />),
    ).not.toContain("data-video-slot");
    expect(html(<HeroView layout="overlay" title="T" subtitle="" />)).not.toContain(
      'data-layout="overlay"',
    );
  });

  it("stores split by default, so a tree saved before it validates and renders as before", () => {
    const parsed = BLOCKS.Hero!.schema.parse({ id: "h", title: "T", subtitle: "" });
    expect(parsed).toMatchObject({ layout: "split", phoneImage: null });
    expect(
      BLOCKS.Hero!.schema.safeParse({ id: "h", title: "T", subtitle: "", layout: "cover" }).success,
    ).toBe(false);
  });
});

describe("Banner, size large (D-196)", () => {
  const action = { label: "Shop the sale", href: "/sale" };

  it("is a campaign band from md: a 44 px heading, 64 px above and below, the words at the foot", () => {
    const markup = html(
      <BannerView
        heading="Sale"
        text="Up to 40 % off."
        action={action}
        tone="inverse"
        size="large"
      />,
    );
    expect(markup).toContain('data-size="large"');
    expect(markup).toMatch(/<h2[^>]*class="heading text-2xl md:text-3xl"/);
    expect(markup).toContain("md:items-end");
    expect(markup).toContain("md:py-16");
    expect(markup).not.toContain("md:items-center");
  });

  it("keeps a centred heading's words and action centred from md", () => {
    const markup = html(
      <BannerView
        heading="Sale"
        text="Up to 40 % off."
        action={action}
        tone="inverse"
        size="large"
        headingStyle={{ ...DEFAULT_HEADING, align: "center" }}
      />,
    );
    expect(markup).toContain("md:items-center");
    expect(markup).not.toContain("md:items-end");
    expect(markup).toContain("md:flex-col");
    expect(markup).toContain("md:py-16");
  });

  it("stores the standard size by default, so a saved banner looks as before", () => {
    const markup = html(<BannerView heading="Sale" text="" action={action} tone="inverse" />);
    expect(markup).not.toContain("data-size");
    expect(markup).toMatch(/<h2[^>]*class="heading text-2xl"/);
    expect(markup).toContain("md:items-center");
    expect(markup).not.toContain("md:py-16");
    const parsed = bannerSchema.parse({
      id: "b",
      heading: "Sale",
      text: "",
      action: { label: "", link: null },
      tone: "muted",
    });
    expect(parsed).toMatchObject({ size: "default" });
    expect(bannerSchema.safeParse({ ...parsed, size: "huge" }).success).toBe(false);
  });
});

describe("Hero video (#227)", () => {
  const video = {
    src: "https://media.example/media/loop.webm",
    pause: "Pause it",
    play: "Play it",
  };
  const image = { src: "https://media.example/media/a.png", width: 8, height: 10, alt: "Scarf" };

  it("sends no video in the HTML: the slot mounts the player after load, over the poster", () => {
    const markup = html(<HeroView title="T" subtitle="" image={image} video={video} />);
    expect(markup).toContain("data-image=");
    expect(markup).not.toContain("<video");
    expect(markup).not.toContain("hero-video-pause");
  });

  it("is a muted loop that loads nothing and stays hidden until it plays", () => {
    const markup = html(<HeroVideo src={video.src} labels={video} />);
    const tag = markup.match(/<video[^>]*>/)?.[0] ?? "";
    expect(tag).toContain('preload="none"');
    expect(tag).toContain("loop");
    expect(tag).toContain('aria-hidden="true"');
    expect(tag).not.toContain("src=");
    expect(tag).not.toContain("autoPlay");
    expect(tag).toMatch(/class="[^"]*hidden[^"]*lg:block[^"]*invisible/);
    // The Pause button shows only once the video plays.
    expect(markup).not.toContain("hero-video-pause");
  });

  it("has a video only over a poster image", () => {
    const slots = (element: ReactElement) => html(element).match(/data-video-slot/g)?.length ?? 0;
    expect(slots(<HeroView title="T" subtitle="" image={image} video={video} />)).toBe(1);
    expect(slots(<HeroView title="T" subtitle="" video={video} />)).toBe(0);
  });

  it("is a stored path under the upload folder, MP4 or WebM, and optional", () => {
    const hero = BLOCKS.Hero!.schema;
    const base = example("acc-hero");
    expect(hero.safeParse(base).success).toBe(true);
    expect(hero.safeParse({ ...base, video: null }).success).toBe(true);
    const { video: _video, ...older } = base;
    expect(hero.parse(older)).toMatchObject({ video: null });
    for (const path of ["wysiwyg/storefront/ab/loop.mp4", "wysiwyg/storefront/ab/loop.webm"]) {
      expect(hero.safeParse({ ...base, video: { path } }).success, path).toBe(true);
    }
    for (const video of [
      { path: "wysiwyg/storefront/ab/loop.mov" },
      { path: "catalog/product/loop.mp4" },
      { path: "wysiwyg/storefront/../loop.mp4" },
      { path: "wysiwyg/storefront/ab/loop.mp4", url: "https://cdn.example/loop.mp4" },
      "wysiwyg/storefront/ab/loop.mp4",
    ]) {
      expect(hero.safeParse({ ...base, video }).success, JSON.stringify(video)).toBe(false);
    }
  });

  it("plays the stored video from the media host on the live site, its button named in the store's language", async () => {
    catalog.getCategoriesByUid.mockResolvedValue([]);
    catalog.getProductsBySku.mockResolvedValue([]);
    const element = await HeroServer({ ...example("acc-hero"), puck });
    expect(element.props.video).toEqual({
      src: "https://media.example/media/wysiwyg/storefront/e2e/hero-loop.webm",
      pause: "Pause background video",
      play: "Play background video",
    });
    const without = await HeroServer({ ...example("acc-hero"), image: null, puck });
    expect(without.props.video).toBeNull();
  });

  it("keeps the Hero and its image when the store's config cannot be read, without the video", async () => {
    catalog.getCategoriesByUid.mockResolvedValue([]);
    catalog.getProductsBySku.mockResolvedValue([]);
    const { getStoreConfig } = await import("@/lib/store/server");
    vi.mocked(getStoreConfig).mockRejectedValueOnce(new Error("Magento down"));
    const element = await HeroServer({ ...example("acc-hero"), puck });
    expect(element.props.video).toBeNull();
    expect(element.props.image).not.toBeNull();
  });
});

describe("Image (P3-12)", () => {
  const image = {
    path: "wysiwyg/storefront/a2/linen-a2c86f20a7d607aa.jpg",
    width: 64,
    height: 40,
    alt: "Linen",
  };

  it("shows the image at its column's width with its caption, and nothing without an image", () => {
    const markup = html(
      <ImageView
        image={{ src: "https://media.example/media/x.jpg", width: 64, height: 40, alt: "Linen" }}
        caption=" Washed linen "
        href={null}
      />,
    );
    expect(markup).toContain('data-block="image"');
    expect(markup).toContain('data-image="https://media.example/media/x.jpg"');
    expect(markup).toContain('data-alt="Linen"');
    expect(markup).toContain('data-sizes="(min-width: 1440px) 1376px, 100vw"');
    expect(markup).toContain("<figcaption");
    expect(text(markup)).toBe("Washed linen");
    expect(markup).not.toContain("<a ");
    expect(html(<ImageView image={null} caption="x" href={null} />)).toBe("");
  });

  it("links the image when its link resolves, and leaves the link off when it does not", async () => {
    const linked = html(
      await ImageServer({
        puck,
        id: "i",
        image,
        caption: "",
        link: { kind: "url", url: "/linen" },
      } as Loose),
    );
    expect(linked).toContain('href="/linen"');
    expect(linked).toContain(
      'data-image="https://media.example/media/wysiwyg/storefront/a2/linen-a2c86f20a7d607aa.jpg"',
    );
    expect(linked).not.toContain("<figcaption");

    catalog.getProductsBySku.mockResolvedValue([]);
    const gone = html(
      await ImageServer({
        puck,
        id: "i",
        image,
        caption: "",
        link: { kind: "product", sku: "GONE", id: 1, name: "Gone" },
      } as Loose),
    );
    expect(gone).toContain("data-image=");
    expect(gone).not.toContain("<a ");
  });

  it("preloads its image when it leads the page, and only then (#273)", async () => {
    const props = { id: "i", image, caption: "", link: null };
    const lead = { ...puck, metadata: { store, leadBlock: "i" } };
    expect(html(await ImageServer({ ...props, puck: lead } as Loose))).toContain(
      'data-preload="true"',
    );
    expect(html(await ImageServer({ ...props, puck } as Loose))).toContain('data-preload="false"');
  });

  it("keeps the image and its preload when its link's lookup fails, without the link (#273)", async () => {
    catalog.getProductsBySku.mockRejectedValue(new Error("Magento down"));
    const markup = html(
      await ImageServer({
        id: "i",
        image,
        caption: "",
        link: { kind: "product", sku: "SKU", id: 1, name: "Shirt" },
        puck: { ...puck, metadata: { store, leadBlock: "i" } },
      } as Loose),
    );
    expect(markup).toContain('data-preload="true"');
    expect(markup).not.toContain("<a ");
  });

  it("accepts what Convert to visual writes and refuses a caption over 300 characters", () => {
    const schema = BLOCKS.Image!.schema;
    expect(schema.safeParse({ id: "Image-1", image, caption: "", link: null }).success).toBe(true);
    expect(
      schema.safeParse({ id: "Image-1", image, caption: "c".repeat(301), link: null }).success,
    ).toBe(false);
  });
});

describe("BrandStrip (D-196)", () => {
  const labels = { list: "Brands" };
  const brands = [
    { label: "Northlane", href: "/n" },
    { label: "Atelier Vale", href: "/a" },
    { label: "Common Thread", href: "/c" },
  ];

  it("draws each brand once in a still grid under its heading, with no motion and no Pause control", () => {
    const markup = html(<BrandStripView heading="Our brands" brands={brands} labels={labels} />);
    expect(markup).toContain('data-block="brand-strip"');
    // The heading carries its anchor; the section is named by its text (D-108, #311's review).
    expect(markup).toContain('<h2 id="our-brands"');
    expect(markup).toContain('aria-label="Our brands"');
    // The list takes no name of its own: the section's heading names it, as the board draws it.
    expect(markup).not.toContain('aria-label="Brands"');
    expect(markup).toMatch(/<h2 id="our-brands" class="heading text-xl self-start"/);
    expect(markup.match(/<li /g)).toHaveLength(3);
    expect(markup.match(/<a /g)).toHaveLength(3);
    expect(markup).not.toContain("aria-hidden");
    expect(markup).not.toContain("<button");
    expect(markup).not.toMatch(/animate-/);
    // Three brands fill their row from md; two to a row on phones.
    expect(markup).toContain("md:grid-cols-3");
    expect(markup).toContain("grid-cols-2");
  });

  it("shows at most 48 brands, six to a row from md", () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ label: `B${i}`, href: `/${i}` }));
    const markup = html(<BrandStripView heading="" brands={many} labels={labels} />);
    expect(markup.match(/<li /g)).toHaveLength(48);
    expect(markup).toContain("md:grid-cols-6");
  });

  it("renders nothing without brands", () => {
    expect(html(<BrandStripView heading="Our brands" brands={[]} labels={labels} />)).toBe("");
  });

  it("links each brand to the search for its name, filtered to the brand", () => {
    expect(brandHref({ label: "Atelier Vale", value: "57" })).toBe(
      "/search?q=Atelier%20Vale&brand=57",
    );
    // The search page applies no filter without a query it accepts (3 characters at least).
    expect(brandHref({ label: "3M", value: "60" })).toBeNull();
    const markup = html(
      <BrandStripView
        heading=""
        brands={[{ label: "3M", href: null }, ...brands.slice(0, 1)]}
        labels={labels}
      />,
    );
    expect(markup).toMatch(/<span class="heading[^"]*">3M<\/span>/);
    expect(markup).toContain('href="/n"');
  });

  it("reads the store's brands on the live site", async () => {
    catalog.getBrands.mockResolvedValue([
      { label: "Northlane", value: "56" },
      { label: "Atelier Vale", value: "57" },
    ]);
    const markup = html(await BrandStripServer({ ...example("acc-brand-strip"), puck }));
    expect(catalog.getBrands).toHaveBeenCalledWith(store);
    expect(markup).toContain('href="/search?q=Northlane&amp;brand=56"');
    expect(text(markup)).toContain("Our brands Northlane Atelier Vale");
  });
});

describe("links", () => {
  it("resolve a product to its current URL key, a category to its path, a CMS page and a URL as stored", async () => {
    catalog.getProductsBySku.mockResolvedValueOnce([tile("E2E-SIMPLE", 1)]);
    expect(
      await resolveHref(store, { kind: "product", sku: "E2E-SIMPLE", id: 925, name: "S" }),
    ).toBe("/e2e-simple");
    catalog.getCategoriesByUid.mockResolvedValueOnce([]);
    expect(await resolveHref(store, { kind: "category", ...PAGING })).toBeNull();
    expect(
      await resolveHref(store, { kind: "cms", id: 3, identifier: "about us/team", title: "" }),
    ).toBe("/about%20us/team");
    expect(await resolveHref(store, { kind: "url", url: "https://example.com/x" })).toBe(
      "https://example.com/x",
    );
    expect(await resolveHref(store, null)).toBeNull();
  });
});

describe("RichText", () => {
  it("renders the stored HTML through the sanitiser: headings and formatting kept, scripts dropped", () => {
    const markup = html(RichTextServer({ ...example("acc-rich-text"), puck })!);
    expect(markup).toContain('data-block="rich-text"');
    // Its heading carries its anchor (D-108).
    expect(markup).toContain(`<h2 id="delivery">${ACCEPTANCE.richTextHeading}</h2>`);
    expect(markup).toContain("<strong>two to four</strong>");
    expect(markup).not.toContain("script");
  });

  it("renders nothing for empty text", () => {
    expect(RichTextServer({ id: "r", body: "", background: "default", puck })).toBeNull();
  });
});

describe("MediaText", () => {
  it("splits the text into paragraphs, puts the image last when asked and renders its button", () => {
    const markup = html(
      <MediaTextView
        image={{ src: "https://media.example/media/a.png", width: 3, height: 2, alt: "" }}
        imagePosition="end"
        heading="Studio"
        text={"First paragraph.\n\nSecond paragraph."}
        action={{ label: "Visit", href: "/e2e-cms" }}
      />,
    );
    expect(markup).toMatch(/<h2[^>]*>Studio<\/h2>/);
    expect(markup.match(/<p /g)).toHaveLength(2);
    expect(markup).toContain("md:order-last");
    expect(markup).toContain('href="/e2e-cms"');
  });

  it("lists its products with Magento's prices, read by SKU, only when it has products (DS-11)", async () => {
    const services = [
      { ...tile("STU-SRV-01", 15), name: "Alterations Service" },
      {
        ...tile("STU-SRV-02", 16),
        name: "Styling",
        price: { minimum: 90, maximum: 120, regular: 90 },
      },
    ];
    catalog.getProductsBySku.mockResolvedValue(services);
    catalog.getCategoriesByUid.mockResolvedValue([]);
    const props = {
      ...example("acc-media-text"),
      products: [
        { sku: "STU-SRV-01", id: 15, name: "Alterations Service" },
        { sku: "STU-SRV-02", id: 16, name: "Styling" },
      ],
    };
    const markup = html(await MediaTextServer({ ...props, puck }));
    expect(catalog.getProductsBySku).toHaveBeenCalledWith(store, ["STU-SRV-01", "STU-SRV-02"]);
    expect(markup).toContain('data-slot="media-text-prices"');
    expect(text(markup)).toContain("Alterations Service $25.00");
    expect(text(markup)).toContain("Styling From $90.00");
    catalog.getProductsBySku.mockClear();
    const plain = html(await MediaTextServer({ ...example("acc-media-text"), products: [], puck }));
    expect(catalog.getProductsBySku).not.toHaveBeenCalled();
    expect(plain).not.toContain("media-text-prices");
    expect(html(<ProductPrices products={[]} money={money} t={t} />)).toBe("");
  });

  it("keeps its image, words and button when its products cannot be read (#311's review)", async () => {
    catalog.getProductsBySku.mockRejectedValue(new Error("Magento down"));
    catalog.getCategoriesByUid.mockResolvedValue([]);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const props = {
      ...example("acc-media-text"),
      products: [{ sku: "STU-SRV-01", id: 15, name: "Alterations Service" }],
    };
    const markup = html(await MediaTextServer({ ...props, puck }));
    expect(markup).toContain('data-block="media-text"');
    expect(markup).not.toContain("media-text-prices");
    expect(errors).toHaveBeenCalled();
    errors.mockRestore();
  });

  it("validates trees saved before its products (DS-11)", () => {
    const { products: _products, ...older } = { ...example("acc-media-text"), products: [] };
    expect(BLOCKS.MediaText!.schema.parse(older)).toMatchObject({ products: [] });
  });

  it("has only its text without an image", () => {
    const markup = html(
      <MediaTextView image={null} imagePosition="start" heading="H" text="T" action={null} />,
    );
    expect(markup).not.toContain("media-text-image");
    expect(markup).not.toContain("data-image");
  });
});

describe("ProductCarousel", () => {
  it("renders a card per product in a list named by its heading, with previous and next buttons", () => {
    const markup = html(
      <ProductCarouselView
        heading="New in"
        products={[tile("A", 1), tile("B", 2)]}
        viewAll={{ label: "View all", href: "/e2e/types" }}
        money={money}
        t={t}
      />,
    );
    expect(markup).toContain('data-block="product-carousel"');
    expect(markup).toContain('aria-label="New in"');
    expect(markup.match(/data-slot="product-card"/g)).toHaveLength(2);
    expect(markup).toContain(`aria-label="${en.blocks.productCarousel.previous}"`);
    expect(markup).toContain(`aria-label="${en.blocks.productCarousel.next}"`);
    expect(markup).toContain('href="/e2e/types"');
    expect(text(markup)).toContain("$25.00");
  });

  it("renders nothing when none of its products is left", () => {
    expect(
      html(<ProductCarouselView heading="H" products={[]} viewAll={null} money={money} t={t} />),
    ).toBe("");
  });

  it("reads its products by SKU on the live site, in its order", async () => {
    catalog.getProductsBySku.mockResolvedValueOnce([tile("E2E-SIMPLE", 1), tile("E2E-BUNDLE", 2)]);
    const markup = html(await ProductCarouselServer({ ...example("acc-carousel"), puck }));
    expect(catalog.getProductsBySku).toHaveBeenCalledWith(store, [
      "E2E-SIMPLE",
      "E2E-CONFIG",
      "E2E-NO-SUCH-SKU",
      "E2E-BUNDLE",
    ]);
    expect(markup.match(/data-sku="([^"]+)"/g)).toEqual([
      'data-sku="E2E-SIMPLE"',
      'data-sku="E2E-BUNDLE"',
    ]);
    expect(text(markup)).not.toContain("A product that was deleted");
  });
});

describe("ProductGrid", () => {
  it("renders a card per product, or nothing", () => {
    const markup = html(
      <ProductGridView heading="Picked" products={[tile("A", 1)]} money={money} t={t} />,
    );
    expect(markup).toContain('data-block="product-grid"');
    expect(markup).toMatch(/<h2[^>]*>Picked<\/h2>/);
    expect(markup.match(/data-slot="product-card"/g)).toHaveLength(1);
    expect(html(<ProductGridView heading="H" products={[]} money={money} t={t} />)).toBe("");
  });

  it("shows the editor's placeholder cards for a category, at most eight", () => {
    const markup = html(<ProductGridPlaceholder heading="H" count={48} />);
    expect(markup.match(/data-slot="product-card-placeholder"/g)).toHaveLength(8);
    expect(markup.match(/aria-busy/g)).toHaveLength(1);
  });

  it("reads the chosen products by SKU, or the category's products in its order", async () => {
    catalog.getProductsBySku.mockResolvedValueOnce([tile("E2E-VIRTUAL", 1)]);
    await ProductGridServer({ ...example("acc-grid-products"), puck });
    expect(catalog.getProductsBySku).toHaveBeenCalledWith(store, ["E2E-VIRTUAL", "E2E-DOWNLOAD"]);
    catalog.getCategoryBlockProducts.mockResolvedValueOnce([tile("E2E-PAGE-25", 2)]);
    const markup = html(await ProductGridServer({ ...example("acc-grid-category"), puck }));
    expect(catalog.getCategoryBlockProducts).toHaveBeenCalledWith(store, "Mzg=", "price-desc", 4);
    expect(markup).toContain('data-sku="E2E-PAGE-25"');
  });
});

describe("CategoryTiles", () => {
  it("links each tile to the category's path with its name and image", async () => {
    catalog.getCategoriesByUid.mockResolvedValueOnce([
      { uid: "Mzc=", id: 37, name: "Types", path: "/e2e/types", image: null },
      {
        uid: "Mzg=",
        id: 38,
        name: "Paging",
        path: "/e2e/paging",
        image: { url: "https://media.example/media/c.jpg", label: "Paging" },
      },
    ]);
    const markup = html(await CategoryTilesServer({ ...example("acc-tiles"), puck }));
    expect(catalog.getCategoriesByUid).toHaveBeenCalledWith(store, ["Mzc=", "Mzg="]);
    expect(markup).toMatch(/<h2[^>]*>Shop by category<\/h2>/);
    expect(markup).toContain('href="/e2e/types"');
    expect(markup).toContain('href="/e2e/paging"');
    expect(markup.match(/data-image=/g)).toHaveLength(1);
    expect(text(markup)).toBe("Shop by category Types Paging");
    expect(html(<CategoryTilesView heading="H" categories={[]} />)).toBe("");
  });
});

describe("SpecTable", () => {
  it("heads columns and rows, pads short rows and cuts long ones to the columns", () => {
    const markup = html(
      <SpecTableView
        heading="Size guide"
        caption="In centimetres."
        columns={[{ label: "Size" }, { label: "Bust" }]}
        rows={[
          { cells: [{ value: "XS" }] },
          { cells: [{ value: "S" }, { value: "84" }, { value: "x" }] },
        ]}
      />,
    );
    expect(markup).toContain('<th scope="col"');
    expect(markup.match(/<th scope="row"/g)).toHaveLength(2);
    expect(markup.match(/<td /g)).toHaveLength(2);
    expect(markup).not.toContain(">x<");
    // The caption is the note under the table's box, and describes the table.
    const described = markup.match(
      /<table aria-label="Size guide" aria-describedby="([^"]+)"/,
    )?.[1];
    expect(described).toBeTruthy();
    expect(markup).toContain(`<p id="${described}"`);
    expect(text(markup)).toContain("In centimetres.");
    expect(
      html(<SpecTableView heading="H" caption="" columns={[{ label: "A" }]} rows={[]} />),
    ).toBe("");
  });
});

describe("Banner", () => {
  it("renders its tone's surface, heading, text and button", () => {
    const markup = html(
      <BannerView
        heading="Sale"
        text="Up to 40% off."
        action={{ label: "Shop", href: "/s" }}
        tone="signal"
      />,
    );
    expect(markup).toContain('data-tone="signal"');
    expect(markup).toContain("bg-primary text-primary-foreground");
    expect(markup).toMatch(/<h2[^>]*>Sale<\/h2>/);
    expect(markup).toContain('href="/s"');
    expect(html(<BannerView heading="H" text="" action={null} tone="inverse" />)).toContain(
      "bg-foreground text-background",
    );
  });
});

describe("UspBar", () => {
  it("lists its promises with decorative icons in a named region", () => {
    const markup = html(
      <UspBarView
        label="Our promises"
        items={[
          { icon: "truck", text: "Free delivery" },
          { icon: "lock", text: "Secure payment" },
        ]}
      />,
    );
    expect(markup).toContain('aria-label="Our promises"');
    expect(markup.match(/<li /g)).toHaveLength(2);
    expect(markup.match(/<svg[^>]*aria-hidden="true"/g)).toHaveLength(2);
    expect(html(<UspBarView label="L" items={[]} />)).toBe("");
  });
});

describe("leadsWithImage (#273)", () => {
  const image = { path: "wysiwyg/storefront/demo/sale.png", width: 2400, height: 1200, alt: "" };
  const content = (...blocks: Item[]) => ({
    json: JSON.stringify({ root: { props: {} }, content: blocks }),
    schemaVersion: 1,
  });
  const imageBlock = (id: string, withImage = true) => ({
    type: "Image",
    props: { id, image: withImage ? image : null, caption: "", link: null },
  });
  const rich = { type: "RichText", props: { id: "r", body: "<p>Sale</p>" } };

  it("is true when the lead block is an Image block or a Hero with an image", () => {
    expect(leadsWithImage(content(imageBlock("a"), rich), "t")).toBe(true);
    expect(leadsWithImage(content(rich, imageBlock("b")), "t")).toBe(true);
    expect(
      leadsWithImage(
        content(imageBlock("empty", false), {
          type: "Hero",
          props: { id: "h", title: "Sale", subtitle: "", image },
        }),
        "t",
      ),
    ).toBe(true);
    expect(
      leadsWithImage(
        content({ type: "Hero", props: { id: "h", title: "Sale", subtitle: "", image } }),
        "t",
      ),
    ).toBe(true);
  });

  it("is false for a lead block without an image or one that preloads nothing, and for no tree", () => {
    expect(leadsWithImage(content(imageBlock("c", false), rich), "t")).toBe(false);
    expect(
      leadsWithImage(
        content({ type: "Hero", props: { id: "h", title: "Sale", subtitle: "" } }),
        "t",
      ),
    ).toBe(false);
    expect(
      leadsWithImage(
        content({
          type: "ProductCarousel",
          props: { id: "p", heading: "New", products: [], viewAll: { label: "", link: null } },
        }),
        "t",
      ),
    ).toBe(false);
    expect(leadsWithImage(content(rich), "t")).toBe(false);
    expect(leadsWithImage({ json: "not json", schemaVersion: 1 }, "t")).toBe(false);
  });
});

// Base UI writes `hidden="until-found"` once hydrated; the server's HTML has the answers, hidden.
describe("the page's heading from a leading Hero (D-108)", () => {
  const tree = (title: string) => ({
    json: JSON.stringify({
      root: { props: {} },
      content: [
        { type: "UspBar", props: { id: "u", items: [{ icon: "check", text: "Free" }] } },
        { type: "Hero", props: { id: "h", title, subtitle: "" } },
      ],
    }),
    schemaVersion: 1,
  });
  const metadataOf = (element: ReactElement) => {
    const children = (element.props as { children: ReactElement[] }).children;
    return {
      hidden: children[0],
      metadata: (children[1]!.props as { metadata: Record<string, unknown> }).metadata,
    };
  };

  it("hands the h1 to a Hero with a title, and keeps the hidden h1 otherwise (#311's review)", () => {
    const titled = metadataOf(
      CmsContent({
        content: tree("The Linen Edit"),
        source: "t",
        store,
        heading: "Shop",
      }) as ReactElement,
    );
    expect(titled.hidden).toBeNull();
    expect(titled.metadata).toMatchObject({ headingBlock: "h", heading: "Shop" });
    const blank = metadataOf(
      CmsContent({ content: tree("  "), source: "t", store, heading: "Shop" }) as ReactElement,
    );
    expect(blank.metadata.headingBlock).toBeUndefined();
    expect(html(blank.hidden as ReactElement)).toBe('<h1 class="sr-only">Shop</h1>');
  });
});

describe("LinkList on a page (D-108)", () => {
  it("is the CmsPage boards' box: a named region whose links sit in one wrapping row", () => {
    const links = [
      { label: "Delivery", href: "#delivery" },
      { label: "Contact", href: "/contact" },
    ];
    const box = html(<LinkListView heading="On this page" links={links} variant="box" />);
    expect(box).toMatch(
      /<nav data-block="link-list" aria-label="On this page" class="[^"]*border-dashed/,
    );
    expect(box).not.toContain("<h2");
    expect(box).toContain('<ul role="list" class="contents">');
    expect(box).toContain('href="#delivery"');
    // The footer's column keeps its heading.
    expect(html(<LinkListView heading="Help" links={links} />)).toContain("<h2");
  });
});

describe("block headings' anchors (D-108)", () => {
  it("give a block's heading its text's anchor, the region named by it", () => {
    expect(
      html(
        <SpecTableView
          heading="Size guide: women's clothing"
          caption=""
          columns={[{ label: "A" }]}
          rows={[{ cells: [{ value: "1" }] }]}
        />,
      ),
    ).toContain('id="size-guide-womens-clothing"');
    expect(
      html(<FaqView heading="Questions" items={[{ question: "Q?", answer: "A." }]} />),
    ).toContain('<h2 id="questions"');
    const banner = html(<BannerView heading="Sale" text="" action={null} tone="muted" />);
    // Named by its text, not by the id another "Sale" heading could share (#311's review).
    expect(banner).toContain('aria-label="Sale"');
    expect(banner).toContain('<h2 id="sale"');
  });
});

describe("Faq", () => {
  it("renders each question as an accordion trigger, with its answer in the server's HTML while closed", () => {
    const markup = html(<FaqView {...example("acc-faq")} />);
    expect(markup).toContain('data-block="faq"');
    expect(markup.match(/data-slot="accordion-trigger"/g)).toHaveLength(2);
    expect(text(markup)).toContain(ACCEPTANCE.faqQuestion);
    expect(text(markup)).toContain(ACCEPTANCE.faqAnswer);
    expect(markup.match(/data-slot="accordion-content"/g)).toHaveLength(2);
    expect(html(<FaqView heading="H" items={[]} />)).toBe("");
  });

  it("opens the first question, as the CmsPage boards draw it, and animates no height (DS-11)", () => {
    const markup = html(<FaqView {...example("acc-faq")} />);
    const expanded = [...markup.matchAll(/aria-expanded="(true|false)"/g)].map((match) => match[1]);
    expect(expanded).toEqual(["true", "false"]);
    expect(markup).not.toContain("animate-accordion");
  });

  it("keeps each question a heading around its button (#277's review)", () => {
    const markup = html(<FaqView {...example("acc-faq")} />);
    expect(markup.match(/<h3[^>]*><button[^>]*data-slot="accordion-trigger"/g)).toHaveLength(2);
  });

  it("draws the same questions without client code as the frame before its code has loaded (#277)", () => {
    const markup = html(<FaqFrame items={example("acc-faq").items} />);
    const items = markup.match(/<details[^>]*>/g) ?? [];
    expect(items.map((item) => / open=""/.test(item))).toEqual([true, false]);
    // One open at a time, as the accordion: every item shares one name.
    const names = items.map((item) => / name="([^"]+)"/.exec(item)?.[1]);
    expect(new Set(names).size).toBe(1);
    expect(names[0]).toBeTruthy();
    // No `aria-expanded` attribute: a summary's state is the browser's (the icon's classes name it).
    expect(markup).not.toMatch(/ aria-expanded="/);
    const ids = [...markup.matchAll(/<summary[^>]* id="([^"]+)"/g)].map((match) => match[1]);
    const labels = [...markup.matchAll(/role="region" aria-labelledby="([^"]+)"/g)].map(
      (m) => m[1],
    );
    expect(labels).toEqual(ids);
  });

  // Review of #236: Puck's Add makes an item with an empty question; it must not drop the block.
  it("keeps the block when one item is still empty, and leaves that item out", () => {
    const tree = {
      root: { props: {} },
      content: [
        {
          type: "Faq",
          props: {
            id: "faq",
            heading: "",
            items: [
              { question: "Shown?", answer: "Yes." },
              { question: "", answer: "" },
            ],
          },
        },
        {
          type: "UspBar",
          props: {
            id: "usp",
            items: [
              { icon: "check", text: "" },
              { icon: "truck", text: "Fast" },
            ],
          },
        },
        {
          type: "Video",
          props: { id: "video", title: "", provider: "vimeo", videoId: "76979871", poster: null },
        },
      ],
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const read = readTree(JSON.stringify(tree), 1, "test", { config: serverConfig as never });
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
    expect(read?.content.map((block) => block.type)).toEqual(["Faq", "UspBar", "Video"]);
    const faq = html(<FaqView heading="" items={tree.content[0]!.props.items as never} />);
    expect(faq.match(/data-slot="accordion-trigger"/g)).toHaveLength(1);
    const usp = html(<UspBarView label="L" items={tree.content[1]!.props.items as never} />);
    expect(usp.match(/<li /g)).toHaveLength(1);
    expect(html(<UspBarView label="L" items={[{ icon: "check", text: " " }]} />)).toBe("");
  });
});

describe("Video", () => {
  it("shows a play button over the poster and loads nothing from the host until pressed", () => {
    const markup = html(
      <VideoPlayer
        title="How it is made"
        src={embedUrl("youtube", "aqz-KE-bpKQ")}
        poster={{ src: "https://media.example/media/p.png", width: 16, height: 9, alt: "" }}
        playLabel="Play video: How it is made"
      />,
    );
    expect(markup).toContain("<button");
    expect(markup).toContain("Play video: How it is made");
    expect(markup).not.toContain("<iframe");
    expect(markup).not.toContain("youtube");
  });

  it('names a video without a title "Video" on the live site', async () => {
    const markup = html(
      await VideoServer({
        id: "v",
        title: " ",
        provider: "youtube",
        videoId: "aqz-KE-bpKQ",
        poster: null,
        puck,
      }),
    );
    expect(markup).toContain("Play video: Video");
  });

  it("plays from YouTube's privacy-enhanced host or Vimeo without tracking", () => {
    expect(embedUrl("youtube", "aqz-KE-bpKQ")).toBe(
      "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?autoplay=1&rel=0",
    );
    expect(embedUrl("vimeo", "76979871")).toBe(
      "https://player.vimeo.com/video/76979871?autoplay=1&dnt=1",
    );
  });
});

describe("Columns", () => {
  const columns = (layout: "halves" | "thirds") =>
    html(
      <ColumnsView layout={layout}>
        {[<p key="a">A</p>, <p key="b">B</p>, <p key="c">C</p>]}
      </ColumnsView>,
    );

  it("shows two columns, or three in the thirds layout", () => {
    expect(text(columns("halves"))).toBe("A B");
    expect(columns("halves")).toContain("md:grid-cols-2");
    expect(text(columns("thirds"))).toBe("A B C");
  });

  it("renders each slot's blocks on the live site", () => {
    const render = serverConfig.components.Columns.render as (props: unknown) => ReactElement;
    const slot =
      (label: string) =>
      ({ className }: { className?: string }): ReactNode => (
        <div className={className}>{label}</div>
      );
    const markup = html(
      render({
        layout: "wide-end",
        first: slot("first"),
        second: slot("second"),
        third: slot("third"),
        puck,
      }),
    );
    expect(text(markup)).toBe("first second");
    expect(markup).toContain('data-layout="wide-end"');
  });
});

describe("the editor's renders", () => {
  const metadata = { mediaOrigin: "https://media.example", money };
  const editorPuck = { ...puck, metadata, isEditing: true };
  const render = (type: string, props: Record<string, unknown>) => {
    const component = (
      editorConfig.components as Record<string, { render: (p: never) => ReactElement }>
    )[type];
    return html(component!.render({ ...props, puck: editorPuck } as never));
  };

  it("renders every acceptance example with preview data from its references", () => {
    for (const block of blocks.filter((b) => b.type !== "Columns" && b.type !== "RichText")) {
      expect(render(block.type, block.props), block.type).not.toBe("");
    }
    expect(text(render("Hero", example("acc-hero")))).toContain(ACCEPTANCE.heroTitle);
    // Products from the stored references: names, no prices.
    const carousel = render("ProductCarousel", example("acc-carousel"));
    expect(carousel.match(/data-slot="product-card"/g)).toHaveLength(4);
    expect(text(carousel)).toContain("A product that was deleted");
    expect(text(carousel)).not.toContain("$");
    expect(render("CategoryTiles", example("acc-tiles"))).toContain('href="/e2e/types"');
    const grid = render("ProductGrid", example("acc-grid-category"));
    expect(grid.match(/data-slot="product-card-placeholder"/g)).toHaveLength(4);
  });

  it("shows a placeholder for a block that would render nothing yet", () => {
    for (const [type, props] of [
      ["ProductCarousel", { heading: "", products: [], viewAll: { label: "", link: null } }],
      ["ProductGrid", { ...example("acc-grid-category"), category: [] }],
      ["CategoryTiles", { heading: "", categories: [] }],
      ["Faq", { heading: "", items: [] }],
      ["UspBar", { items: [] }],
      ["BrandStrip", { heading: "Our brands" }],
    ] as const) {
      expect(render(type, props), type).toContain("data-editor-empty");
    }
  });

  it("names the references the editor's lookup did not find, above the block", () => {
    const refs = [
      { sku: "A-1", id: 1, name: "Shirt" },
      { sku: "b-2", id: 2, name: "Dress" },
    ];
    const names = missingNames(
      refs,
      ["B-2"],
      (ref) => ref.sku,
      (ref) => `${ref.name} (${ref.sku})`,
    );
    expect(names).toEqual(["Dress (b-2)"]);
    const markup = html(
      <EditorMissing names={names}>
        <p>block</p>
      </EditorMissing>,
    );
    expect(markup).toContain('role="status"');
    expect(text(markup)).toBe(
      "Not shown on the shop, missing or disabled in Magento: Dress (b-2) block",
    );
    expect(
      html(
        <EditorMissing names={[]}>
          <p>block</p>
        </EditorMissing>,
      ),
    ).toBe("<p>block</p>");
  });
});
