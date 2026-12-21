import { readFile } from "node:fs/promises";

import { describe, expect, it, vi } from "vitest";

import { unavailableDocument } from "@/app/[store]/(shop)/unavailable-page/document";
import { translator } from "@/lib/i18n/messages";
import { en } from "@/messages/en";

// The 503 page (spec 02, section 8; P7-7): its document repeats tokens and font files it cannot
// import, and its handler never waits long for the shop's name.

const chrome = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/store/root", () => ({ storeChrome: chrome.read }));
const { GET } = await import("@/app/[store]/(shop)/unavailable-page/route");

const source = (relative: string) =>
  readFile(new URL(`../../${relative}`, import.meta.url), "utf8");
const page = (name: string | null) =>
  unavailableDocument({ locale: "en-US", name, t: translator("en-US") });

describe("the document", () => {
  it("shows the shop's name, the status and the board's words", () => {
    const html = page("North Loom");
    expect(html).toContain('<html lang="en-US">');
    expect(html).toContain('<span class="name">North Loom</span>');
    for (const text of [en.unavailable.status, en.unavailable.title, en.unavailable.page]) {
      expect(html).toContain(`>${text}<`);
    }
  });

  it("escapes the name, and has no header without one", () => {
    expect(page("<b>A&B</b>")).toContain("&lt;b&gt;A&amp;B&lt;/b&gt;");
    expect(page(null)).not.toContain("<header>");
  });

  it("repeats the tokens of tokens.css", async () => {
    const tokens = await source("app/styles/tokens.css");
    const declared = page(null).match(/^--[\w-]+: [^;]+;/gm) ?? [];
    expect(declared).toHaveLength(6);
    for (const declaration of declared) expect(tokens).toContain(declaration);
  });

  it("names the build's font files, as design/fonts/ holds them", async () => {
    type Face = { family: string; weight: string; unicodeRange: string; file: string };
    const faces = JSON.parse(await source("design/fonts/fonts.json")) as Face[];
    const used = [
      ...page(null).matchAll(
        /font-family:"([^"]+)";font-weight:([^;]+);[^}]*media\/([^)]+)\)[^}]*unicode-range:([^}]+)\}/g,
      ),
    ];
    expect(used).toHaveLength(3);
    for (const [, family, weight, file, unicodeRange] of used) {
      expect(faces).toContainEqual(expect.objectContaining({ family, weight, file, unicodeRange }));
    }
  });
});

describe("the handler", () => {
  const get = () =>
    GET(new Request("http://shop.test/x"), { params: Promise.resolve({ store: "default" }) });

  it("answers 503 with Retry-After, never stored", async () => {
    chrome.read.mockResolvedValue({ locale: "en-US", name: "North Loom" });
    const response = await get();
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toContain("North Loom");
  });

  it("answers 503 for a store code the shop does not have", async () => {
    const response = await GET(new Request("http://shop.test/x"), {
      params: Promise.resolve({ store: "no-such-store" }),
    });
    expect(response.status).toBe(503);
  });

  it.each([
    ["never answers", () => new Promise(() => {})],
    ["fails", () => Promise.reject(new Error("down"))],
  ])("answers without the name when the store config %s", async (_, read) => {
    chrome.read.mockImplementation(read);
    const response = await get();
    expect(response.status).toBe(503);
    expect(await response.text()).toContain(en.unavailable.title);
  });
});
