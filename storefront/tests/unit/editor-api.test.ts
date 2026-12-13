import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as categoriesByUidGet } from "@/app/[store]/(editor)/editor/api/categories/by-uid/route";
import { GET as categoriesGet } from "@/app/[store]/(editor)/editor/api/categories/route";
import { GET as cmsPagesGet } from "@/app/[store]/(editor)/editor/api/cms-pages/route";
import { GET as bySkuGet } from "@/app/[store]/(editor)/editor/api/products/by-sku/route";
import { GET as productsGet } from "@/app/[store]/(editor)/editor/api/products/route";
import { POST as uploadPost } from "@/app/[store]/(editor)/editor/api/upload/route";
import { MAX_UPLOAD_BYTES } from "@/blocks/fields/schema";
import { pageNumber, searchText } from "@/lib/cms/editor-api";
import { isSameOrigin } from "@/lib/http/origin";
import { signEditorRequest } from "@/lib/magento/editor-rest";
import { MagentoGraphQLError, MagentoUnavailable } from "@/lib/magento/magento";
import { writeEditorSession } from "@/lib/session/cookies";

// The editor's `/editor/api/*` route handlers (spec 04, sections 4.5, 5 and 6): the session, the
// Origin check, the pickers' searches against a stubbed GraphQL client, and the upload against a
// stubbed Magento media route.

type Options = Record<string, unknown>;
const jar = vi.hoisted(() => new Map<string, { value: string; options?: Options }>());
const host = vi.hoisted(() => ({ value: "shop.test:3000" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const entry = jar.get(name);
      return entry?.value ? { name, value: entry.value } : undefined;
    },
    set: (name: string, value: string, options?: Options) => jar.set(name, { value, options }),
  }),
  headers: async () => new Headers({ host: host.value }),
}));

const magento = vi.hoisted(() => vi.fn());
vi.mock("@/lib/magento/magento", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/magento/magento")>()),
  magento,
}));

const TOKEN = "d".repeat(64);
const SECRET = "e".repeat(64);
const NOW = Date.UTC(2026, 10, 22, 12);
const ORIGIN = "http://shop.test:3000";

type Call = { url: URL; method: string; headers: Record<string, string>; body: string };
const calls: Call[] = [];
let answer: (call: Call) => Response;

beforeEach(async () => {
  jar.clear();
  calls.length = 0;
  magento.mockReset();
  host.value = "shop.test:3000";
  answer = () =>
    Response.json({
      path: "wysiwyg/storefront/ab/hero-abcdef0123456789.png",
      width: 30,
      height: 20,
      mime: "image/png",
      size: 120,
    });
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("VERCEL_TARGET_ENV", undefined);
  vi.stubEnv("CI", undefined);
  vi.stubEnv("STOREFRONT_ORIGIN", ORIGIN);
  vi.stubEnv("STORE_CURRENCY", "USD");
  vi.stubEnv("SESSION_SEAL_SECRET", "s".repeat(40));
  vi.stubEnv("MAGENTO_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("MAGENTO_MEDIA_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("ORIGIN_SECRET", "a".repeat(64));
  vi.stubEnv("EDITOR_HMAC_SECRET", SECRET);
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    calls.push({
      url: new URL(url),
      method: String(init.method),
      headers: init.headers as Record<string, string>,
      body: String(init.body ?? ""),
    });
    return answer(calls[calls.length - 1]!);
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  await writeEditorSession({
    token: TOKEN,
    expiresAt: NOW / 1000 + 3600,
    store: "default",
    permissions: ["cms-page:edit"],
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const get = (path: string) => new NextRequest(`${ORIGIN}${path}`);
const signOut = () => jar.clear();

function png(size: number, type = "image/png", name = "Hero.png"): File {
  return new File([new Uint8Array(size).fill(7)], name, { type });
}

function upload(file: File | string | null, origin: string | null = ORIGIN): NextRequest {
  const form = new FormData();
  if (file !== null) form.set("file", file);
  return new NextRequest(`${ORIGIN}/editor/api/upload`, {
    method: "POST",
    body: form,
    headers: { host: "shop.test:3000", ...(origin && { origin }) },
  });
}

describe("isSameOrigin", () => {
  it("accepts only an http(s) origin whose host is the request's", () => {
    expect(isSameOrigin("http://shop.test:3000", "shop.test:3000")).toBe(true);
    expect(isSameOrigin("https://shop.example", "shop.example")).toBe(true);
    expect(isSameOrigin("https://shop.example:443", "shop.example")).toBe(false);
    expect(isSameOrigin("http://evil.test", "shop.test:3000")).toBe(false);
    expect(isSameOrigin("http://shop.test:3001", "shop.test:3000")).toBe(false);
    expect(isSameOrigin("null", "shop.test:3000")).toBe(false);
    expect(isSameOrigin("file://", "shop.test:3000")).toBe(false);
    expect(isSameOrigin(null, "shop.test:3000")).toBe(false);
    expect(isSameOrigin("http://shop.test:3000", null)).toBe(false);
  });
});

describe("searchText and pageNumber", () => {
  it("takes 2 to 100 characters, trimmed", () => {
    expect(searchText("  linen   dress ")).toBe("linen dress");
    expect(searchText("a")).toBeNull();
    expect(searchText(null)).toBeNull();
    expect(searchText("x".repeat(101))).toBeNull();
    expect(searchText("ab", 3)).toBeNull();
    expect(searchText("abc", 3)).toBe("abc");
  });

  it("takes pages 1 to 100", () => {
    expect(pageNumber(null)).toBe(1);
    expect(pageNumber("3")).toBe(3);
    for (const bad of ["0", "-1", "1.5", "101", "01", "x"]) expect(pageNumber(bad), bad).toBeNull();
  });
});

describe("GET /editor/api/products", () => {
  it("searches Magento in the session's store and answers references with an image", async () => {
    magento.mockResolvedValueOnce({
      data: {
        products: {
          total_count: 21,
          page_info: { current_page: 1, total_pages: 2 },
          items: [
            {
              uid: "MTI=",
              sku: "LW-01",
              name: "Linen Wrap",
              small_image: { url: "http://m/x.jpg" },
            },
            { uid: "bm9wZQ==", sku: "BAD", name: "Bad uid", small_image: null },
            { uid: "MTM=", sku: "LW-02", name: "Linen Top", small_image: null },
          ],
        },
      },
      errors: [],
    });
    const response = await productsGet(get("/editor/api/products?q=linen&page=1"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      items: [
        { sku: "LW-01", id: 12, name: "Linen Wrap", imageUrl: "http://m/x.jpg" },
        { sku: "LW-02", id: 13, name: "Linen Top", imageUrl: null },
      ],
      page: 1,
      totalPages: 2,
      total: 21,
    });
    const [, variables, options] = magento.mock.calls[0]!;
    expect(variables).toEqual({ search: "linen", pageSize: 20, currentPage: 1 });
    expect(options).toMatchObject({ method: "GET", store: { code: "default" } });
  });

  it("answers 401 without a session, or with one for another store, and calls nothing", async () => {
    signOut();
    expect((await productsGet(get("/editor/api/products?q=linen"))).status).toBe(401);
    await writeEditorSession({
      token: TOKEN,
      expiresAt: NOW / 1000 + 60,
      store: "de",
      permissions: [],
    });
    expect((await productsGet(get("/editor/api/products?q=linen"))).status).toBe(401);
    expect(magento).not.toHaveBeenCalled();
  });

  it("answers 400 for a short query or a bad page, and 502 when Magento fails", async () => {
    expect((await productsGet(get("/editor/api/products?q=l"))).status).toBe(400);
    // Magento's search answers nothing under 3 characters (D-066); categories search from 2.
    expect((await productsGet(get("/editor/api/products?q=ab"))).status).toBe(400);
    expect((await productsGet(get("/editor/api/products?q=linen&page=0"))).status).toBe(400);
    magento.mockRejectedValueOnce(
      new MagentoUnavailable("down", { operation: "EditorProductSearch", status: 503 }),
    );
    const failed = await productsGet(get("/editor/api/products?q=linen"));
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({ error: "failed" });
  });
});

const tileItem = (uid: string, sku: string, name: string) => ({
  __typename: "SimpleProduct",
  uid,
  sku,
  name,
  url_key: sku.toLowerCase(),
  listing_attributes: [{ code: "material", label: "Material", value: "Linen" }],
  small_image: { url: `http://m/${sku}.jpg`, label: "" },
  price_range: {
    minimum_price: { regular_price: { value: 30 }, final_price: { value: 25 } },
    maximum_price: { final_price: { value: 25 } },
  },
});

describe("GET /editor/api/products/by-sku", () => {
  it("answers the shop's listing tiles, in the order asked, and the SKUs Magento does not show", async () => {
    magento.mockResolvedValueOnce({
      data: { products: { items: [tileItem("MTM=", "B", "Bee"), tileItem("MTI=", "A", "Ay")] } },
      errors: [],
    });
    const response = await bySkuGet(get("/editor/api/products/by-sku?sku=A&sku=GONE&sku=B&sku=A"));
    expect(await response.json()).toEqual({
      items: [
        {
          uid: "MTI=",
          sku: "A",
          name: "Ay",
          urlKey: "a",
          image: { url: "http://m/A.jpg", label: "Ay" },
          price: { minimum: 25, maximum: 25, regular: 30 },
          attributes: [{ code: "material", label: "Material", value: "Linen" }],
          swatches: null,
        },
        {
          uid: "MTM=",
          sku: "B",
          name: "Bee",
          urlKey: "b",
          image: { url: "http://m/B.jpg", label: "Bee" },
          price: { minimum: 25, maximum: 25, regular: 30 },
          attributes: [{ code: "material", label: "Material", value: "Linen" }],
          swatches: null,
        },
      ],
      missing: ["GONE"],
    });
    expect(magento.mock.calls[0]![1]).toEqual({ skus: ["A", "GONE", "B"], pageSize: 3 });
    expect(magento.mock.calls[0]![2]).toMatchObject({ method: "GET" });
  });

  it("refuses no SKU, more than 48, or an empty one, and answers 401 without a session", async () => {
    const many = Array.from({ length: 49 }, (_, i) => `sku=S${i}`).join("&");
    for (const query of ["", "?sku=", `?${many}`]) {
      expect((await bySkuGet(get(`/editor/api/products/by-sku${query}`))).status, query).toBe(400);
    }
    signOut();
    expect((await bySkuGet(get("/editor/api/products/by-sku?sku=A"))).status).toBe(401);
    expect(magento).not.toHaveBeenCalled();
  });
});

describe("GET /editor/api/categories/by-uid", () => {
  it("answers category tiles in the order asked, and the uids Magento does not show", async () => {
    magento.mockResolvedValueOnce({
      data: {
        categories: {
          items: [
            { uid: "Mzc=", name: "Types", url_path: "e2e/types", image: null },
            {
              uid: "Mw==",
              name: "Women",
              url_path: "women",
              image: "http://api.shop.test:8180/media/catalog/category/w.png",
            },
            { uid: "NDA=", name: "Odd", url_path: "odd", image: "/media/odd.png" },
          ],
        },
      },
      errors: [],
    });
    const response = await categoriesByUidGet(
      get("/editor/api/categories/by-uid?uid=Mw%3D%3D&uid=WFg%3D&uid=Mzc%3D&uid=NDA%3D"),
    );
    expect(await response.json()).toEqual({
      items: [
        {
          uid: "Mw==",
          id: 3,
          name: "Women",
          path: "women",
          image: { url: "http://api.shop.test:8180/media/catalog/category/w.png", label: "Women" },
        },
        { uid: "Mzc=", id: 37, name: "Types", path: "e2e/types", image: null },
        { uid: "NDA=", id: 40, name: "Odd", path: "odd", image: null },
      ],
      missing: ["WFg="],
    });
    expect(magento.mock.calls[0]![1]).toEqual({
      uids: ["Mw==", "WFg=", "Mzc=", "NDA="],
      pageSize: 4,
    });
  });

  it("refuses no uid or more than 48", async () => {
    const many = Array.from({ length: 49 }, (_, i) => `uid=U${i}`).join("&");
    for (const query of ["", `?${many}`]) {
      expect((await categoriesByUidGet(get(`/editor/api/categories/by-uid${query}`))).status).toBe(
        400,
      );
    }
  });
});

describe("GET /editor/api/categories", () => {
  it("answers matching categories with their parents' names", async () => {
    magento.mockResolvedValueOnce({
      data: {
        categories: {
          total_count: 1,
          page_info: { current_page: 1, total_pages: 1 },
          items: [
            {
              uid: "Mw==",
              name: "Dresses",
              url_path: "women/clothing/dresses",
              breadcrumbs: [{ category_name: "Women" }, { category_name: "Clothing" }],
            },
          ],
        },
      },
      errors: [],
    });
    const response = await categoriesGet(get("/editor/api/categories?q=dress"));
    expect(await response.json()).toEqual({
      items: [
        {
          uid: "Mw==",
          id: 3,
          name: "Dresses",
          urlPath: "women/clothing/dresses",
          path: ["Women", "Clothing"],
        },
      ],
      page: 1,
      totalPages: 1,
      total: 1,
    });
  });
});

describe("GET /editor/api/cms-pages", () => {
  it("answers the page's ID and title, or 404 when the store has none", async () => {
    magento.mockResolvedValueOnce({
      data: {
        cmsPage: {
          page_id: 7,
          identifier: "about-us",
          title: "About us",
          blocks_json: '{"content":[],"root":{"props":{}}}',
          blocks_version: 1,
        },
      },
      errors: [],
    });
    const found = await cmsPagesGet(get("/editor/api/cms-pages?identifier=%2Fabout-us"));
    expect(await found.json()).toEqual({ id: 7, identifier: "about-us", title: "About us" });
    expect(magento.mock.calls[0]![1]).toEqual({ identifier: "about-us" });

    magento.mockResolvedValueOnce({ data: { cmsPage: null }, errors: [] });
    expect((await cmsPagesGet(get("/editor/api/cms-pages?identifier=gone"))).status).toBe(404);
    // Magento's own answer to an unknown URL key.
    magento.mockRejectedValueOnce(
      new MagentoGraphQLError("no such page", { operation: "CmsPage" }, [
        {
          message: 'The CMS page with the "gone" ID doesn\'t exist.',
          category: "graphql-no-such-entity",
        },
      ]),
    );
    expect((await cmsPagesGet(get("/editor/api/cms-pages?identifier=gone"))).status).toBe(404);
    magento.mockRejectedValueOnce(
      new MagentoGraphQLError("down", { operation: "CmsPage" }, [
        { message: "Internal server error" },
      ]),
    );
    expect((await cmsPagesGet(get("/editor/api/cms-pages?identifier=about"))).status).toBe(502);
    expect((await cmsPagesGet(get("/editor/api/cms-pages?identifier=a%20b"))).status).toBe(400);
  });

  it("refuses a page the shop does not show: one without a published tree (D-114)", async () => {
    magento.mockResolvedValueOnce({
      data: { cmsPage: { page_id: 3, identifier: "enable-cookies", title: "Enable Cookies" } },
      errors: [],
    });
    const response = await cmsPagesGet(get("/editor/api/cms-pages?identifier=enable-cookies"));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "notShown" });
  });
});

describe("POST /editor/api/upload", () => {
  it("sends the file to Magento's media route, signed, with the session, and answers where it is", async () => {
    const response = await uploadPost(upload(png(120)));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      path: "wysiwyg/storefront/ab/hero-abcdef0123456789.png",
      width: 30,
      height: 20,
    });
    const [call] = calls;
    expect(call!.url.pathname).toBe("/rest/default/V1/shubo-content/media");
    expect(call!.method).toBe("POST");
    expect(call!.headers["X-Shubo-Editor-Session"]).toBe(TOKEN);
    expect(JSON.parse(call!.body)).toEqual({
      file_name: "Hero.png",
      content: Buffer.from(new Uint8Array(120).fill(7)).toString("base64"),
    });
    const timestamp = call!.headers["X-Shubo-Timestamp"]!;
    expect(call!.headers["X-Shubo-Signature"]).toBe(
      signEditorRequest(SECRET, timestamp, "POST", call!.url.pathname, call!.body),
    );
  });

  it("sends the Hero's MP4 or WebM video the same way and answers only its path (#227)", async () => {
    for (const [type, name] of [
      ["video/mp4", "loop.mp4"],
      ["video/webm", "loop.webm"],
    ] as const) {
      const ext = name.split(".")[1];
      answer = () =>
        Response.json({
          path: `wysiwyg/storefront/ab/loop-abcdef0123456789.${ext}`,
          width: 0,
          height: 0,
          mime: type,
          size: 120,
        });
      const response = await uploadPost(upload(png(120, type, name)));
      expect(response.status, type).toBe(200);
      expect(await response.json()).toEqual({
        path: `wysiwyg/storefront/ab/loop-abcdef0123456789.${ext}`,
      });
    }
    expect((await uploadPost(upload(png(10, "video/quicktime", "loop.mov")))).status).toBe(400);
    // Magento reads the content: a video sent as an image (a renamed file) is not answered.
    expect((await uploadPost(upload(png(120, "image/png", "renamed.png")))).status).toBe(400);
    answer = () =>
      Response.json({
        path: "wysiwyg/storefront/ab/still-abcdef0123456789.png",
        width: 30,
        height: 20,
        mime: "image/png",
        size: 120,
      });
    expect((await uploadPost(upload(png(120, "video/mp4", "still.mp4")))).status).toBe(400);
    expect((await uploadPost(upload(png(MAX_UPLOAD_BYTES, "video/mp4", "loop.mp4")))).status).toBe(
      413,
    );
  });

  it("refuses a request without a matching Origin before reading the session or the body", async () => {
    for (const origin of [null, "http://evil.test", "null", "http://shop.test:3001"]) {
      const response = await uploadPost(upload(png(10), origin));
      expect(response.status, String(origin)).toBe(403);
      expect(await response.json()).toEqual({ error: "crossOrigin" });
    }
    expect(calls).toHaveLength(0);
  });

  it("answers 401 without a session", async () => {
    signOut();
    expect((await uploadPost(upload(png(10)))).status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it("refuses a file of 3.5 MB or more, another type, or no file, without calling Magento", async () => {
    expect((await uploadPost(upload(png(MAX_UPLOAD_BYTES)))).status).toBe(413);
    expect((await uploadPost(upload(png(10, "image/svg+xml", "x.svg")))).status).toBe(400);
    expect((await uploadPost(upload(png(0)))).status).toBe(400);
    expect((await uploadPost(upload("text"))).status).toBe(400);
    expect((await uploadPost(upload(null))).status).toBe(400);
    const extra = new FormData();
    extra.set("file", png(10));
    extra.set("path", "../../etc/passwd");
    const withExtra = new NextRequest(`${ORIGIN}/editor/api/upload`, {
      method: "POST",
      body: extra,
      headers: { host: "shop.test:3000", origin: ORIGIN },
    });
    expect((await uploadPost(withExtra)).status).toBe(400);
    expect(calls).toHaveLength(0);
    expect((await uploadPost(upload(png(MAX_UPLOAD_BYTES - 1)))).status).toBe(200);
  });

  it("passes Magento's reason for refusing an image on to the editor", async () => {
    answer = () =>
      Response.json(
        { message: "The image is 9000 × 10 pixels; …", parameters: { reason: "image" } },
        { status: 400 },
      );
    const response = await uploadPost(upload(png(10)));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "invalid",
      message: "The image is 9000 × 10 pixels; …",
    });
  });

  it("treats Magento's other 400 (a rejected signature) as a failure", async () => {
    answer = () =>
      Response.json(
        { message: "The request signature or its timestamp was rejected." },
        { status: 400 },
      );
    const response = await uploadPost(upload(png(10)));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "failed" });
  });

  it("clears the cookie when Magento has ended the session, and keeps it on 403", async () => {
    answer = () => Response.json({ message: "no" }, { status: 403 });
    expect((await uploadPost(upload(png(10)))).status).toBe(403);
    expect(jar.get("sf_editor")?.value).toBeTruthy();
    answer = () => Response.json({ message: "expired" }, { status: 401 });
    expect((await uploadPost(upload(png(10)))).status).toBe(401);
    expect(jar.get("sf_editor")?.value).toBe("");
  });
});
