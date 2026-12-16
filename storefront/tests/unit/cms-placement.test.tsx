import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { BLOCKS } from "@/blocks/registry";
import { canBleed, PAGE_DEFAULT, resolvePlacement } from "@/blocks/shared/placement";
import type { PageKind } from "@/blocks/shared/placement";
import { storeFromCode } from "@/lib/store/request";
import { ACCEPTANCE_TREE } from "@/tests/fixtures/cms/acceptance-tree";

// A top-level block's width and space on a page (#330, D-133): the stored defaults are the page's,
// so a tree saved before them validates and renders exactly as it did; the choices are the design
// system's; only Hero, Banner, Image and Video bleed.

vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));
vi.mock("@/lib/config/env", () => ({
  env: { magentoMediaOrigin: "https://media.example", storefrontOrigin: "https://shop.example" },
  currentDeployment: () => "local",
}));
vi.mock("@/components/ui/image", () => ({
  Image: ({ src, sizes }: Record<string, unknown>) => (
    <span data-image={src as string} data-sizes={sizes as string} />
  ),
}));
vi.mock("@/blocks/Hero/lazy", () => ({ LazyHeroVideo: () => null }));
vi.mock("@/blocks/Faq/lazy", () => ({ LazyFaq: () => null }));
vi.mock("@/lib/catalog/server", () => ({}));
vi.mock("@/lib/store/server", () => ({}));

const { readTree } = await import("@/lib/cms/tree");
const { serverConfig } = await import("@/blocks/config.server");
const { editorConfig } = await import("@/blocks/config.editor");
const { HeroView } = await import("@/blocks/Hero/view");
const { ImageView } = await import("@/blocks/Image/view");
const noticeModule = await import("@/blocks/Notice/view");

type Item = { type: string; props: Record<string, unknown> };
const blocks = ACCEPTANCE_TREE.content as Item[];
const store = storeFromCode("default");
const html = (element: ReactElement) => renderToStaticMarkup(element);

/** A block's own props, without the blocks of its slots (the registry validates those in turn). */
function own({ type, props }: Item): Record<string, unknown> {
  const slots = BLOCKS[type]!.slots ?? [];
  return Object.fromEntries(Object.entries(props).filter(([key]) => !slots.includes(key)));
}

/** A static block rendered as the live site renders it, on the given page. */
function live(type: "SpecTable" | "Faq", props: Record<string, unknown>, page?: PageKind) {
  const render = serverConfig.components[type].render as (props: object) => ReactElement;
  const puck = { metadata: { store, page }, isEditing: false, dragRef: null };
  // Rendered as a component: the views use hooks (the table's caption id).
  const Block = () => render({ ...props, puck, renderDropZone: () => null });
  return html(<Block />);
}

const SECTION = "top:pt-8 md:top:pt-12 top:pb-8 md:top:pb-12";

describe("the stored placement", () => {
  it("is absent from every acceptance example, a tree saved before #330, and defaults to the page's", () => {
    for (const block of blocks) {
      expect(Object.keys(block.props)).not.toContain("width");
      const parsed = BLOCKS[block.type]!.schema.parse(own(block)) as Record<string, unknown>;
      expect(parsed, block.type).toMatchObject({
        width: PAGE_DEFAULT,
        spaceAbove: PAGE_DEFAULT,
        spaceBelow: PAGE_DEFAULT,
      });
    }
  });

  it("reads such a tree with the defaults filled in and every block kept", () => {
    const tree = readTree(JSON.stringify(ACCEPTANCE_TREE), 1, "cms_p_1", { config: serverConfig });
    expect(tree?.content.map((block) => block.type)).toEqual(blocks.map((block) => block.type));
    for (const block of tree!.content) {
      expect(block.props).toMatchObject({ width: "auto", spaceAbove: "auto", spaceBelow: "auto" });
    }
  });

  it("takes only the design system's choices, and bleed only where the content can bleed", () => {
    const props = (type: string) => blocks.find((block) => block.type === type)!.props;
    for (const type of Object.keys(BLOCKS)) {
      const found = blocks.find((block) => block.type === type);
      if (!found) continue;
      const example = own(found);
      const schema = BLOCKS[type]!.schema;
      for (const width of ["contained", "full"]) {
        expect(schema.safeParse({ ...example, width }).success, `${type} ${width}`).toBe(true);
      }
      expect(schema.safeParse({ ...example, width: "bleed" }).success, type).toBe(canBleed(type));
      for (const space of ["none", "s", "m", "l"]) {
        expect(schema.safeParse({ ...example, spaceAbove: space, spaceBelow: space }).success).toBe(
          true,
        );
      }
      for (const free of ["xl", "12px", 12, null]) {
        expect(schema.safeParse({ ...example, spaceAbove: free }).success, `${type} ${free}`).toBe(
          false,
        );
        expect(schema.safeParse({ ...example, width: free }).success).toBe(false);
      }
    }
    expect(["Hero", "Banner", "Image", "Video"].every(canBleed)).toBe(true);
    // The schemas stay strict: an unknown prop still fails the block.
    expect(BLOCKS.Hero!.schema.safeParse({ ...props("Hero"), margin: "8px" }).success).toBe(false);
  });
});

describe("the page's default (the look before #330)", () => {
  it("on the home page: the bands across the window, the rest in the column with a section's space", () => {
    const home = (type: string) => resolvePlacement(type, {}, "home");
    for (const type of ["Hero", "UspBar", "Banner"]) {
      expect(home(type), type).toEqual({
        width: "full",
        above: "none",
        below: "none",
        className: "",
      });
    }
    // The BrandStrip has its section space since it became a still grid under its heading (D-196).
    for (const type of ["CategoryTiles", "ProductCarousel", "MediaText", "BrandStrip"]) {
      expect(home(type), type).toMatchObject({ width: "full", above: "m", below: "m" });
      expect(home(type).className).toBe(SECTION);
    }
    for (const type of [
      "RichText",
      "Faq",
      "SpecTable",
      "Columns",
      "Image",
      "ProductGrid",
      "Promo",
    ]) {
      expect(home(type), type).toMatchObject({ width: "contained", above: "m", below: "m" });
      expect(home(type).className).toBe(`top:page-inset ${SECTION}`);
    }
  });

  it("on the home page, a box (Notice, the 'On this page' box, Video) in the column with no space", () => {
    // Before #330 the box's own padding won over the section space (#403's review).
    for (const type of ["Notice", "LinkList", "Video"]) {
      expect(resolvePlacement(type, {}, "home"), type).toEqual({
        width: "contained",
        above: "none",
        below: "none",
        className: "top:page-inset",
      });
    }
  });

  it("on a CMS page, and anywhere else: every block in the column, with no space of its own", () => {
    for (const type of Object.keys(BLOCKS)) {
      for (const page of ["page", undefined] as const) {
        expect(resolvePlacement(type, {}, page), type).toEqual({
          width: "contained",
          above: "none",
          below: "none",
          className: "top:page-inset",
        });
      }
    }
  });

  it("follows the editor's choices, and ignores a bleed the block cannot draw", () => {
    expect(
      resolvePlacement("RichText", { width: "full", spaceAbove: "l", spaceBelow: "s" }, "page"),
    ).toEqual({
      width: "full",
      above: "l",
      below: "s",
      className: "top:page-pad top:pt-12 md:top:pt-16 top:pb-4",
    });
    // A band draws its own column when full, so it is not padded twice.
    expect(resolvePlacement("Banner", { width: "full" }, "page").className).toBe("");
    expect(resolvePlacement("Hero", { width: "bleed", spaceAbove: "none" }, "home")).toEqual({
      width: "bleed",
      above: "none",
      below: "none",
      className: "",
    });
    expect(resolvePlacement("RichText", { width: "bleed" }, "home").width).toBe("contained");
    // Off a full-width page (a category's, a product's or a slot's block) the choices do not apply.
    expect(resolvePlacement("Image", { width: "bleed", spaceAbove: "l" }, undefined)).toEqual({
      width: "contained",
      above: "none",
      below: "none",
      className: "top:page-inset",
    });
    expect(resolvePlacement("Hero", { width: "contained" }, "home").className).toBe(
      "top:page-inset",
    );
  });
});

describe("a block inside Columns (#403's review)", () => {
  const image = {
    type: "Image",
    props: { id: "i", image: null, caption: "", link: null, width: "bleed", spaceAbove: "l" },
  };
  const columns = {
    type: "Columns",
    props: { id: "c", layout: "halves", width: "full", first: [image], second: [], third: [] },
  };

  it("is read with the page's default whatever it stores, so its image keeps the column's size", () => {
    const tree = readTree(
      JSON.stringify({ root: { props: {} }, content: [columns, image] }),
      1,
      "t",
      {
        config: serverConfig,
      },
    );
    const [kept, top] = tree!.content as Item[];
    expect(kept!.props.width).toBe("full");
    expect((kept!.props.first as Item[])[0]!.props).toMatchObject({
      width: "auto",
      spaceAbove: "auto",
      spaceBelow: "auto",
    });
    // The same block at the top level keeps its choices.
    expect(top!.props).toMatchObject({ width: "bleed", spaceAbove: "l" });
    const picture = { src: "https://media.example/a.png", width: 800, height: 600, alt: "" };
    const nested = html(
      <ImageView
        image={picture}
        caption=""
        href={null}
        placement={resolvePlacement("Image", (kept!.props.first as Item[])[0]!.props, "page")}
      />,
    );
    expect(nested).toContain('data-sizes="(min-width: 1440px) 1376px, 100vw"');
  });

  it("takes the page's default again in the editor when it is moved into a column", async () => {
    const config = editorConfig.components.Image;
    const resolve = (parent: { type: string } | null) =>
      config.resolveData!({ type: "Image", props: { ...image.props } } as never, {
        changed: {},
        lastData: null,
        metadata: { frame: { kind: "page" } },
        trigger: "move",
        parent: parent as never,
        root: { props: {} },
      }) as { props?: Record<string, unknown> };
    expect((await resolve({ type: "Columns" })).props).toEqual({
      width: "auto",
      spaceAbove: "auto",
      spaceBelow: "auto",
    });
    // At the top level its choices stay.
    expect((await resolve(null)).props).toMatchObject({ width: "bleed", spaceAbove: "l" });
  });
});

describe("a box block's space (#403's review)", () => {
  const { NoticeView } = noticeModule;

  it("is outside its border: an outer element takes the classes, the box keeps its own padding", () => {
    const action = null;
    const plain = html(
      <NoticeView
        text="Hello"
        action={action}
        placement={resolvePlacement("Notice", {}, "home")}
      />,
    );
    expect(plain).toMatch(
      /^<div data-block="notice" data-width="contained" class="top:page-inset flex items-start gap-2.5 rounded-md border p-3">/,
    );
    const spaced = html(
      <NoticeView
        text="Hello"
        action={action}
        placement={resolvePlacement("Notice", { spaceAbove: "l" }, "page")}
      />,
    );
    expect(spaced).toMatch(
      /^<div data-block="notice" data-width="contained" class="top:page-inset top:pt-12 md:top:pt-16"><div class="flex items-start gap-2.5 rounded-md border p-3">/,
    );
  });
});

describe("the live render", () => {
  const spec = blocks.find((block) => block.type === "SpecTable")!.props;

  it("renders a tree saved before #330 exactly as one that says the page's default", () => {
    for (const page of ["home", "page", undefined] as const) {
      const old = live("SpecTable", spec, page);
      expect(
        live("SpecTable", { ...spec, width: "auto", spaceAbove: "auto", spaceBelow: "auto" }, page),
      ).toBe(old);
    }
  });

  it("marks the block's root with its width and the classes of its width and space", () => {
    expect(live("SpecTable", spec, "home")).toMatch(
      new RegExp(
        `^<section data-block="spec-table" data-width="contained" class="top:page-inset ${SECTION} flex max-w-190`,
      ),
    );
    expect(live("SpecTable", spec, "page")).toMatch(
      /^<section data-block="spec-table" data-width="contained" class="top:page-inset flex max-w-190/,
    );
    const full = live("SpecTable", { ...spec, width: "full", spaceBelow: "none" }, "page");
    expect(full).toMatch(
      /^<section data-block="spec-table" data-width="full" class="top:page-pad flex max-w-190 flex-col gap-2.5 band:max-w-none band:\*:max-w-190"/,
    );
  });

  it("draws a bleeding Hero and Image edge to edge, their images sized for the window", () => {
    const image = { src: "https://media.example/a.png", width: 800, height: 600, alt: "" };
    const hero = html(
      <HeroView
        title="Edge"
        subtitle=""
        image={image}
        placement={resolvePlacement("Hero", { width: "bleed" }, "home")}
      />,
    );
    expect(hero).toContain('data-width="bleed"');
    expect(hero).toContain('data-sizes="(min-width: 768px) 58vw, 100vw"');
    const figure = html(
      <ImageView
        image={image}
        caption="A caption"
        href={null}
        placement={resolvePlacement("Image", { width: "bleed" }, "page")}
      />,
    );
    expect(figure).toMatch(
      /^<figure data-block="image" data-width="bleed" class="flex flex-col gap-2">/,
    );
    expect(figure).toContain('data-sizes="100vw"');
    expect(figure).toContain("edge:px-4");
  });
});

describe("the editor's fields", () => {
  it("are added to every block, each a choice that starts as the page's default", () => {
    for (const [type, component] of Object.entries(editorConfig.components)) {
      const fields = component.fields as Record<
        string,
        { type: string; options?: { value: string }[] }
      >;
      expect(component.defaultProps, type).toMatchObject({
        width: "auto",
        spaceAbove: "auto",
        spaceBelow: "auto",
      });
      expect(
        fields.width?.options?.map((option) => option.value),
        type,
      ).toEqual(
        canBleed(type) ? ["auto", "contained", "full", "bleed"] : ["auto", "contained", "full"],
      );
      expect(fields.spaceAbove?.options?.map((option) => option.value)).toEqual([
        "auto",
        "none",
        "s",
        "m",
        "l",
      ]);
    }
  });

  it("are offered on a page's top-level blocks only, naming what the page's default draws", async () => {
    const hero = editorConfig.components.Hero;
    const fields = hero.fields as Parameters<NonNullable<typeof hero.resolveFields>>[1]["fields"];
    const resolve = (kind: string, parent: { type: string } | null) =>
      hero.resolveFields!({ props: { id: "h" } } as never, {
        fields,
        lastFields: fields,
        changed: {},
        lastData: null,
        metadata: { frame: { kind } },
        appState: {} as never,
        parent: parent as never,
      }) as Promise<Record<string, { visible?: boolean; options?: { label: string }[] }>>;
    const home = await resolve("home", null);
    expect(home.width?.visible).toBeUndefined();
    expect(home.width?.options?.[0]?.label).toBe("Page default (Full width)");
    expect(home.spaceAbove?.options?.[0]?.label).toBe("Page default (None)");
    const page = await resolve("page", null);
    expect(page.width?.options?.[0]?.label).toBe("Page default (Contained)");
    // In a column, or in a CMS block, the block keeps to its box.
    expect((await resolve("page", { type: "Columns" })).width?.visible).toBe(false);
    expect((await resolve("block", null)).spaceBelow?.visible).toBe(false);
  });
});
