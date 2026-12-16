import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { BLOCKS } from "@/blocks/registry";
import { imageSchema } from "@/blocks/fields/schema";
import { coverSizes, blockImage } from "@/blocks/shared/media";
import { backgroundOf, headingOptions, surface } from "@/blocks/shared/options";
import { IMAGE_SIZES } from "@/lib/image/sizes";
import { ACCEPTANCE_TREE } from "@/tests/fixtures/cms/acceptance-tree";

// #331's options (D-137): a heading's level and alignment, a section block's background, an image's
// focal point and frame, a button's style. Each is a choice from the design system with a default
// that is the look before it (`cms-unchanged.test.tsx` holds the markup byte for byte); only the
// design system's values validate, and only where the block draws them.

vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) => <a {...props} />,
}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, useRouter: () => ({}) }));
vi.mock("@/blocks/Hero/lazy", () => ({ LazyHeroVideo: () => null }));
vi.mock("@/blocks/Faq/lazy", () => ({ LazyFaq: () => null }));
vi.mock("@/components/ui/image", () => ({
  Image: ({ sizes, style, preload }: Record<string, unknown>) => (
    <span
      data-sizes={sizes as string}
      data-position={(style as { objectPosition?: string } | undefined)?.objectPosition}
      data-preload={String(Boolean(preload))}
    />
  ),
}));
vi.mock("@/lib/config/env", () => ({
  env: { magentoMediaOrigin: "https://media.example", storefrontOrigin: "https://shop.example" },
  currentDeployment: () => "local",
}));
vi.mock("@/lib/catalog/server", () => ({}));
vi.mock("@/lib/store/server", () => ({}));

const { editorConfig } = await import("@/blocks/config.editor");
const { HeroView } = await import("@/blocks/Hero/view");
const { MediaTextView } = await import("@/blocks/MediaText/view");
const { BannerView } = await import("@/blocks/Banner/view");
const { FaqView } = await import("@/blocks/Faq/view");
const { RichTextView } = await import("@/blocks/RichText/view");
const { PromoView } = await import("@/blocks/Promo/view");
const { ProductsHeader } = await import("@/blocks/shared/products-header");
const { ProductCarouselView } = await import("@/blocks/ProductCarousel/view");
const { HeroVideo } = await import("@/blocks/Hero/video");
const { resolvePlacement } = await import("@/blocks/shared/placement");
const { createTranslator } = await import("@/lib/i18n/translate");
const { en } = await import("@/messages/en");
const { CategoryTilesView } = await import("@/blocks/CategoryTiles/view");
const { LinkListView } = await import("@/blocks/LinkList/view");
const { imageOf, withAspect, withFocus } = await import("@/components/editor/fields/image-field");

type Item = { type: string; props: Record<string, unknown> };
const blocks = ACCEPTANCE_TREE.content as Item[];
const props = (type: string) => blocks.find((block) => block.type === type)!.props;
const html = (element: ReactElement) => renderToStaticMarkup(element);
const valid = (type: string, extra: Record<string, unknown>, base = props(type)) =>
  BLOCKS[type]!.schema.safeParse({ ...base, ...extra }).success;

const HEADED = [
  "Hero",
  "MediaText",
  "Banner",
  "ProductCarousel",
  "ProductGrid",
  "CategoryTiles",
  "SpecTable",
  "Faq",
];
const SURFACES = [
  "RichText",
  "MediaText",
  "Faq",
  "SpecTable",
  "ProductCarousel",
  "ProductGrid",
  "CategoryTiles",
];
const IMAGE = { path: "wysiwyg/storefront/e2e/a.png", width: 2400, height: 1200, alt: "" };

describe("the stored options", () => {
  it("default to the look before #331 for every acceptance example, which has none", () => {
    for (const block of blocks) {
      if (block.type === "Columns") continue;
      const parsed = BLOCKS[block.type]!.schema.parse(block.props) as Record<string, unknown>;
      if (HEADED.includes(block.type)) {
        expect(parsed, block.type).toMatchObject({ headingLevel: "h2", headingAlign: "start" });
      }
      if (SURFACES.includes(block.type)) expect(parsed.background, block.type).toBe("default");
    }
    const hero = BLOCKS.Hero!.schema.parse(props("Hero")) as Record<string, any>;
    expect(hero.primary.style).toBe("primary");
    expect(hero.secondary.style).toBe("secondary");
    expect(hero.image.aspect).toBeUndefined();
    expect(hero.image.focus).toBeUndefined();
    expect((BLOCKS.MediaText!.schema.parse(props("MediaText")) as any).action.style).toBe(
      "secondary",
    );
    expect((BLOCKS.Banner!.schema.parse(props("Banner")) as any).action.style).toBe("secondary");
    // A P3-5 Hero (title and subtitle only) still validates, its buttons in their slots' styles.
    const old = BLOCKS.Hero!.schema.parse({ id: "h", title: "T", subtitle: "" }) as any;
    expect([old.primary.style, old.secondary.style, old.headingLevel]).toEqual([
      "primary",
      "secondary",
      "h2",
    ]);
  });

  it("take headings h2 or h3 only, at the start or in the centre: the page owns its h1", () => {
    for (const type of HEADED) {
      for (const level of ["h2", "h3"])
        expect(valid(type, { headingLevel: level }), type).toBe(true);
      for (const level of ["h1", "h4", "2", "", null]) {
        expect(valid(type, { headingLevel: level }), `${type} ${level}`).toBe(false);
      }
      for (const align of ["start", "center"])
        expect(valid(type, { headingAlign: align })).toBe(true);
      for (const align of ["end", "left", "justify"]) {
        expect(valid(type, { headingAlign: align }), `${type} ${align}`).toBe(false);
      }
    }
    // The BrandStrip's heading is a label beside its Pause button: a level, no alignment.
    expect(valid("BrandStrip", { headingLevel: "h3" })).toBe(true);
    expect(valid("BrandStrip", { headingAlign: "center" })).toBe(false);
    // Blocks without a heading of their own take neither.
    expect(valid("UspBar", { headingLevel: "h2" })).toBe(false);
    expect(valid("RichText", { headingAlign: "start" })).toBe(false);
  });

  it("take a background from the design system for section blocks; the signal colour never", () => {
    for (const type of SURFACES) {
      for (const background of ["default", "muted", "inverse"]) {
        expect(valid(type, { background }), `${type} ${background}`).toBe(true);
      }
      for (const background of ["signal", "#ff0000", "primary", "dark"]) {
        expect(valid(type, { background }), `${type} ${background}`).toBe(false);
      }
    }
    const list = { id: "l", heading: "", links: [], category: [] };
    expect(valid("LinkList", { background: "muted" }, list)).toBe(true);
    expect(valid("LinkList", { background: "signal" }, list)).toBe(false);
    // The Banner keeps its tone, the Hero, Notice and Video take none.
    for (const type of ["Banner", "Hero", "Video", "UspBar"]) {
      expect(valid(type, { background: "muted" }), type).toBe(false);
    }
  });

  it("give a button one of three styles; a link in a line of text or a heading row has none", () => {
    const action = { label: "Go", link: { kind: "url", url: "/go" } };
    for (const style of ["primary", "secondary", "link"]) {
      expect(
        valid("Hero", { primary: { ...action, style }, secondary: { ...action, style } }),
      ).toBe(true);
      expect(valid("MediaText", { action: { ...action, style } })).toBe(true);
      expect(valid("Banner", { action: { ...action, style } })).toBe(true);
    }
    expect(valid("Hero", { primary: { ...action, style: "ghost" } })).toBe(false);
    expect(valid("ProductCarousel", { viewAll: { ...action, style: "primary" } })).toBe(false);
    expect(
      BLOCKS.Notice!.schema.safeParse({ id: "n", text: "Hi", action: { ...action, style: "link" } })
        .success,
    ).toBe(false);
  });

  it("keep a focal point on any cropped image, and a frame only from the block's own list", () => {
    const hero = props("Hero");
    const image = hero.image as Record<string, unknown>;
    const at = (extra: Record<string, unknown>) => ({ image: { ...image, ...extra } });
    expect(valid("Hero", at({ focus: { x: 0, y: 100 } }))).toBe(true);
    for (const focus of [
      { x: -1, y: 0 },
      { x: 101, y: 0 },
      { x: 10.5, y: 0 },
      { x: 1 },
      "50% 50%",
    ]) {
      expect(valid("Hero", at({ focus })), JSON.stringify(focus)).toBe(false);
    }
    for (const aspect of ["16:9", "21:9"]) expect(valid("Hero", at({ aspect }))).toBe(true);
    // Its own frame is no aspect; another block's frame is not the Hero's.
    for (const aspect of ["4:3", "1:1", "3:2", "2:1"]) {
      expect(valid("Hero", at({ aspect })), aspect).toBe(false);
    }
    const media = props("MediaText");
    const framed = (aspect: string) => ({ image: { ...(media.image as object), aspect } });
    for (const aspect of ["4:5", "1:1", "4:3"])
      expect(valid("MediaText", framed(aspect))).toBe(true);
    for (const aspect of ["3:2", "16:9"]) expect(valid("MediaText", framed(aspect))).toBe(false);
    const poster = { ...IMAGE, focus: { x: 20, y: 80 } };
    expect(valid("Video", { poster }, props("Video"))).toBe(true);
    expect(valid("Video", { poster: { ...IMAGE, aspect: "1:1" } }, props("Video"))).toBe(false);
    const promo = { id: "p", image: poster, label: "x", link: null, category: [] };
    expect(BLOCKS.Promo!.schema.safeParse(promo).success).toBe(true);
    expect(
      BLOCKS.Promo!.schema.safeParse({ ...promo, image: { ...IMAGE, aspect: "4:3" } }).success,
    ).toBe(false);
    // The Image block is drawn uncropped: a focal point there would be stored and never drawn.
    const figure = { id: "i", image: IMAGE, caption: "", link: null };
    expect(BLOCKS.Image!.schema.safeParse(figure).success).toBe(true);
    expect(BLOCKS.Image!.schema.safeParse({ ...figure, image: poster }).success).toBe(false);
    expect(imageSchema.safeParse({ ...IMAGE, aspect: "16:9" }).success).toBe(false);
  });
});

describe("the renders", () => {
  it("draw the heading at the chosen level and alignment, the Hero still the page's h1 when it heads it", () => {
    const hero = (headingStyle?: { level: "h2" | "h3"; align: "start" | "center" }, level = 2) =>
      html(
        <HeroView
          title="Linen"
          subtitle="Soft"
          primary={{ label: "Shop", href: "/shop" }}
          headingStyle={headingStyle}
          level={level as 1 | 2}
        />,
      );
    expect(hero()).toContain('<h2 id="linen" class="heading text-2xl md:text-3xl">');
    const centred = hero({ level: "h3", align: "center" });
    expect(centred).toContain('<h3 id="linen" class="heading text-2xl md:text-3xl">');
    expect(centred).toContain("items-center text-center");
    expect(centred).toContain('class="flex flex-wrap gap-2 justify-center"');
    expect(hero({ level: "h3", align: "start" }, 1)).toContain("<h1 ");
    const header = html(
      <ProductsHeader
        heading="New in"
        viewAll={{ label: "View all", href: "/new" }}
        headingStyle={{ level: "h3", align: "center" }}
      />,
    );
    expect(header).toMatch(/^<div class="[^"]*flex-col items-center text-center"><h3/);
    expect(header).not.toContain("ms-auto");
    const tiles = html(
      <CategoryTilesView
        heading="Shop"
        categories={[{ uid: "a", id: 1, name: "A", path: "/a", image: null }]}
        headingStyle={{ level: "h3", align: "center" }}
      />,
    );
    expect(tiles).toContain('<h3 id="shop" class="heading text-xl self-center text-center">');
  });

  it("colour a section with the design system's surface, its words kept off its edge", () => {
    expect(surface("default")).toEqual({ className: "" });
    expect(surface("muted")).toEqual({
      "data-surface": "muted",
      className: "bg-muted text-foreground py-10 px-6 md:px-10",
    });
    // A band's own column draws its sides when it is full width.
    expect(surface("inverse", { band: true }).className).toBe(
      "bg-background text-foreground py-10 px-6 md:px-10 band:px-0 md:band:px-0",
    );
    // The "On this page" box keeps its own padding.
    expect(surface("inverse", { box: true })).toEqual({
      "data-surface": "inverse",
      className: "bg-background text-foreground",
    });
    const text = html(<RichTextView background="inverse">x</RichTextView>);
    expect(text).toMatch(
      /^<section data-block="rich-text" data-surface="inverse" class="bg-background/,
    );
    const faq = html(
      <FaqView heading="Q" items={[{ question: "Q?", answer: "A." }]} background="muted" />,
    );
    expect(faq).toContain('data-surface="muted"');
    const list = html(
      <LinkListView
        heading="On"
        links={[{ label: "A", href: "#a" }]}
        variant="box"
        background="muted"
      />,
    );
    expect(list).toMatch(
      /^<nav data-block="link-list" data-surface="muted" aria-label="On" class="bg-muted text-foreground flex/,
    );
    // A footer column is the shop's chrome: no background whatever is stored.
    expect(
      html(<LinkListView heading="On" links={[{ label: "A", href: "/a" }]} background="muted" />),
    ).not.toContain("data-surface");
  });

  it("draw each button style as the design system's button, at the block's size", () => {
    const hero = html(
      <HeroView
        title="T"
        subtitle=""
        primary={{ label: "One", href: "/1", style: "link" }}
        secondary={{ label: "Two", href: "/2", style: "primary" }}
      />,
    );
    expect(hero).toMatch(
      /class="[^"]*text-foreground underline underline-offset-3[^"]*min-h-11[^"]*">One/,
    );
    expect(hero).toMatch(/class="[^"]*bg-primary text-primary-foreground[^"]*min-h-11[^"]*">Two/);
    const media = html(
      <MediaTextView
        image={null}
        imagePosition="start"
        heading="H"
        text=""
        action={{ label: "Go", href: "/go", style: "primary" }}
      />,
    );
    expect(media).toMatch(/class="[^"]*bg-primary[^"]*min-h-9 [^"]*">Go/);
    // On the signal band a signal button would vanish: it is drawn as the outline one.
    const banner = (tone: "muted" | "signal" | "inverse", style: "primary" | "link") =>
      html(
        <BannerView
          heading="Sale"
          text=""
          tone={tone}
          action={{ label: "Shop", href: "/s", style }}
        />,
      );
    expect(banner("signal", "primary")).toContain("border-input bg-background text-foreground");
    expect(banner("signal", "primary")).not.toContain("bg-primary text-primary-foreground not");
    expect(banner("muted", "primary")).toContain("bg-primary text-primary-foreground");
    // A link takes the band's text colour, the band's tested pair.
    expect(banner("inverse", "link")).toMatch(/underline-offset-3[^"]*text-current/);
    expect(banner("inverse", "link")).not.toMatch(/class="[^"]*text-foreground[^"]*">Shop/);
  });

  it("crop an image around its focal point, in the chosen frame, with sizes for the file it needs", () => {
    const image = blockImage({ ...IMAGE, focus: { x: 20, y: 75 }, aspect: "4:5" }, "https://m");
    expect(image).toMatchObject({ position: "20% 75%", aspect: "4:5" });
    // The centre is no style at all, as before #331.
    expect(
      blockImage({ ...IMAGE, focus: { x: 50, y: 50 } }, "https://m")!.position,
    ).toBeUndefined();
    const media = html(
      <MediaTextView image={image} imagePosition="start" heading="" text="" action={null} />,
    );
    expect(media).toContain('class="relative aspect-[4/5] overflow-hidden bg-muted"');
    expect(media).toContain('data-position="20% 75%"');
    // A 2:1 image covers a 4:5 frame 2.5 times its width.
    expect(media).toContain(
      'data-sizes="(min-width: 1440px) 1760px, (min-width: 768px) 125vw, 250vw"',
    );
    // A frame the Hero does not offer (an unparsed canvas prop) is its own frame and sizes.
    const hero = html(
      <HeroView title="T" subtitle="" image={{ ...image!, aspect: "4:5" }} preload />,
    );
    expect(hero).toContain('class="relative aspect-[4/3] h-full w-full bg-muted"');
    expect(hero).toContain(`data-sizes="${IMAGE_SIZES.heroSplit}"`);
    const wide = html(
      <HeroView title="T" subtitle="" image={{ ...image!, aspect: "21:9" }} preload />,
    );
    expect(wide).toContain('class="relative aspect-[21/9] h-full w-full bg-muted"');
    // A wider frame than the image needs no larger file; the preload takes the img's own sizes.
    expect(wide).toContain(
      `data-sizes="${IMAGE_SIZES.heroSplit}" data-position="20% 75%" data-preload="true"`,
    );
    const promo = html(<PromoView image={image} action={{ label: "New", href: "/new" }} />);
    expect(promo).toContain('data-position="20% 75%"');
    // The Hero's background loop is cropped around the poster's point (#415's review).
    const loop = html(
      <HeroVideo src="https://m/loop.webm" labels={{ pause: "P", play: "Y" }} position="20% 75%" />,
    );
    expect(loop).toContain('style="object-position:20% 75%"');
    expect(
      html(<HeroVideo src="https://m/loop.webm" labels={{ pause: "P", play: "Y" }} />),
    ).not.toContain("object-position");
  });
});

describe("a carousel right under the BrandStrip (the demo home page's order)", () => {
  const tile = {
    uid: "MQ==",
    sku: "A",
    name: "A",
    urlKey: "a",
    image: null,
    price: { minimum: 1, maximum: 1, regular: 1 },
    attributes: [],
    swatches: null,
  };
  const carousel = (background: "default" | "muted" | "inverse") =>
    html(
      <ProductCarouselView
        heading="New in"
        products={[tile]}
        viewAll={null}
        money={{ locale: "en-US", currency: "USD" }}
        t={createTranslator(en)}
        background={background}
        placement={resolvePlacement("ProductCarousel", {}, "home")}
      />,
    );
  it("gives up its space above from md only at the page's background, as the Main board draws it", () => {
    expect(carousel("default")).toContain("[[data-block=brand-strip]+&amp;]:md:top:pt-0");
    // A coloured one keeps it, so its heading never sits on its edge (#415's review).
    expect(carousel("muted")).not.toContain("brand-strip");
    expect(carousel("inverse")).not.toContain("brand-strip");
  });
});

describe("coverSizes", () => {
  const tall = { width: 1200, height: 1500 };
  const wide = { width: 2400, height: 1200 };
  it("keeps the block's own frame's sizes, and any frame the image is narrower than", () => {
    expect(coverSizes(IMAGE_SIZES.mediaText, wide, undefined)).toBe(IMAGE_SIZES.mediaText);
    expect(coverSizes(IMAGE_SIZES.mediaText, tall, "4:3")).toBe(IMAGE_SIZES.mediaText);
    expect(coverSizes(IMAGE_SIZES.heroSplit, wide, "21:9")).toBe(IMAGE_SIZES.heroSplit);
  });
  it("scales each length, in whole px and vw, where the image is drawn wider than the frame", () => {
    expect(coverSizes(IMAGE_SIZES.heroSplit, wide, "16:9")).toBe(
      "(min-width: 1440px) 901px, (min-width: 768px) 66vw, 113vw",
    );
    expect(coverSizes(IMAGE_SIZES.mediaText, wide, "1:1")).toBe(
      "(min-width: 1440px) 1408px, (min-width: 768px) 100vw, 200vw",
    );
    expect(coverSizes("calc(100vw - 2rem)", wide, "1:1")).toBe("calc(calc(100vw - 2rem) * 2)");
    // 100 × 1.1 is 110.00000000000001 in floating point: still 110, not 111 (#415's review).
    expect(coverSizes("(min-width: 768px) 50vw, 100vw", { width: 1100, height: 1000 }, "1:1")).toBe(
      "(min-width: 768px) 55vw, 110vw",
    );
  });
});

describe("the editor", () => {
  const components = editorConfig.components as unknown as Record<string, any>;

  it("starts a new block at the stored defaults, so it renders as a block saved before #331", () => {
    for (const [type, config] of Object.entries(components)) {
      if (type === "Columns") continue;
      const shape = (BLOCKS[type]!.schema as unknown as { shape: Record<string, any> }).shape;
      for (const key of ["headingLevel", "headingAlign", "background"]) {
        if (!shape[key]) continue;
        // The schema's default, what a block saved without the prop is read with.
        expect(config.defaultProps[key], `${type} ${key}`).toBe(shape[key].parse(undefined));
      }
    }
    expect(components.Hero.defaultProps.primary.style).toBe("primary");
    expect(components.Hero.defaultProps.secondary.style).toBe("secondary");
    expect(components.MediaText.defaultProps.action.style).toBe("secondary");
    expect(components.Banner.defaultProps.action.style).toBe("secondary");
  });

  it("lists every choice with the stored default first, which Puck shows for a value it lacks", () => {
    const values = (field: { options: { value: string }[] }) => field.options.map((o) => o.value);
    for (const type of HEADED) {
      expect(values(components[type].fields.headingLevel), type).toEqual(["h2", "h3"]);
      expect(values(components[type].fields.headingAlign), type).toEqual(["start", "center"]);
    }
    expect(values(components.BrandStrip.fields.headingLevel)).toEqual(["h2", "h3"]);
    expect(components.BrandStrip.fields.headingAlign).toBeUndefined();
    for (const type of [...SURFACES, "LinkList"]) {
      expect(values(components[type].fields.background), type).toEqual([
        "default",
        "muted",
        "inverse",
      ]);
    }
    const style = (field: any) => values(field.objectFields.style);
    expect(style(components.Hero.fields.primary)).toEqual(["primary", "secondary", "link"]);
    expect(style(components.Hero.fields.secondary)).toEqual(["secondary", "primary", "link"]);
    expect(style(components.MediaText.fields.action)).toEqual(["secondary", "primary", "link"]);
    expect(components.ProductCarousel.fields.viewAll.objectFields.style).toBeUndefined();
    expect(components.Notice.fields.action.objectFields.style).toBeUndefined();
  });

  it("offers no signal button on the signal band, and no background on a slot's list", async () => {
    const banner = components.Banner;
    const fields = (tone: string) =>
      banner.resolveFields(
        { props: { tone } },
        { fields: banner.fields, metadata: {}, parent: null, lastFields: {}, changed: {} },
      );
    const options = async (tone: string) =>
      (await fields(tone)).action.objectFields.style.options.map((o: { value: string }) => o.value);
    expect(await options("signal")).toEqual(["secondary", "link"]);
    expect(await options("muted")).toEqual(["secondary", "primary", "link"]);
    const list = components.LinkList;
    const listFields = (metadata: object) =>
      list.resolveFields(
        { props: {} },
        { fields: list.fields, metadata, parent: null, lastFields: {}, changed: {} },
      );
    expect((await listFields({ slot: true })).background.visible).toBe(false);
    expect((await listFields({ frame: { kind: "page" } })).background.visible).not.toBe(false);
  });

  it("reads an unparsed canvas prop as the default when it is not a choice", () => {
    expect(headingOptions({})).toEqual({ level: "h2", align: "start" });
    expect(headingOptions({ headingLevel: "h1", headingAlign: "end" })).toEqual({
      level: "h2",
      align: "start",
    });
    expect(headingOptions({ headingLevel: "h3", headingAlign: "center" })).toEqual({
      level: "h3",
      align: "center",
    });
    expect(backgroundOf({ background: "signal" })).toBe("default");
  });

  it("keeps the image field's point and frame within what the block offers", () => {
    const image = { ...IMAGE, focus: { x: 10, y: 20 }, aspect: "16:9" as const };
    expect(imageOf(image, { aspects: ["16:9", "21:9"] })).toEqual(image);
    expect(imageOf(image, { aspects: ["4:5"] })).toBeNull();
    expect(imageOf(image, { focus: false, aspects: ["16:9"] })).toBeNull();
    expect(withFocus(image, { x: 50, y: 50 })).toEqual({ ...IMAGE, aspect: "16:9" });
    expect(withFocus(IMAGE, { x: 0, y: 100 })).toEqual({ ...IMAGE, focus: { x: 0, y: 100 } });
    expect(withAspect(image, null)).toEqual({ ...IMAGE, focus: { x: 10, y: 20 } });
    expect(components.Hero.fields.image.type).toBe("custom");
  });
});
