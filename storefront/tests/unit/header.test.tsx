import { renderToStaticMarkup } from "../support/render";
import { describe, expect, it, vi } from "vitest";

import { MegaMenu } from "@/components/header/mega-menu";
import { drawerLinks, MobileNav } from "@/components/header/mobile-nav";
import type { NavCategory } from "@/lib/catalog/types";
import { en } from "@/messages/en";

vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) => <a {...props} />,
}));

vi.mock("@/lib/cart/action", () => ({}));

const { CartProvider } = await import("@/components/cart/cart-provider");
const { CartLink } = await import("@/components/header/cart-link");

const MONEY = { locale: "en", currency: "USD" };

const LONG = "Kundenzufriedenheitsgarantieversicherung";

const categories: NavCategory[] = [
  {
    uid: "w",
    name: "Women",
    path: "/women",
    children: [
      {
        uid: "wc",
        name: "Clothing",
        path: "/women/clothing",
        children: [{ uid: "wd", name: "Dresses", path: "/women/clothing/dresses", children: [] }],
      },
    ],
  },
  { uid: "s", name: LONG, path: "/sale", children: [] },
];

describe("MegaMenu", () => {
  const html = renderToStaticMarkup(
    <MegaMenu categories={categories} extraLinks={{}} promos={{}} />,
  );

  it("is a labelled navigation landmark", () => {
    expect(html).toMatch(new RegExp(`<nav[^>]*aria-label="${en.header.navigation}"`));
  });

  it("renders a trigger button for a category with children, a link for one without", () => {
    expect(html).toMatch(/<button[^>]*>Women/);
    expect(html).toContain('href="/sale"');
    expect(html).not.toMatch(/<a[^>]*href="\/women"/);
  });

  it("lets long labels wrap", () => {
    expect(html).toContain(LONG);
    expect(html).toContain("wrap-label");
    expect(html).not.toContain("whitespace-nowrap");
  });
});

describe("MobileNav", () => {
  it("renders only its labelled menu button until opened", () => {
    const html = renderToStaticMarkup(
      <MobileNav categories={categories} extraLinks={{}} shopName="North Loom" />,
    );
    expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"/);
    expect(html).toContain(`<span class="sr-only">${en.header.menu}</span>`);
    expect(html).not.toContain("/women/clothing");
  });
});

describe("the drawer's links under a top category", () => {
  it("lists each child, and a child with children before its own children, so each is reachable", () => {
    const women: NavCategory = {
      uid: "w",
      name: "Women",
      path: "/women",
      children: [
        {
          uid: "wc",
          name: "Clothing",
          path: "/women/clothing",
          children: [
            { uid: "wd", name: "Dresses", path: "/women/clothing/dresses", children: [] },
            { uid: "wt", name: "Tops", path: "/women/clothing/tops", children: [] },
          ],
        },
        { uid: "ws", name: "Shoes", path: "/women/shoes", children: [] },
      ],
    };
    expect(drawerLinks(women).map((link) => link.path)).toEqual([
      "/women/clothing",
      "/women/clothing/dresses",
      "/women/clothing/tops",
      "/women/shoes",
    ]);
  });
});

describe("CartLink", () => {
  it("renders the labelled cart icon and the muted placeholder pill while the summary is pending", () => {
    const pending = new Promise<never>(() => {});
    const html = renderToStaticMarkup(
      <CartProvider
        summary={pending}
        money={MONEY}
        botCheck={false}
        categories={Promise.resolve([])}
      >
        <CartLink />
      </CartProvider>,
    );
    expect(html).toContain('href="/cart"');
    expect(html).toContain(`<span class="sr-only">${en.header.cart}</span>`);
    expect(html).toMatch(/data-slot="cart-count"[^>]*class="[^"]*bg-muted/);
    // No figure in the placeholder, so nothing reads it as a count of 0 (D-192).
    expect(html).toMatch(/data-slot="cart-count"[^>]*>\u00a0<\/span>/);
  });

  it("on a static page reads nothing while rendering: the badge is the muted placeholder pill", () => {
    const load = vi.fn(async () => ({ itemCount: 2, lineCount: 1 }));
    const html = renderToStaticMarkup(
      <CartProvider summary={load} money={MONEY} botCheck={false} categories={Promise.resolve([])}>
        <CartLink />
      </CartProvider>,
    );
    expect(load).not.toHaveBeenCalled();
    expect(html).toMatch(/data-slot="cart-count"[^>]*class="[^"]*bg-muted/);
  });

  it("shows the count, 0 for an empty cart, and names it", () => {
    for (const [itemCount, label] of [
      [0, "Cart, 0 items"],
      [1, "Cart, 1 item"],
      [3, "Cart, 3 items"],
    ] as const) {
      // A promise React already sees as fulfilled, so the badge renders without suspending.
      const summary = Object.assign(Promise.resolve({ itemCount, lineCount: itemCount }), {
        status: "fulfilled",
        value: { itemCount, lineCount: itemCount },
      });
      const html = renderToStaticMarkup(
        <CartProvider
          summary={summary}
          money={MONEY}
          botCheck={false}
          categories={Promise.resolve([])}
        >
          <CartLink />
        </CartProvider>,
      );
      expect(html).toContain(`<span class="sr-only">${label}</span>`);
      expect(html).toMatch(new RegExp(`data-slot="cart-count"[^>]*>${itemCount}</span>`));
      expect(html).not.toContain("invisible");
    }
  });
});
