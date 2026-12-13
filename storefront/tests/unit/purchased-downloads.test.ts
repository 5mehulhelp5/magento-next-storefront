import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NextRequest } from "next/server";

import { GET, HEAD, POST } from "@/app/[store]/(shop)/account/downloads/file/[key]/route";
import { purchasedHeaders } from "@/lib/downloads/file";
import { DownloadNoticeInput, PurchasedFileInput, purchasedFilePath } from "@/lib/downloads/input";
import { fetchPurchasedFile } from "@/lib/downloads/operations";
import { toPurchasedDownload } from "@/lib/downloads/purchased";
import { storeFromCode } from "@/lib/store/request";

// The account's purchased downloads (#441, D-177, D-178): the list's mapping, the request to
// Shubo_Downloads' endpoint with the session's token, and the route handler that streams its file
// for the signed-in customer and gives a guest, another customer's link or a refused one no file.

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  connection: async () => {},
}));

let session: { token: string } | null = null;
vi.mock("@/lib/session/cookies", () => ({ readSession: async () => session }));

const KEY = "MC4xMjM0NTYgMTcwMDAwMDAwMDEyMzQ1Ng,,";

const sent: { url: string; init: RequestInit; headers: Headers }[] = [];
let answer: () => Response;

beforeEach(() => {
  sent.length = 0;
  session = { token: "customer-token" };
  vi.stubEnv("MAGENTO_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("ORIGIN_SECRET", "a".repeat(64));
  answer = () => new Response("%PDF-1.4", { headers: { "Content-Length": "8" } });
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    sent.push({ url: String(url), init, headers: new Headers(init.headers) });
    return answer();
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("toPurchasedDownload", () => {
  const item = {
    order_increment_id: "000000042",
    date: "2026-12-01 09:30:00",
    status: "available",
    remaining_downloads: "3",
    title: "Linen pattern",
    link_title: "Sizes 34-40",
    link_hash: KEY,
  };

  it("keeps Magento's order, day, status, count, titles and key", () => {
    expect(toPurchasedDownload(item)).toEqual({
      order: "000000042",
      date: "2026-12-01",
      title: "Linen pattern",
      linkTitle: "Sizes 34-40",
      status: "available",
      remaining: 3,
      key: KEY,
    });
  });

  it("reads Magento's word for no limit as no limit, and any other status as unavailable", () => {
    const download = toPurchasedDownload({
      ...item,
      remaining_downloads: "Unlimited",
      status: "refunded",
      date: "not a date",
    });
    expect(download?.remaining).toBeNull();
    expect(download?.status).toBe("unavailable");
    expect(download?.date).toBeNull();
    expect(toPurchasedDownload({ ...item, status: "pending" })?.status).toBe("pending");
    expect(toPurchasedDownload({ ...item, status: "expired" })?.status).toBe("expired");
  });

  it("drops a link title equal to the product's and an item with no order", () => {
    expect(toPurchasedDownload({ ...item, link_title: "Linen pattern" })?.linkTitle).toBeNull();
    expect(toPurchasedDownload({ ...item, title: null })?.title).toBe("Sizes 34-40");
    expect(toPurchasedDownload({ ...item, order_increment_id: null })).toBeNull();
    expect(toPurchasedDownload(null)).toBeNull();
  });
});

describe("the key's schema", () => {
  it("takes Magento's keys and nothing else", () => {
    expect(PurchasedFileInput.safeParse({ key: KEY }).success).toBe(true);
    expect(PurchasedFileInput.safeParse({ key: "abc-_,123" }).success).toBe(true);
    for (const key of ["", "../etc", "a/b", "a b", "a%2Fb", "a".repeat(256), "ab=", "a+b"]) {
      expect(PurchasedFileInput.safeParse({ key }).success, key).toBe(false);
    }
    expect(PurchasedFileInput.safeParse({ key: KEY, customer: 7 }).success).toBe(false);
    expect(purchasedFilePath(KEY)).toBe(`/account/downloads/file/${KEY}`);
  });

  it("names only the page's notices", () => {
    for (const notice of ["missing", "pending", "expired", "unavailable", "failed", "elsewhere"]) {
      expect(DownloadNoticeInput.safeParse(notice).success, notice).toBe(true);
    }
    expect(DownloadNoticeInput.safeParse("<script>").success).toBe(false);
    expect(DownloadNoticeInput.safeParse(["expired"]).success).toBe(false);
  });
});

describe("fetchPurchasedFile", () => {
  const store = storeFromCode("default");

  it("posts the key with the customer's token and the origin secret, uncompressed, in the store's view", async () => {
    const file = await fetchPurchasedFile(store, "customer-token", KEY);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe(
      "http://api.shop.test:8180/shubo-downloads/link/download?___store=default",
    );
    expect(sent[0]!.init.method).toBe("POST");
    expect(sent[0]!.init.redirect).toBe("manual");
    expect(String(sent[0]!.init.body)).toBe(`id=${encodeURIComponent(KEY)}`);
    expect(sent[0]!.headers.get("authorization")).toBe("Bearer customer-token");
    expect(sent[0]!.headers.get("x-origin-secret")).toBe("a".repeat(64));
    expect(sent[0]!.headers.get("accept-encoding")).toBe("identity");
    expect(file.kind === "file" && file.contentLength).toBe("8");
  });

  it("reads Magento's refusals", async () => {
    answer = () => new Response(null, { status: 401 });
    expect(await fetchPurchasedFile(store, "t", KEY)).toEqual({ kind: "signedOut" });
    answer = () => new Response(null, { status: 404 });
    expect(await fetchPurchasedFile(store, "t", KEY)).toEqual({
      kind: "refused",
      reason: "missing",
    });
    for (const reason of ["pending", "expired", "unavailable"] as const) {
      answer = () =>
        new Response(null, { status: 403, headers: { "X-Shubo-Download-Refused": reason } });
      expect(await fetchPurchasedFile(store, "t", KEY)).toEqual({ kind: "refused", reason });
    }
    answer = () =>
      new Response(null, { status: 403, headers: { "X-Shubo-Download-Refused": "odd" } });
    expect(await fetchPurchasedFile(store, "t", KEY)).toEqual({
      kind: "refused",
      reason: "unavailable",
    });
    answer = () =>
      new Response(null, { status: 302, headers: { Location: "/customer/account/login" } });
    expect((await fetchPurchasedFile(store, "t", KEY)).kind).toBe("unavailable");
    answer = () => new Response("", { status: 503 });
    expect((await fetchPurchasedFile(store, "t", KEY)).kind).toBe("unavailable");
  });

  it("is unavailable when Magento does not answer", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    expect((await fetchPurchasedFile(store, "t", KEY)).kind).toBe("unavailable");
  });
});

describe("/account/downloads/file/<key>", () => {
  const SAME_ORIGIN = "http://shop.test:3000";

  async function open(
    key: string,
    { store = "default", origin = SAME_ORIGIN as string | null } = {},
  ) {
    const headers: Record<string, string> = { host: "shop.test:3000" };
    if (origin !== null) headers.origin = origin;
    return POST(
      new NextRequest(`http://shop.test:3000/${store}/account/downloads/file/${key}`, {
        method: "POST",
        headers,
      }),
      { params: Promise.resolve({ store, key }) },
    );
  }

  it("streams the signed-in customer's file as a private attachment", async () => {
    answer = () =>
      new Response("%PDF-1.4", {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Length": "8",
          "Content-Disposition": 'attachment; filename="pattern.pdf"',
          "Set-Cookie": "PHPSESSID=x",
        },
      });
    const response = await open(KEY);
    expect(response.status).toBe(200);
    expect(Object.fromEntries(response.headers)).toEqual({
      "cache-control": "private, no-store",
      "content-disposition": `attachment; filename="pattern.pdf"; filename*=UTF-8''pattern.pdf`,
      "content-length": "8",
      "content-type": "application/pdf",
      "x-content-type-options": "nosniff",
    });
    expect(await response.text()).toBe("%PDF-1.4");
    expect(sent[0]!.headers.get("authorization")).toBe("Bearer customer-token");
  });

  it("refuses a POST from another site, or one without an Origin, and asks Magento nothing", async () => {
    for (const origin of ["http://evil.test", "null", null]) {
      const response = await open(KEY, { origin });
      expect(response.status, String(origin)).toBe(303);
      expect(response.headers.get("location")).toBe("/account/downloads?download=elsewhere");
    }
    expect(sent).toHaveLength(0);
  });

  it("spends nothing on GET or HEAD", async () => {
    for (const response of [await GET(), await HEAD()]) {
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("POST");
    }
    expect(sent).toHaveLength(0);
  });

  it("sends a guest to sign-in and asks Magento nothing", async () => {
    session = null;
    const response = await open(KEY);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/sign-in?next=%2Faccount%2Fdownloads");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(sent).toHaveLength(0);
  });

  it("gives another customer's link, or a key that is no key, no file", async () => {
    answer = () => new Response(null, { status: 404 });
    let response = await open(KEY);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/account/downloads?download=missing");
    response = await open("..%2F..%2Fapp%2Fetc");
    expect(response.headers.get("location")).toBe("/account/downloads?download=missing");
    response = await open("%E0%A4%A");
    expect(response.headers.get("location")).toBe("/account/downloads?download=missing");
    expect(sent).toHaveLength(1);
  });

  it("reads a key whose commas the URL carries encoded", async () => {
    const response = await open(KEY.replaceAll(",", "%2C"));
    expect(response.status).toBe(200);
    expect(String(sent[0]!.init.body)).toBe(`id=${encodeURIComponent(KEY)}`);
  });

  it("names Magento's refusal and a failure on the page", async () => {
    answer = () =>
      new Response(null, { status: 403, headers: { "X-Shubo-Download-Refused": "expired" } });
    expect((await open(KEY)).headers.get("location")).toBe("/account/downloads?download=expired");
    answer = () => new Response(null, { status: 503 });
    expect((await open(KEY)).headers.get("location")).toBe("/account/downloads?download=failed");
    answer = () => new Response(null, { status: 401 });
    expect((await open(KEY)).headers.get("location")).toBe("/account/downloads");
  });

  it("knows no other store", async () => {
    await expect(open(KEY, { store: "elsewhere" })).rejects.toThrow();
  });
});

describe("purchasedHeaders", () => {
  it("never lets a cache keep one customer's file", () => {
    const headers = purchasedHeaders({
      contentType: "text/plain",
      contentLength: null,
      contentDisposition: null,
    });
    expect(headers.get("cache-control")).toBe("private, no-store");
    expect(headers.get("content-disposition")).toBe("attachment");
  });
});
