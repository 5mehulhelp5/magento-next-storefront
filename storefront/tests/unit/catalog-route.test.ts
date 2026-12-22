import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MagentoGraphQLError, MagentoServerError, MagentoUnavailable } from "@/lib/magento/magento";
import { storeFromCode } from "@/lib/store/request";

// resolveRoute (spec 02, section 6) with Magento's client replaced: each test gets fresh module
// state (the route map, the down mark) and an empty in-process runtime cache.

const magentoCalls = vi.hoisted(() => ({
  paths: [] as string[],
  answers: [] as (() => unknown)[],
}));

vi.mock("@/lib/magento/magento", async (importActual) => {
  const actual = await importActual<typeof import("@/lib/magento/magento")>();
  return {
    ...actual,
    magento: async (_document: unknown, variables: { url: string }) => {
      magentoCalls.paths.push(variables.url);
      const next = magentoCalls.answers.shift();
      if (!next) throw new Error(`no answer queued for ${variables.url}`);
      return { data: { route: await next() }, errors: [] };
    },
  };
});

const LOCAL_CACHE = Symbol.for("shubo.storefront.runtime-cache");
const global = globalThis as unknown as Record<symbol, Map<string, { tags: Set<string> }>>;
const store = storeFromCode("default");

type Module = typeof import("@/lib/catalog/request");
let resolveRoute: Module["resolveRoute"];

beforeEach(async () => {
  vi.resetModules();
  delete global[LOCAL_CACHE];
  magentoCalls.paths.length = 0;
  magentoCalls.answers.length = 0;
  ({ resolveRoute } = await import("@/lib/catalog/request"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const product = (urlKey: string, id = 8, redirect = 0, relative = urlKey) => ({
  __typename: "SimpleProduct",
  type: "PRODUCT",
  relative_url: relative,
  redirect_code: redirect,
  uid: btoa(String(id)),
  sku: "SKU",
  url_key: urlKey,
});
const category = (urlPath: string, id = 5) => ({
  __typename: "CategoryTree",
  type: "CATEGORY",
  relative_url: urlPath,
  redirect_code: 0,
  uid: btoa(String(id)),
  url_key: urlPath.split("/").pop(),
  url_path: urlPath,
});
const cmsPage = (
  identifier: string,
  redirect = 0,
  relative = identifier,
  pageId: number | null = 3,
) => ({
  __typename: "CmsPage",
  type: "CMS_PAGE",
  relative_url: relative,
  redirect_code: redirect,
  identifier,
  page_id: pageId,
});
const nonEntityRedirect = (relative: string) => ({
  __typename: "RoutableUrl",
  type: null,
  relative_url: relative,
  redirect_code: 301,
});

function answer(...answers: (() => unknown)[]) {
  magentoCalls.answers.push(...answers);
}

const unavailable = () => {
  throw new MagentoUnavailable("Magento could not be reached", { operation: "Route" });
};
const timedOut = () => {
  const cause = new DOMException("The operation was aborted due to timeout", "TimeoutError");
  throw new MagentoUnavailable("Magento could not be reached", { operation: "Route", cause });
};

const noSuchEntity = () =>
  new MagentoGraphQLError("No such entity", { operation: "Route", status: 200 }, [
    { message: "No such entity.", category: "graphql-no-such-entity", path: ["route"] },
  ]);
// A passing fault in a resolver: a 200 whose error has no category (#234, #308).
const graphqlFault = () => {
  throw new MagentoGraphQLError("Internal server error", { operation: "Route", status: 200 }, [
    { message: "Internal server error" },
  ]);
};

function storedTags(): string[][] {
  return [...(global[LOCAL_CACHE]?.values() ?? [])].map((entry) => [...entry.tags]);
}

describe("answers", () => {
  it("resolves a product, a category and a CMS page at their own paths", async () => {
    answer(
      () => product("linen-wrap-dress"),
      () => category("women/clothing/dresses"),
      () => cmsPage("about-us"),
    );
    expect(await resolveRoute(store, "linen-wrap-dress")).toEqual({
      kind: "product",
      urlKey: "linen-wrap-dress",
    });
    expect(await resolveRoute(store, "women/clothing/dresses")).toEqual({
      kind: "category",
      uid: btoa("5"),
    });
    expect(await resolveRoute(store, "about-us")).toEqual({ kind: "cms", identifier: "about-us" });
  });

  it("is not found for null, a GraphQL error and a 500 with a GraphQL body", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    answer(
      () => null,
      () => {
        throw noSuchEntity();
      },
      () => {
        throw new MagentoServerError("Internal error", { operation: "Route", status: 500 }, []);
      },
    );
    for (const path of ["nowhere", "loop-a", "broken"]) {
      expect(await resolveRoute(store, path)).toEqual({ kind: "not-found" });
    }
  });

  it("redirects with Magento's code to the lower-cased target, keeping its query", async () => {
    answer(() => product("e2e-simple", 8, 302, "/E2E-Simple?colour=red"));
    expect(await resolveRoute(store, "e2e-moved-simple")).toEqual({
      kind: "redirect",
      path: "/e2e-simple",
      query: "?colour=red",
      status: 302,
    });
  });

  it("redirects the home page's own path to the root", async () => {
    answer(() => cmsPage("home", 301, ""));
    expect(await resolveRoute(store, "home")).toEqual({
      kind: "redirect",
      path: "/",
      query: "",
      status: 301,
    });
  });

  it("follows a redirect to a path that is not an entity, tagged with magento:all only", async () => {
    answer(() => nonEntityRedirect("e2e-nowhere"));
    expect(await resolveRoute(store, "e2e-to-nowhere")).toMatchObject({
      kind: "redirect",
      path: "/e2e-nowhere",
    });
    expect(storedTags()).toEqual([["magento:all"]]);
  });

  it("answers not found for a redirect off the site or back to the same path", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const target of ["https://evil.example/x", "//evil.example/x", "\\evil", "/Same"]) {
      answer(() => nonEntityRedirect(target));
    }
    for (const path of ["a", "b", "c", "same"]) {
      expect(await resolveRoute(store, path)).toEqual({ kind: "not-found" });
    }
  });

  it("redirects a second URL of an entity to its own (#110)", async () => {
    answer(
      () => product("signet-ring", 8, 0, "signet-ring"),
      () => product("e2e-simple", 9, 0, "e2e-alias-simple"),
      () => category("women/clothing/dresses"),
    );
    expect(await resolveRoute(store, "catalog/product/view/id/8")).toEqual({
      kind: "redirect",
      path: "/signet-ring",
      query: "",
      status: 301,
    });
    expect(await resolveRoute(store, "e2e-alias-simple")).toMatchObject({ path: "/e2e-simple" });
    expect(await resolveRoute(store, "catalog/category/view/id/5")).toMatchObject({
      path: "/women/clothing/dresses",
    });
  });

  it("does not redirect to an entity path that would leave the site", async () => {
    answer(
      () => product("/evil.example/x", 8, 0, "dress"),
      () => category("\\evil", 5),
    );
    expect(await resolveRoute(store, "dress")).toEqual({
      kind: "product",
      urlKey: "/evil.example/x",
    });
    expect(await resolveRoute(store, "women")).toEqual({ kind: "category", uid: btoa("5") });
  });

  it("answers not found for a path longer than Magento can store, without a lookup", async () => {
    expect(await resolveRoute(store, "a".repeat(256))).toEqual({ kind: "not-found" });
    expect(magentoCalls.paths).toEqual([]);
  });

  it("counts characters, not UTF-16 units, against that limit", async () => {
    answer(() => null);
    await resolveRoute(store, "😀".repeat(200));
    expect(magentoCalls.paths).toHaveLength(1);
  });

  it("decodes a redirect target Magento holds encoded, and keeps an invalid escape as typed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    answer(
      () => nonEntityRedirect("caf%C3%A9/new%20arrivals"),
      () => nonEntityRedirect("50%-off"),
      () => nonEntityRedirect("%2F%2Fevil.example/x"),
    );
    expect(await resolveRoute(store, "old-a")).toMatchObject({ path: "/café/new arrivals" });
    expect(await resolveRoute(store, "old-b")).toMatchObject({ path: "/50%-off" });
    expect(await resolveRoute(store, "old-c")).toEqual({ kind: "not-found" });
  });

  it("keeps a redirect target's fragment out of its path", async () => {
    answer(
      () => nonEntityRedirect("size-guide#shoes"),
      () => nonEntityRedirect("size-guide?a=1#shoes"),
    );
    expect(await resolveRoute(store, "old-a")).toMatchObject({
      path: "/size-guide",
      query: "#shoes",
    });
    expect(await resolveRoute(store, "old-b")).toMatchObject({
      path: "/size-guide",
      query: "?a=1#shoes",
    });
  });
});

describe("cache layers", () => {
  it("serves a repeated path from the map and shares concurrent lookups", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    answer(async () => {
      await gate;
      return product("dress");
    });
    const both = Promise.all([resolveRoute(store, "dress"), resolveRoute(store, "dress")]);
    release();
    await both;
    await resolveRoute(store, "dress");
    expect(magentoCalls.paths).toEqual(["dress"]);
  });

  it("stores entries with the entity tag, its bare sibling and magento:all", async () => {
    answer(
      () => product("dress", 42),
      () => category("women", 7),
      () => cmsPage("about-us"),
      () => cmsPage("contact", 0, "contact", null),
      () => null,
    );
    for (const path of ["dress", "women", "about-us", "contact", "nowhere"])
      await resolveRoute(store, path);
    expect(storedTags()).toEqual([
      ["cat_p_42", "cat_p", "magento:all"],
      ["cat_c_7", "cat_c", "magento:all"],
      // page_id is Shubo_ContentGraphQl's; without it only the bare tag (P3-2).
      ["cms_p_3", "cms_p", "magento:all"],
      ["cms_p", "magento:all"],
      ["magento:all"],
    ]);
  });

  it("reads the runtime cache when the map has expired, and Magento once it is stale", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    answer(
      () => product("dress"),
      () => product("dress"),
    );
    await resolveRoute(store, "dress");
    vi.advanceTimersByTime(61_000);
    await resolveRoute(store, "dress");
    expect(magentoCalls.paths).toEqual(["dress"]);
    vi.advanceTimersByTime(10 * 60_000);
    await resolveRoute(store, "dress");
    expect(magentoCalls.paths).toEqual(["dress", "dress"]);
  });

  it("serves a stale entry while Magento is unavailable, before the down mark", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    answer(
      () => product("dress"),
      () => cmsPage("about-us"),
      unavailable,
    );
    await resolveRoute(store, "dress");
    await resolveRoute(store, "about-us");
    vi.advanceTimersByTime(11 * 60_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "product", urlKey: "dress" });
    // Magento is now marked down: the stale entry is still served, without a lookup.
    expect(await resolveRoute(store, "about-us")).toEqual({ kind: "cms", identifier: "about-us" });
    expect(await resolveRoute(store, "never-seen")).toEqual({ kind: "unavailable" });
    expect(magentoCalls.paths).toEqual(["dress", "about-us", "dress"]);
  });

  it("keeps a stored entry when Magento answers 500 with a GraphQL body (#120)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["Date"] });
    const serverError = () => {
      throw new MagentoServerError("Internal error", { operation: "Route", status: 500 }, []);
    };
    answer(() => product("dress"), serverError, serverError);
    await resolveRoute(store, "dress");
    vi.advanceTimersByTime(11 * 60_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "product", urlKey: "dress" });
    vi.advanceTimersByTime(6_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "product", urlKey: "dress" });
    expect(magentoCalls.paths).toEqual(["dress", "dress", "dress"]);
    // Without a stored entry it is not found, as before.
    answer(serverError);
    expect(await resolveRoute(store, "other")).toEqual({ kind: "not-found" });
  });

  it("keeps a stored entry when Magento answers 200 with a GraphQL fault (#308)", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["Date"] });
    answer(() => product("dress"), graphqlFault, graphqlFault);
    await resolveRoute(store, "dress");
    vi.advanceTimersByTime(11 * 60_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "product", urlKey: "dress" });
    expect(logged).toHaveBeenCalledWith(
      JSON.stringify({
        event: "route.failed",
        store: "default",
        path: "dress",
        reason: "Magento answered with a GraphQL error",
      }),
    );
    // Remembered for 5 seconds only, then asked again; the stored entry is still there.
    vi.advanceTimersByTime(6_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "product", urlKey: "dress" });
    expect(magentoCalls.paths).toEqual(["dress", "dress", "dress"]);
    // Once Magento answers again, the entry it gives is stored as usual, fresh for 10 minutes.
    answer(() => product("dress"));
    vi.advanceTimersByTime(6_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "product", urlKey: "dress" });
    expect(magentoCalls.paths).toEqual(["dress", "dress", "dress", "dress"]);
    vi.advanceTimersByTime(9 * 60_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "product", urlKey: "dress" });
    expect(magentoCalls.paths).toHaveLength(4);
  });

  it("is not found for a GraphQL fault without a stored entry, for the negative freshness", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["Date"] });
    answer(graphqlFault, () => product("dress"));
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "not-found" });
    vi.advanceTimersByTime(59_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "not-found" });
    expect(magentoCalls.paths).toEqual(["dress"]);
    vi.advanceTimersByTime(2_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "product", urlKey: "dress" });
  });

  it("replaces a stored entry only when every error is route's own no-such-entity", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ["Date"] });
    const mixed = () => {
      throw new MagentoGraphQLError("Two errors", { operation: "Route", status: 200 }, [
        { message: "No such entity.", category: "graphql-no-such-entity", path: ["route"] },
        { message: "Internal server error" },
      ]);
    };
    // Partial data: route answered, a nested field's resolver found nothing.
    const nested = () => {
      throw new MagentoGraphQLError("Partial data", { operation: "Route", status: 200 }, [
        { message: "No such entity.", category: "graphql-no-such-entity", path: ["route", "sku"] },
      ]);
    };
    answer(
      () => product("dress"),
      mixed,
      nested,
      () => {
        throw noSuchEntity();
      },
    );
    await resolveRoute(store, "dress");
    vi.advanceTimersByTime(11 * 60_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "product", urlKey: "dress" });
    vi.advanceTimersByTime(6_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "product", urlKey: "dress" });
    vi.advanceTimersByTime(6_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "not-found" });
    // Not found for the negative freshness, without another lookup.
    vi.advanceTimersByTime(30_000);
    expect(await resolveRoute(store, "dress")).toEqual({ kind: "not-found" });
    expect(magentoCalls.paths).toEqual(["dress", "dress", "dress", "dress"]);
  });

  it("shortens freshness with ROUTE_CACHE_FRESH_SECONDS locally", async () => {
    vi.stubEnv("ROUTE_CACHE_FRESH_SECONDS", "2");
    vi.useFakeTimers({ toFake: ["Date"] });
    answer(
      () => product("dress"),
      () => product("dress"),
    );
    await resolveRoute(store, "dress");
    vi.advanceTimersByTime(3_000);
    await resolveRoute(store, "dress");
    expect(magentoCalls.paths).toEqual(["dress", "dress"]);
  });

  it("looks a path up again once its tag expires the stored entry", async () => {
    const { expireLocalTags } = await import("@/lib/platform/runtime-cache");
    vi.useFakeTimers({ toFake: ["Date"] });
    answer(
      () => product("dress", 42),
      () => product("dress", 42),
    );
    await resolveRoute(store, "dress");
    expireLocalTags(["cat_p_42"]);
    vi.advanceTimersByTime(61_000);
    await resolveRoute(store, "dress");
    expect(magentoCalls.paths).toEqual(["dress", "dress"]);
  });
});

describe("the down mark", () => {
  it("is set by a connection failure: other unknown paths are unavailable at once", async () => {
    answer(unavailable);
    expect(await resolveRoute(store, "a")).toEqual({ kind: "unavailable" });
    expect(await resolveRoute(store, "b")).toEqual({ kind: "unavailable" });
    expect(magentoCalls.paths).toEqual(["a"]);
  });

  it("is not set by a timeout on one path alone", async () => {
    answer(timedOut, timedOut, () => product("b"));
    expect(await resolveRoute(store, "loop")).toEqual({ kind: "unavailable" });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.advanceTimersByTime(6_000);
    expect(await resolveRoute(store, "loop")).toEqual({ kind: "unavailable" });
    expect(await resolveRoute(store, "b")).toEqual({ kind: "product", urlKey: "b" });
  });

  it("is set by timeouts on two different paths", async () => {
    answer(timedOut, timedOut);
    await resolveRoute(store, "a");
    await resolveRoute(store, "b");
    expect(await resolveRoute(store, "c")).toEqual({ kind: "unavailable" });
    expect(magentoCalls.paths).toEqual(["a", "b"]);
  });

  it("is cleared by the next answer", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    answer(
      unavailable,
      () => product("a"),
      () => product("b"),
    );
    await resolveRoute(store, "a");
    vi.advanceTimersByTime(6_000);
    expect(await resolveRoute(store, "a")).toEqual({ kind: "product", urlKey: "a" });
    expect(await resolveRoute(store, "b")).toEqual({ kind: "product", urlKey: "b" });
  });
});
