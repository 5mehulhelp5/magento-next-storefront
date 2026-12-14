import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CmsBlock } from "@/lib/cms/types";
import { storeFromCode } from "@/lib/store/request";

// P3-9's three blocks (Notice, LinkList, Promo) and the global slots that show them (spec 04,
// section 2): the announcement bar, the footer's columns, the menu's extra links and promotion and
// the delivery note, read from a block's published tree with Magento's reads mocked.

vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) => <a {...props} />,
}));
vi.mock("@/components/ui/image", () => ({
  Image: ({ alt, src, fill: _fill, ...props }: Record<string, unknown>) => (
    <span data-image={src as string} data-alt={alt as string} data-sizes={props.sizes as string} />
  ),
}));
vi.mock("@/lib/config/env", () => ({
  env: { magentoMediaOrigin: "https://media.example", storefrontOrigin: "https://shop.example" },
  currentDeployment: () => "local",
}));
const catalog = vi.hoisted(() => ({
  getProductsBySku: vi.fn(),
  getCategoryBlockProducts: vi.fn(),
  getCategoriesByUid: vi.fn(),
}));
vi.mock("@/lib/catalog/server", () => catalog);
vi.mock("@/lib/store/server", () => ({
  getStoreConfig: vi.fn(async () => ({ locale: "en-US", currency: "USD" })),
}));

const { FigureText } = await import("@/blocks/shared/figure-text");
const { NoticeView } = await import("@/blocks/Notice/view");
const { NoticeServer } = await import("@/blocks/Notice/server");
const { LinkListView } = await import("@/blocks/LinkList/view");
const { LinkListServer } = await import("@/blocks/LinkList/server");
const { PromoView } = await import("@/blocks/Promo/view");
const { PromoServer } = await import("@/blocks/Promo/server");
const { BLOCKS } = await import("@/blocks/registry");
const { editorConfig } = await import("@/blocks/config.editor");
const { slotNotice, footerColumns, menuExtras, contactDetails } = await import("@/lib/cms/slots");
const { panelExtras } = await import("@/lib/cms/panel-extras");
const { leadBlockId } = await import("@/lib/cms/render");

const store = storeFromCode("default");
const puck = { metadata: { store }, isEditing: false, dragRef: null, renderDropZone: () => null };
const html = (element: ReactElement) => renderToStaticMarkup(element);
const WOMEN = { uid: "Mw==", id: 3, name: "Women", url_path: "women" };
const MEN = { uid: "NA==", id: 4, name: "Men", url_path: "men" };
const IMAGE = {
  path: "wysiwyg/storefront/e2/linen-edit.png",
  width: 800,
  height: 600,
  alt: "Linen",
};

const url = (path: string) => ({ kind: "url" as const, url: path });

function block(content: { type: string; props: Record<string, unknown> }[] | null): CmsBlock {
  return {
    id: 7,
    identifier: "storefront-test",
    content: content
      ? { json: JSON.stringify({ root: { props: {} }, content }), schemaVersion: 1 }
      : null,
  };
}

beforeEach(() => {
  catalog.getProductsBySku.mockReset();
  catalog.getCategoriesByUid.mockReset();
  catalog.getCategoriesByUid.mockImplementation(async (_store, uids: string[]) =>
    uids.map((uid) => ({ uid, id: 3, name: "Women", path: "/women", image: null })),
  );
});

describe("FigureText", () => {
  it("sets amounts of money in the figure face and leaves other numbers as text", () => {
    const markup = html(
      <p>
        <FigureText text="Free shipping over $100. Ships in 2–3 days; 20 € back." />
      </p>,
    );
    expect(markup).toBe(
      '<p>Free shipping over <span class="figure">$100</span>. Ships in 2–3 days; <span class="figure">20 €</span> back.</p>',
    );
  });
});

describe("the slot blocks", () => {
  it("validate their editor defaults and refuse a second menu category", () => {
    for (const type of ["Notice", "LinkList", "Promo"]) {
      const parsed = BLOCKS[type]!.schema.safeParse({
        id: "x",
        ...editorConfig.components[type as "Notice"].defaultProps,
      });
      expect(parsed.success, type).toBe(true);
    }
    const twoCategories = BLOCKS.LinkList!.schema.safeParse({
      id: "x",
      heading: "",
      links: [],
      category: [WOMEN, MEN],
    });
    expect(twoCategories.success).toBe(false);
    const copiedUrl = BLOCKS.Promo!.schema.safeParse({
      id: "x",
      image: { ...IMAGE, url: "https://media.example/x.png" },
      label: "x",
      link: null,
      category: [],
    });
    expect(copiedUrl.success).toBe(false);
  });

  it("render a notice with its link, and nothing when empty", async () => {
    const markup = html(
      await NoticeServer({
        id: "n",
        puck: puck as never,
        text: "Free shipping over $100.",
        action: {
          label: "Details",
          link: { kind: "cms", id: 6, identifier: "customer-service", title: "Help" },
        },
      }),
    );
    expect(markup).toContain('<span class="figure">$100</span>');
    expect(markup).toContain('href="/customer-service"');
    expect(html(<NoticeView text=" " action={null} />)).toBe("");
  });

  it("render a link list as a named navigation, leaving out links that are gone or unlabelled", async () => {
    catalog.getProductsBySku.mockResolvedValueOnce([]);
    const markup = html(
      await LinkListServer({
        id: "l",
        puck: puck as never,
        heading: "Help",
        category: [],
        background: "default",
        links: [
          { label: "Customer service", link: url("/customer-service") },
          { label: "", link: url("/nowhere") },
          { label: "Gone", link: { kind: "product", sku: "GONE", id: 1, name: "Gone" } },
          { label: "Mail us", link: { kind: "url", url: "mailto:hello@example.com" } },
        ],
      }),
    );
    // On a page: the box, named by its heading (D-108); the footer draws the column itself.
    expect(markup).toMatch(
      /^<nav data-block="link-list" aria-label="Help" class="[^"]*border-dashed/,
    );
    expect(markup).not.toContain("<h2");
    expect(markup).toContain('href="/customer-service"');
    expect(markup).toContain('href="mailto:hello@example.com"');
    expect(markup).not.toContain("Gone");
    expect(html(<LinkListView heading="Empty" links={[]} />)).toBe("");
  });

  it("render a promotion's image on the media host and its link, and nothing without a link", async () => {
    const markup = html(
      (await PromoServer({
        id: "p",
        puck: puck as never,
        image: IMAGE,
        label: "The Linen Edit",
        link: url("/collections/the-linen-edit"),
        category: [],
      }))!,
    );
    expect(markup).toContain(
      'data-image="https://media.example/media/wysiwyg/storefront/e2/linen-edit.png"',
    );
    expect(markup).toContain('href="/collections/the-linen-edit"');
    expect(
      await PromoServer({
        id: "p",
        puck: puck as never,
        image: IMAGE,
        label: "x",
        link: null,
        category: [],
      }),
    ).toBeNull();
    expect(html(<PromoView image={null} action={{ label: "Go", href: "/go" }} />)).not.toContain(
      "data-image",
    );
  });

  it("show a placeholder on the canvas while empty", () => {
    const empty = (type: "Notice" | "LinkList" | "Promo") => {
      const component = editorConfig.components[type];
      return html(
        component.render({
          ...(component.defaultProps as object),
          puck: { metadata: {} },
        } as never),
      );
    };
    for (const type of ["Notice", "LinkList", "Promo"] as const)
      expect(empty(type)).toContain("data-editor-empty");
  });
});

describe("the global slots", () => {
  it("a notice slot shows the first notice with text, and nothing without a published tree", async () => {
    const tree = block([
      { type: "Hero", props: { id: "h", title: "Not shown here", subtitle: "" } },
      { type: "Notice", props: { id: "a", text: "  ", action: { label: "", link: null } } },
      {
        type: "Notice",
        props: { id: "b", text: "Free shipping over $100", action: { label: "", link: null } },
      },
    ]);
    expect(await slotNotice(store, tree)).toEqual({
      text: "Free shipping over $100",
      action: null,
    });
    expect(await slotNotice(store, block(null))).toBeNull();
    expect(await slotNotice(store, block([]))).toBeNull();
    expect(await slotNotice(store, null)).toBeNull();
  });

  it("the contact details are its rich text blocks with content, none when cleared (P5-9)", () => {
    const text = (id: string, body: string) => ({ type: "RichText", props: { id, body } });
    const tree = block([
      text("cleared", "<p></p>"),
      text("spaces", "<p> &nbsp; </p><p><br></p>"),
      {
        type: "Notice",
        props: { id: "n", text: "Not shown here", action: { label: "", link: null } },
      },
      text(
        "details",
        '<p><a href="mailto:hello@example.com">hello@example.com</a><br>+1 555 0100</p>',
      ),
    ]);
    const details = contactDetails(tree);
    expect(details).toHaveLength(1);
    expect(details[0]).toContain('href="mailto:hello@example.com"');
    expect(details[0]).toContain("+1 555 0100");
    expect(contactDetails(block([text("cleared", "<p></p>"), text("empty", "")]))).toEqual([]);
    expect(contactDetails(block(null))).toEqual([]);
    expect(contactDetails(null)).toEqual([]);
  });

  it("the footer's columns are its link lists with a link left, none without a tree", async () => {
    const columns = await footerColumns(
      store,
      block([
        {
          type: "LinkList",
          props: {
            id: "help",
            heading: " Help ",
            category: [],
            links: [{ label: "Customer service", link: url("/customer-service") }],
          },
        },
        { type: "LinkList", props: { id: "none", heading: "Empty", category: [], links: [] } },
        {
          type: "Notice",
          props: { id: "n", text: "Not a column", action: { label: "", link: null } },
        },
      ]),
    );
    expect(columns).toEqual([
      { heading: "Help", links: [{ label: "Customer service", href: "/customer-service" }] },
    ]);
    expect(await footerColumns(store, block(null))).toEqual([]);
    expect(await footerColumns(store, null)).toEqual([]);
  });

  it("the menu's extras go to the panel of their category, or to every panel", async () => {
    const extras = await menuExtras(
      store,
      block([
        {
          type: "LinkList",
          props: {
            id: "w",
            heading: "",
            category: [WOMEN],
            links: [{ label: "New In", link: url("/new-in") }],
          },
        },
        {
          type: "LinkList",
          props: {
            id: "all",
            heading: "",
            category: [],
            links: [{ label: "Sale", link: url("/sale") }],
          },
        },
        {
          type: "Promo",
          props: {
            id: "p-all",
            image: null,
            label: "Gift cards",
            link: url("/gift-cards"),
            category: [],
          },
        },
        {
          type: "Promo",
          props: {
            id: "p-w",
            image: IMAGE,
            label: "The Linen Edit",
            link: url("/linen"),
            category: [WOMEN],
          },
        },
        {
          type: "Promo",
          props: { id: "p-gone", image: null, label: "", link: url("/x"), category: [MEN] },
        },
      ]),
    );
    expect(extras).toHaveLength(4);
    const women = panelExtras(extras, WOMEN.uid);
    expect(women.links.map((link) => link.label)).toEqual(["New In", "Sale"]);
    expect(women.promo?.action).toEqual({ label: "The Linen Edit", href: "/linen" });
    expect(women.promo?.image?.src).toBe(
      "https://media.example/media/wysiwyg/storefront/e2/linen-edit.png",
    );
    const men = panelExtras(extras, MEN.uid);
    expect(men.links.map((link) => link.label)).toEqual(["Sale"]);
    expect(men.promo?.action.label).toBe("Gift cards");
    expect(panelExtras([], MEN.uid)).toEqual({ links: [], promo: null });
  });
});

describe("leadBlockId", () => {
  const image = { path: "wysiwyg/a.png", width: 8, height: 4, alt: "" };
  const block = (type: string, id: string, props: Record<string, unknown> = {}) => ({
    type,
    props: { id, ...props },
  });

  it("is the first block that can show an image, past text-only blocks above it", () => {
    expect(
      leadBlockId([block("UspBar", "usp"), block("Notice", "n"), block("Hero", "hero", { image })]),
    ).toBe("hero");
    expect(leadBlockId([block("ProductCarousel", "c"), block("Hero", "hero", { image })])).toBe(
      "c",
    );
    expect(leadBlockId([block("RichText", "t")])).toBeUndefined();
  });

  it("passes an Image block or a Hero without an image (#273)", () => {
    expect(
      leadBlockId([block("Image", "empty", { image: null }), block("Hero", "hero", { image })]),
    ).toBe("hero");
    expect(
      leadBlockId([block("Hero", "words", { image: null }), block("Image", "picture", { image })]),
    ).toBe("picture");
    expect(leadBlockId([block("Hero", "words", { image: null })])).toBeUndefined();
  });
});
