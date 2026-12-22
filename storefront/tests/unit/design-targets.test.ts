import { describe, expect, it } from "vitest";

import * as manifest from "@/design/manifest";
import type { Board } from "@/design/manifest";

import {
  designTargets,
  importGraph,
  MAIN_BOARDS,
  mainBoards,
  manifestChanges,
  routeEntries,
  routeHandlers,
  runnable,
} from "../../scripts/design/targets.mjs";

// scripts/design/targets.mjs (D-103): which canvas pages and performance checks a diff selects,
// on the app's real import graph. The manifest adds an active category and product board to
// today's, so the tests do not depend on which boards are enforced yet.

const graph = importGraph();

const board = (page: Board["page"], route: string): Board =>
  ({
    board: `Test-${page}.dc.html`,
    page,
    title: page,
    owner: { task: "test", issue: 0 },
    width: 1440,
    height: 900,
    theme: "light",
    themeProp: false,
    status: "active",
    route,
    regions: [],
  }) as Board;

const MANIFEST = {
  ...manifest,
  BOARDS: [
    ...manifest.BOARDS,
    board("category", "/women/clothing?color=4"),
    board("product", "/linen-wrap-dress"),
  ],
};
const PAGES = [...new Set(runnable(MANIFEST.BOARDS).map((entry: Board) => entry.page))].sort();
/** The pages of the app: the e-mails' HTML is Magento's, which no file of the app reaches (P6-16). */
const APP_PAGES = PAGES.filter((page) => page !== "emails");
const CHECKS = manifest.PERFORMANCE.map((check) => check.name);

function select(changes: string[], manifestDiff?: ReturnType<typeof manifestChanges>) {
  const targets = designTargets(changes, { manifest: MANIFEST, manifestDiff, graph });
  return {
    pages: targets.pages.map((target: { page: string }) => target.page),
    performance: targets.performance.map((target: { name: string }) => target.name).sort(),
    every: targets.every,
  };
}

describe("design targets", () => {
  it("selects the category page for a category component", () => {
    const { pages, performance } = select(["storefront/components/category/category-header.tsx"]);
    expect(pages).toEqual(["category"]);
    expect(performance).toEqual(["category"]);
  });

  it("selects the account, category, CMS and product pages for the breadcrumb", () => {
    const { pages, performance } = select(["storefront/components/ui/breadcrumb.tsx"]);
    // The cart drawer's boards open on a product page; the account's pages have a trail (P5-4).
    expect(pages).toEqual(["account", "cart", "category", "content", "product"]);
    // The contact page has a trail (P5-9).
    expect(performance).toEqual(["category", "contact", "product"]);
  });

  it("selects every page and check for the tokens, the shell and dependencies", () => {
    for (const file of [
      "storefront/app/styles/tokens.css",
      "storefront/components/header/header.tsx",
      "storefront/pnpm-lock.yaml",
      "storefront/next.config.ts",
      "storefront/design/fonts/inter.woff2",
      "package.json",
    ]) {
      const { pages, performance } = select([file]);
      expect(
        pages.filter((page) => page !== "emails"),
        file,
      ).toEqual(APP_PAGES);
      expect(performance, file).toEqual([...CHECKS].sort());
    }
    expect(select(["storefront/proxy.ts"]).every).not.toEqual([]);
  });

  it("selects an e-mail's boards for its copy, and all of them for what serves them (P6-16)", () => {
    const boards = (file: string) =>
      designTargets([file], { manifest, manifestDiff: undefined, graph })
        .boards.map((entry: { board: string }) => entry.board)
        .sort();
    expect(boards("storefront/tests/fixtures/emails/order.html")).toEqual([
      "Email-order-phone.dc.html",
      "Email-order.dc.html",
    ]);
    expect(boards("storefront/tests/design/support/emails.ts")).toHaveLength(
      runnable(manifest.BOARDS).length,
    );
    expect(select(["storefront/components/category/category-header.tsx"]).pages).not.toContain(
      "emails",
    );
  });

  it("selects nothing for docs, Magento, unit tests, browser specs and generated types", () => {
    for (const file of [
      "docs/STATUS.md",
      "CLAUDE.md",
      "storefront/CLAUDE.md",
      "magento/app/code/Shubo/Content/Model/Tree.php",
      "magento/app/code/Shubo/Content/etc/schema.graphqls",
      "storefront/tests/unit/env.test.ts",
      "storefront/tests/e2e/header.spec.ts",
      "storefront/lib/graphql/graphql.ts",
      "storefront/schema.graphql",
      "storefront/scripts/check-local.mjs",
    ]) {
      const { pages, performance } = select([file]);
      expect(pages, file).toEqual([]);
      expect(performance, file).toEqual([]);
    }
  });

  it("selects the harness's pages: boards for the comparisons, checks for the lab", () => {
    expect(select(["storefront/tests/design/boards.spec.ts"])).toMatchObject({
      pages: PAGES,
      performance: [],
    });
    expect(select(["storefront/tests/design/performance.spec.ts"])).toMatchObject({
      pages: [],
      performance: [...CHECKS].sort(),
    });
  });

  it("selects a page for its references and its test page", () => {
    expect(select(["storefront/design/reference/category/Category/grid.png"]).pages).toEqual([
      "category",
    ]);
    const errorBoard = manifest.BOARDS.find((entry) => entry.route?.includes("error-board"));
    expect(select(["storefront/tests/e2e/pages/error-board.test/page.tsx"]).pages).toEqual([
      errorBoard!.page,
    ]);
  });

  it("selects the pages of the boards a manifest change touches", () => {
    const changed = MANIFEST.BOARDS.map((entry: Board) =>
      entry.page === "category" ? { ...entry, title: "changed" } : entry,
    );
    const diff = manifestChanges(MANIFEST, { ...MANIFEST, BOARDS: changed });
    expect(select(["storefront/design/manifest.ts"], diff)).toMatchObject({
      pages: ["category"],
      performance: [],
    });
    const budgets = manifestChanges(MANIFEST, {
      ...MANIFEST,
      BUDGETS: { ...manifest.BUDGETS, lcpMs: 1 },
    });
    expect(select(["storefront/design/manifest.ts"], budgets)).toMatchObject({
      pages: [],
      performance: [...CHECKS].sort(),
    });
  });

  it("reaches a recording's page through the file that sends its operation, and a route handler through its callers", () => {
    expect(select(["storefront/tests/fixtures/origin/CategoryProducts/abc.json"]).pages).toContain(
      "category",
    );
    expect(select(["storefront/app/api/search/suggest/route.ts"]).pages).toEqual(APP_PAGES);
    expect(select(["storefront/app/sitemap.xml/route.ts"]).pages).toEqual([]);
    // A route handler is named by its whole path: `/customer/account` (a redirect, P5-2) is not
    // named by the manifest's `/customer/account/createPassword/`.
    expect(select(["storefront/app/[store]/(shop)/customer/account/route.ts"]).pages).toEqual([]);
  });

  it("reads a module specifier as no naming of a route handler, and a URL path as one (#540)", () => {
    const handler = "app/[store]/(shop)/customer/account/route.ts";
    const namers = (texts: Record<string, string>) => {
      const text = new Map<string, string>([[handler, ""], ...Object.entries(texts)]);
      const imports = new Map([...text.keys()].map((file) => [file, new Set<string>()]));
      const found = routeHandlers({ imports, typeOnly: new Map(), text }).find(
        (entry: { file: string }) => entry.file === handler,
      );
      return [...(found?.namers ?? [])].sort();
    };
    expect(
      namers({
        "a.tsx": 'import { toOrderDetail } from "@/lib/customer/account";',
        "b.tsx": "import { orderDate } from './customer/account';",
        "c.tsx": 'export { orderDate } from "../lib/customer/account";',
        "d.tsx": 'const account = await import("@/lib/customer/account");',
        "e.ts": "// The mappers of `lib/customer/account.ts`.",
        "f.ts": 'vi.mock("@/customer/account");',
        "g.ts": "// The redirect app/[store]/(shop)/customer/account/route.ts.",
        "h.ts": "// `app/[store]/customer/account`.",
      }),
    ).toEqual([]);
    expect(
      namers({
        "a.tsx": 'await fetch("/customer/account");',
        "b.tsx": '<Link href="/customer/account">',
        "c.tsx": "redirect(`/customer/account?next=${next}`);",
        "d.tsx": "new URL(`${origin}/customer/account`);",
        "e.ts": 'const target = "http://shop.test:3000/customer/account";',
        "f.ts": "// Magento's e-mails link to /customer/account/ and its pages.",
        "g.tsx": 'import { x } from "@/lib/customer/account";\nredirect("/customer/account");',
        "h.tsx": 'redirect("/default/customer/account");',
        "i.tsx": 'await fetch("http://shop.test:3000/default/customer/account");',
        "j.tsx": 'const target = "//shop.test/customer/account";',
        "k.tsx": "new URL(`${origin}/default/customer/account`);",
      }),
    ).toEqual([
      "a.tsx",
      "b.tsx",
      "c.tsx",
      "d.tsx",
      "e.ts",
      "f.ts",
      "g.tsx",
      "h.tsx",
      "i.tsx",
      "j.tsx",
      "k.tsx",
    ]);
  });

  it("reads a path with a dynamic segment as naming its handler, not a static route beside it (#543)", () => {
    const routes = [
      "app/[store]/(shop)/account/downloads/file/[key]/route.ts",
      "app/[store]/(shop)/account/downloads/page.tsx",
      "app/[store]/(shop)/customer/account/[...path]/route.ts",
      "app/[store]/(shop)/customer/account/confirm/route.ts",
      "app/[store]/(shop)/customer/account/createPassword/page.tsx",
      "app/[store]/(shop)/customer/account/deep/er/page.tsx",
      // A parallel-route slot is no URL segment: this page sits at /customer/account/edit.
      "app/[store]/(shop)/customer/account/@modal/edit/page.tsx",
      "app/[store]/(shop)/customer/account/route.ts",
      "app/[store]/(shop)/newsletter/subscriber/confirm/[[...link]]/route.ts",
    ];
    const namers = (handler: string, texts: Record<string, string>) => {
      const text = new Map<string, string>([
        ...routes.map((file): [string, string] => [file, ""]),
        ...Object.entries(texts),
      ]);
      const imports = new Map([...text.keys()].map((file) => [file, new Set<string>()]));
      const found = routeHandlers({ imports, typeOnly: new Map(), text }).find(
        (entry: { file: string }) => entry.file === handler,
      );
      return [...(found?.namers ?? [])].sort();
    };
    expect(
      namers("app/[store]/(shop)/account/downloads/file/[key]/route.ts", {
        "a.tsx": "return `/account/downloads/file/${key}`;",
        "b.ts": 'export const PURCHASED_FILE_PREFIX = "/account/downloads/file/";',
        "c.ts": "// Downloaded from `/account/downloads/file/<key>`.",
        "d.tsx": 'redirect("/default/account/downloads/file/abc");',
        "e.tsx": 'await fetch("/account/downloads");',
        "f.tsx": 'await fetch("/account/downloads/file");',
        "g.tsx": 'await fetch("/account/downloads/files/abc");',
        "h.ts": "// app/[store]/(shop)/account/downloads/file/[key]/route.ts",
        "i.ts": 'import { x } from "@/lib/account/downloads/file/key";',
        "j.tsx": 'await fetch("/account/downloads/file//abc");',
        // A third party's URL is not the storefront's path; a local host's is.
        "k.ts": 'const x = "https://cdn.example.com/account/downloads/file/abc";',
        "l.ts": 'await fetch("http://localhost:3000/account/downloads/file/abc");',
      }),
    ).toEqual(["a.tsx", "b.ts", "c.ts", "d.tsx", "l.ts"]);
    // A static route beside the catch-all answers its own name; any other segment is the catch-all's.
    expect(
      namers("app/[store]/(shop)/customer/account/[...path]/route.ts", {
        "a.tsx": 'redirect("/customer/account/confirm?key=1");',
        "b.tsx": 'redirect("/customer/account/createPassword/");',
        "c.tsx": 'redirect("/customer/account");',
        "d.ts": "// Magento links to /customer/account/index/.",
        "k.tsx": 'redirect("/customer/account/edit");',
        "e.tsx": 'redirect("/customer/account/confirmed");',
        "f.tsx": "redirect(`/customer/account/${rest}`);",
        // The static routes are leaves: a path going on past one is the catch-all's.
        "g.tsx": 'redirect("/customer/account/confirm/extra");',
        "h.tsx": 'redirect("/customer/account/confirm.html");',
        "i.ts": "// See /customer/account/confirm, which signs in.",
        // Only a route right beside the catch-all is excluded, not a folder of deeper routes.
        "j.tsx": 'redirect("/customer/account/deep");',
      }),
    ).toEqual(["d.ts", "e.tsx", "f.tsx", "g.tsx", "h.tsx", "j.tsx"]);
    // An optional catch-all is named by its static part alone too.
    expect(
      namers("app/[store]/(shop)/newsletter/subscriber/confirm/[[...link]]/route.ts", {
        "a.ts": "`/newsletter/subscriber/confirm/id/${id}/code/${code}/`",
        "b.ts": 'const base = "/newsletter/subscriber/confirm";',
        "c.ts": 'const other = "/newsletter/subscriber/confirmation";',
        "d.ts": 'const unsubscribe = "/newsletter/subscriber/unsubscribe/";',
      }),
    ).toEqual(["a.ts", "b.ts"]);
  });

  it("gives every route handler with a dynamic segment a namer, and keeps static routes out (#543)", () => {
    const handlers = routeHandlers(graph) as { file: string; url: string; namers: string[] }[];
    const dynamic = handlers.filter((handler) => handler.url.includes("["));
    expect(dynamic.map((handler) => handler.url).sort()).toEqual([
      "/account/downloads/file/[key]",
      "/customer/account/[...path]",
      "/downloadable/download/[...link]",
      "/newsletter/subscriber/confirm/[[...link]]",
      "/newsletter/subscriber/unsubscribe/[[...link]]",
      "/sitemap/[...shard]",
    ]);
    // Before #543 none had one. Only Magento's e-mails link to the unsubscribe path, so only the
    // browser tests name it.
    for (const handler of dynamic) expect(handler.namers, handler.url).not.toEqual([]);
    const catchAll = dynamic.find((handler) => handler.url === "/customer/account/[...path]");
    // They name /customer/account/confirm and /customer/account/createPassword, routes of their own.
    expect(catchAll?.namers).not.toContain("components/account/check-email-view.tsx");
    expect(catchAll?.namers).not.toContain("components/account/new-password-view.tsx");
    // A change to the purchased-file handler, or to a file only it imports, selects the account page
    // through the path's prefix constant in lib/downloads/request.ts.
    for (const file of [
      "storefront/app/[store]/(shop)/account/downloads/file/[key]/route.ts",
      "storefront/lib/downloads/file.ts",
    ])
      expect(select([file]).pages, file).toContain("account");
  });

  it("selects a page for a route handler its file fetches, not one whose path its import holds (#540)", () => {
    // #534: components/account/order-view.tsx imported @/lib/customer/account, and a change to the
    // P5-2 redirect app/[store]/(shop)/customer/account/route.ts selected the account boards.
    const view = "components/account/order-view.tsx";
    const route = "storefront/app/[store]/(shop)/customer/account/route.ts";
    const withText = (extra: string) => {
      const text = new Map(graph.text);
      text.set(view, `${extra}\n${text.get(view)}`);
      return designTargets([route], {
        manifest: MANIFEST,
        manifestDiff: undefined,
        graph: { ...graph, text },
      }).pages.map((target: { page: string }) => target.page);
    };
    expect(withText('import { toOrderDetail } from "@/lib/customer/account";')).toEqual([]);
    expect(withText('void fetch("/customer/account");')).toContain("account");
  });

  it("selects every lab check for the error and not-found boundaries, whose code ships with every route", () => {
    for (const file of [
      "storefront/app/[store]/(shop)/error.tsx",
      "storefront/app/[store]/(shop)/not-found.tsx",
      "storefront/app/global-error.tsx",
    ])
      expect(select([file]).performance, file).toEqual([...CHECKS].sort());
  });

  it("follows a route handler's imports to the pages naming its path", () => {
    // The search palette, on every page, fetches /api/search/suggest; the handler calls
    // lib/search/operations.ts.
    for (const file of [
      "storefront/app/api/search/suggest/route.ts",
      "storefront/lib/search/operations.ts",
    ])
      expect(select([file]).pages, file).toEqual(APP_PAGES);
  });

  it("selects every page and check for the proxy's run-time imports and its Route recordings", () => {
    for (const file of [
      "storefront/lib/catalog/request.ts",
      "storefront/lib/store/request.ts",
      "storefront/lib/magento/magento.ts",
      "storefront/tests/fixtures/origin/Route/abc.json",
    ]) {
      const { pages, performance } = select([file]);
      expect(
        pages.filter((page) => page !== "emails"),
        file,
      ).toEqual(APP_PAGES);
      expect(performance, file).toEqual([...CHECKS].sort());
    }
  });

  it("leaves the build-check scripts out of the harness (D-103)", () => {
    for (const file of [
      "storefront/scripts/check-bundles.mjs",
      "storefront/scripts/check-shell-tags.mjs",
    ])
      expect(select([file]), file).toEqual({ pages: [], performance: [], every: [] });
  });

  it("selects every page and check for the harness and what it imports", () => {
    for (const file of [
      "storefront/scripts/design/browser.mjs",
      "storefront/scripts/design.mjs",
      "storefront/playwright.config.ts",
    ]) {
      const { pages, performance } = select([file]);
      expect(
        pages.filter((page) => page !== "emails"),
        file,
      ).toEqual(APP_PAGES);
      expect(performance, file).toEqual([...CHECKS].sort());
    }
  });

  it("selects a board whose route it cannot place for any change, and warns", () => {
    const warnings: string[] = [];
    const odd = { ...board("cart", "/checkout/somewhere"), board: "Odd.dc.html" } as Board;
    const targets = designTargets(["storefront/components/category/category-header.tsx"], {
      manifest: { ...MANIFEST, BOARDS: [...MANIFEST.BOARDS, odd] },
      manifestDiff: undefined,
      graph,
      warn: (message: string) => warnings.push(message),
    });
    expect(targets.pages.map((target: { page: string }) => target.page)).toEqual([
      "cart",
      "category",
    ]);
    expect(warnings.join("\n")).toMatch(/Odd\.dc\.html: design targets: no app files known/);
  });

  it("places every route of the manifest", () => {
    for (const entry of runnable(manifest.BOARDS).filter((b: Board) => b.route))
      expect(routeEntries(graph, entry.route!, entry.page).length, entry.board).toBeGreaterThan(0);
    for (const check of manifest.PERFORMANCE)
      expect(routeEntries(graph, check.route, check.name).length, check.name).toBeGreaterThan(0);
    expect(() => routeEntries(graph, "/some/page", "cart")).toThrow(/no app files known/);
    // A dynamic last segment: the order's number is the `[number]` folder's (P5-4).
    expect(routeEntries(graph, "/account/orders/000000031", "account")).toContain(
      "app/[store]/(shop)/account/orders/[number]/page.tsx",
    );
    const pending = {
      ...board("home", "/"),
      status: "pending",
      route: undefined,
      interactions: [
        {
          name: "menu-drawer",
          status: "enforced",
          route: "/",
          viewport: { width: 390, height: 844 },
        },
      ],
    } as Board;
    const targets = designTargets(["storefront/app/[store]/(shop)/page.tsx"], {
      manifest: { ...MANIFEST, BOARDS: [...MANIFEST.BOARDS, pending] },
      manifestDiff: undefined,
      graph,
    });
    expect(targets.pages.map((target: { page: string }) => target.page)).toContain("home");
  });

  it("names the boards each change selects, and a file every page reaches as a shared foundation (D-109)", () => {
    const tokens = designTargets(["storefront/app/styles/tokens.css"], {
      manifest,
      manifestDiff: undefined,
      graph,
    });
    expect(tokens.foundation).toEqual(["storefront/app/styles/tokens.css"]);
    expect(tokens.boards.length).toBe(
      runnable(manifest.BOARDS).filter((entry: Board) => !entry.email).length,
    );
    const component = designTargets(["storefront/components/category/category-header.tsx"], {
      manifest,
      manifestDiff: undefined,
      graph,
    });
    expect(component.foundation).toEqual([]);
    expect(component.boards.every((b: { page: string }) => b.page === "category")).toBe(true);
    const reference = designTargets(["storefront/design/reference/category/Category/board.png"], {
      manifest,
      manifestDiff: undefined,
      graph,
    });
    expect(reference.boards.map((b: { board: string }) => b.board)).toEqual(["Category.dc.html"]);
  });

  it("has an active main board for every page with a runnable board", () => {
    const pages = new Set(runnable(manifest.BOARDS).map((entry: Board) => entry.page));
    const mains = mainBoards(manifest.BOARDS);
    expect(new Set(mains.map((entry: Board) => entry.page))).toEqual(pages);
    for (const entry of mains) {
      expect(entry.board, entry.page).toBe(MAIN_BOARDS[entry.page as keyof typeof MAIN_BOARDS]);
      expect(entry.status, entry.board).toBe("active");
    }
  });
});
