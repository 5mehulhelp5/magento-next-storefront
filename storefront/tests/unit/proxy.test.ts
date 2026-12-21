import { NextRequest } from "next/server";
import { getRedirectUrl, getRewrittenUrl, isRewrite } from "next/experimental/testing/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ResolvedRoute } from "@/lib/catalog/request";

// The proxy pipeline (spec 02, section 5) with resolveRoute replaced.

const routes = vi.hoisted(() => ({
  answer: { kind: "not-found" } as ResolvedRoute,
  paths: [] as string[],
}));
vi.mock("@/lib/catalog/request", async (importActual) => {
  const actual = await importActual<typeof import("@/lib/catalog/request")>();
  return {
    ...actual,
    resolveRoute: async (_store: unknown, path: string) => {
      routes.paths.push(path);
      return routes.answer;
    },
  };
});

import { proxy } from "@/proxy";

const ORIGIN = "http://shop.test:3000";

function request(path: string, cookies: Record<string, string> = {}): NextRequest {
  const cookie = Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
  return new NextRequest(`${ORIGIN}${path}`, {
    headers: cookie ? { host: "shop.test:3000", cookie } : { host: "shop.test:3000" },
  });
}

async function run(path: string, cookies?: Record<string, string>) {
  const response = await proxy(request(path, cookies));
  return {
    status: response.status,
    rewrite: isRewrite(response) ? getRewrittenUrl(response)?.replace(ORIGIN, "") : null,
    redirect: getRedirectUrl(response)?.replace(ORIGIN, "") ?? null,
  };
}

beforeEach(() => {
  routes.answer = { kind: "not-found" };
  routes.paths.length = 0;
});

describe("before Magento", () => {
  it("301s case and a trailing slash, keeping the query", async () => {
    expect(await run("/Cordless-Drills/?brand=17")).toMatchObject({
      status: 301,
      redirect: "/cordless-drills?brand=17",
    });
  });

  it("404s internal prefixes and the store code, and a malformed escape", async () => {
    for (const path of [
      "/x-product/anything",
      "/not-found-page",
      "/default/linen-wrap-dress",
      "/%E0%A4%A",
    ]) {
      expect(await run(path)).toMatchObject({ rewrite: "/default/not-found-page" });
    }
    expect(routes.paths).toEqual([]);
  });

  it("passes Magento's e-mail link paths through unchanged", async () => {
    expect(await run("/customer/account/createPassword/?token=x")).toMatchObject({
      rewrite: "/default/customer/account/createPassword/?token=x",
    });
  });

  it("sends the guest order page's path to its page, as Magento's e-mails link it (P6-9)", async () => {
    expect(await run("/sales/guest/view/")).toMatchObject({
      rewrite: "/default/sales/guest/view/",
    });
    expect(await run("/sales/guest/view?order=000000042")).toMatchObject({
      rewrite: "/default/sales/guest/view?order=000000042",
    });
    // The cancellation link opens its own page, with or without the slash Magento writes (D-208).
    const link = "order_id=NDI%3D&confirmation_key=k&orderRef=r&action=cancel";
    for (const path of ["/sales/guest/view/", "/sales/guest/view"]) {
      const { rewrite } = await run(`${path}?${link}`);
      expect(rewrite).toMatch(/^\/default\/sales\/guest\/cancel\/?\?/);
      expect(rewrite?.split("?")[1]).toBe(link);
    }
    expect(await run("/sales/guest/view?action=view")).toMatchObject({
      rewrite: "/default/sales/guest/view?action=view",
    });
  });

  it("passes Magento's sample file paths through unchanged and 404s any other download (D-145)", async () => {
    expect(await run("/downloadable/download/sample/sample_id/1/")).toMatchObject({
      rewrite: "/default/downloadable/download/sample/sample_id/1/",
    });
    expect(await run("/downloadable/download/linkSample/link_id/2/")).toMatchObject({
      rewrite: "/default/downloadable/download/linkSample/link_id/2/",
    });
    // Any other download path goes on like any path: Magento has no such URL, so a 404.
    expect(await run("/downloadable/download/link/id/abc123")).toMatchObject({
      rewrite: "/default/not-found-page",
    });
    expect(routes.paths).toEqual(["downloadable/download/link/id/abc123"]);
  });

  it("passes a purchased file's path through with its key's case, after the session check (D-177)", async () => {
    const key = "MC4xMjM0NTYgMTcwMDAwMDAwMDEyMzQ1Ng,,";
    expect(await run(`/account/downloads/file/${key}`, { sf_session: "x" })).toMatchObject({
      rewrite: `/default/account/downloads/file/${key}`,
    });
    expect(
      await run("/account/downloads/file/MC4xMjM0NTYgMTcwMDAwMDAwMDEyMzQ1Ng%2C%2C", {
        sf_session: "x",
      }),
    ).toMatchObject({ rewrite: `/default/account/downloads/file/${key}` });
    expect(await run(`/account/downloads/file/${key}`)).toMatchObject({
      status: 302,
      redirect: "/sign-in?next=%2Faccount%2Fdownloads",
    });
    // Not a key: on like any path, case-folded.
    expect(await run("/account/downloads/file/A/B", { sf_session: "x" })).toMatchObject({
      status: 301,
    });
    expect(routes.paths).toEqual([]);
  });

  it("rewrites the home page and code-owned paths without asking Magento", async () => {
    expect(await run("/")).toMatchObject({ rewrite: "/default" });
    expect(await run("/cart")).toMatchObject({ rewrite: "/default/cart" });
    expect(await run("/search?q=dress")).toMatchObject({
      rewrite: "/default/search/x-query/ZHJlc3M?q=dress",
    });
    expect(routes.paths).toEqual([]);
  });

  it("puts a searchable query in the path, normalised, keeping the query string (D-078)", async () => {
    expect(await run("/search?q=%20Linen%20%20%2F%20co&color=4&p=2")).toMatchObject({
      rewrite: "/default/search/x-query/TGluZW4gLyBjbw?q=%20Linen%20%20%2F%20co&color=4&p=2",
    });
    expect(await run("/search")).toMatchObject({ rewrite: "/default/search" });
    expect(await run("/search?q=ab")).toMatchObject({ rewrite: "/default/search?q=ab" });
    expect(await run("/search/x-query/dress")).toMatchObject({
      rewrite: "/default/not-found-page",
    });
    expect(await run("/search/anything?q=dress")).toMatchObject({
      rewrite: "/default/not-found-page?q=dress",
    });
    expect(routes.paths).toEqual([]);
  });
});

describe("paths with a file extension (#195, D-072)", () => {
  it("404s a file the app does not serve, without asking Magento", async () => {
    for (const path of ["/apple-touch-icon.png", "/wp-login.php", "/old/women.html", "/.env.bak"]) {
      expect(await run(path), path).toMatchObject({ rewrite: "/default/not-found-page" });
    }
    expect(routes.paths).toEqual([]);
  });

  it("passes metadata files and store-code paths to the router", async () => {
    for (const path of [
      "/manifest.webmanifest",
      "/icon.png",
      "/apple-icon-180.png",
      "/default/e2e/links.test",
    ]) {
      expect(await run(path), path).toMatchObject({ status: 200, rewrite: null, redirect: null });
    }
    expect(routes.paths).toEqual([]);
  });
});

describe("cookie presence (spec 02 check 10)", () => {
  it("sends /account/* without a session cookie to sign-in", async () => {
    expect(await run("/account/orders")).toMatchObject({
      status: 302,
      redirect: "/sign-in?next=%2Faccount%2Forders",
    });
    expect(await run("/account/orders", { sf_session: "v1.x" })).toMatchObject({
      rewrite: "/default/account/orders",
    });
  });

  it("sends /checkout without a cart cookie to the cart, except a confirmation", async () => {
    expect(await run("/checkout")).toMatchObject({ status: 302, redirect: "/cart" });
    expect(await run("/checkout", { sf_cart: "v1.x" })).toMatchObject({
      rewrite: "/default/checkout",
    });
    expect(await run("/checkout/confirmation/000000123")).toMatchObject({
      rewrite: "/default/checkout/confirmation/000000123",
    });
  });

  it("lets a step's Server Action through without a cart cookie, so it can answer that the cart is gone", async () => {
    const response = await proxy(
      new NextRequest(`${ORIGIN}/checkout`, {
        method: "POST",
        headers: { host: "shop.test:3000", "next-action": "abc123" },
      }),
    );
    expect(getRedirectUrl(response)).toBeFalsy();
    expect(getRewrittenUrl(response)?.replace(ORIGIN, "")).toBe("/default/checkout");
  });

  it("404s the editor without its cookie, except its entry", async () => {
    expect(await run("/editor/cms-page/1")).toMatchObject({ rewrite: "/default/not-found-page" });
    expect(await run("/editor/enter?token=x")).toMatchObject({
      rewrite: "/default/editor/enter?token=x",
    });
    expect(await run("/editor/cms-page/1", { sf_editor: "v1.x" })).toMatchObject({
      rewrite: "/default/editor/cms-page/1",
    });
    expect(await run("/editor/cms-block/2147483647", { sf_editor: "v1.x" })).toMatchObject({
      rewrite: "/default/editor/cms-block/2147483647",
    });
  });

  it("serves the full-page preview only with the editor cookie (P3-10)", async () => {
    expect(await run("/editor/preview/cms-page/7")).toMatchObject({
      rewrite: "/default/not-found-page",
    });
    expect(await run("/editor/preview/cms-page/7", { sf_editor: "v1.x" })).toMatchObject({
      rewrite: "/default/editor/preview/cms-page/7",
    });
    expect(await run("/editor/preview/cms-block/3", { sf_editor: "v1.x" })).toMatchObject({
      rewrite: "/default/editor/preview/cms-block/3",
    });
    for (const path of [
      "/editor/preview",
      "/editor/preview/cms-page",
      "/editor/preview/cms-page/0",
      "/editor/preview/cms-product/7",
      "/editor/preview/preview/cms-page/7",
      "/editor/preview/cms-page/7/extra",
      // Above Magento's largest ID: a real 404, not the page's not-found view after its shell.
      "/editor/preview/cms-page/2147483648",
      "/editor/cms-block/9999999999",
    ]) {
      expect(await run(path, { sf_editor: "v1.x" }), path).toMatchObject({
        rewrite: "/default/not-found-page",
      });
    }
  });

  it("passes the editor's API to its route handlers, which check the session themselves", async () => {
    for (const path of [
      "/editor/api/products?q=shirt",
      "/editor/api/products/by-sku?sku=A",
      "/editor/api/categories?q=men",
      "/editor/api/categories/by-uid?uid=Mw%3D%3D",
      "/editor/api/cms-pages?identifier=about",
      "/editor/api/upload",
    ]) {
      expect(await run(path), path).toMatchObject({ rewrite: `/default${path}` });
    }
  });

  it("404s any other editor path, with the cookie too", async () => {
    for (const path of [
      "/editor",
      "/editor/api",
      "/editor/api/orders",
      "/editor/api/products/by-sku/extra",
      "/editor/api/categories/by-id",
      "/editor/cms-product/1",
      "/editor/cms-page/0",
      "/editor/cms-page/01",
      "/editor/cms-page/12345678901",
      "/editor/cms-page/1/extra",
    ]) {
      expect(await run(path, { sf_editor: "v1.x" }), path).toMatchObject({
        rewrite: "/default/not-found-page",
      });
    }
  });

  it("lets a Server Action from an editor page through without the cookie", async () => {
    const action = (path: string, method = "POST") =>
      proxy(
        new NextRequest(`${ORIGIN}${path}`, {
          method,
          headers: { host: "shop.test:3000", "next-action": "abc123" },
        }),
      );
    expect(getRewrittenUrl(await action("/editor/cms-page/1"))?.replace(ORIGIN, "")).toBe(
      "/default/editor/cms-page/1",
    );
    // Only a POST is an action, and only to an editor page.
    expect(getRewrittenUrl(await action("/editor/cms-page/1", "GET"))?.replace(ORIGIN, "")).toBe(
      "/default/not-found-page",
    );
    expect(getRewrittenUrl(await action("/editor/other"))?.replace(ORIGIN, "")).toBe(
      "/default/not-found-page",
    );
  });
});

describe("Magento's URL space", () => {
  it("rewrites each entity to its template", async () => {
    routes.answer = { kind: "product", urlKey: "linen-wrap-dress" };
    expect(await run("/linen-wrap-dress")).toMatchObject({
      rewrite: "/default/x-product/linen-wrap-dress",
    });
    routes.answer = { kind: "cms", identifier: "help/delivery" };
    expect(await run("/help/delivery")).toMatchObject({ rewrite: "/default/x-cms/help/delivery" });
  });

  it("serves a category's static view unless the query has listing parameters", async () => {
    routes.answer = { kind: "category", uid: "NQ==" };
    expect(await run("/dresses?utm_source=x")).toMatchObject({
      rewrite: "/default/x-category/NQ?utm_source=x",
    });
    // A Google result link's tag is tracking too (#577 review): the static view.
    expect(await run("/dresses?srsltid=AfmBOo")).toMatchObject({
      rewrite: "/default/x-category/NQ?srsltid=AfmBOo",
    });
    expect(
      await run("/dresses?gad_campaignid=1&_hsenc=a&_hsmi=2&mkt_tok=b&epik=c&li_fat_id=d"),
    ).toMatchObject({
      rewrite:
        "/default/x-category/NQ?gad_campaignid=1&_hsenc=a&_hsmi=2&mkt_tok=b&epik=c&li_fat_id=d",
    });
    expect(await run("/dresses?color=1")).toMatchObject({
      rewrite: "/default/x-category/NQ/refine?color=1",
    });
  });

  it("redirects, merging the incoming query under the target's own", async () => {
    routes.answer = { kind: "redirect", path: "/e2e simple", query: "?a=1", status: 302 };
    expect(await run("/e2e-old?a=2&b=3")).toMatchObject({
      status: 302,
      redirect: "/e2e%20simple?a=1&b=3",
    });
  });

  it("encodes a decoded redirect path exactly once", async () => {
    routes.answer = { kind: "redirect", path: "/café/50%-off", query: "", status: 301 };
    expect(await run("/old")).toMatchObject({ redirect: "/caf%C3%A9/50%25-off" });
  });

  it("keeps a redirect target's fragment", async () => {
    routes.answer = { kind: "redirect", path: "/size-guide", query: "#shoes", status: 301 };
    expect(await run("/old?x=1")).toMatchObject({ redirect: "/size-guide?x=1#shoes" });
  });

  it("answers 404 for a redirect target that would leave the site", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    routes.answer = { kind: "redirect", path: "//evil.example/x", query: "", status: 301 };
    expect(await run("/old")).toMatchObject({ rewrite: "/default/not-found-page" });
  });

  it("answers 404 and 503 through their targets", async () => {
    expect(await run("/nowhere")).toMatchObject({ rewrite: "/default/not-found-page" });
    routes.answer = { kind: "unavailable" };
    expect(await run("/somewhere")).toMatchObject({ rewrite: "/default/unavailable-page" });
  });

  it("looks the decoded path up", async () => {
    await run("/caf%C3%A9");
    expect(routes.paths).toEqual(["café"]);
  });
});
