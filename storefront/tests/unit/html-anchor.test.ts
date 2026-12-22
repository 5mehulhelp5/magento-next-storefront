import { describe, expect, it } from "vitest";

import { LINK_URL } from "@/blocks/fields/schema";
import { CONTENT_ID } from "@/components/shell/skip-link";
import { ANCHOR, headingAnchor } from "@/lib/html/anchor";

describe("headingAnchor (D-108)", () => {
  it("makes a heading's text into lower-case words joined by hyphens", () => {
    expect(headingAnchor("Delivery")).toBe("delivery");
    expect(headingAnchor("Size guide: women's clothing")).toBe("size-guide-womens-clothing");
    expect(headingAnchor("  Café — Ünïcode  ")).toBe("cafe-unicode");
    expect(headingAnchor("მიწოდება")).toBe("მიწოდება");
    expect(headingAnchor("!!!")).toBe("");
    expect(headingAnchor("a".repeat(100))).toHaveLength(80);
    // A canvas block whose props are not valid yet (local Magento's e2e-cms has one) has none.
    expect(headingAnchor(undefined)).toBe("");
    expect(headingAnchor(42)).toBe("");
  });

  it("never makes the id the skip link jumps to (#82)", () => {
    expect(ANCHOR.test(CONTENT_ID)).toBe(false);
    expect(headingAnchor("Page content")).not.toBe(CONTENT_ID);
  });

  it("only ever makes what the sanitiser and a link accept", () => {
    for (const text of ["Delivery", "Size guide: women's clothing", "Q&A 2026", "მიწოდება"]) {
      const anchor = headingAnchor(text);
      expect(ANCHOR.test(anchor), text).toBe(true);
      expect(LINK_URL.test(`#${anchor}`), text).toBe(true);
    }
    expect(LINK_URL.test("#")).toBe(false);
    expect(LINK_URL.test("#a b")).toBe(false);
    expect(LINK_URL.test("#a--b")).toBe(false);
    // Ids are lower case and fragments match case-sensitively; schemes keep any case (#311's review).
    expect(LINK_URL.test("#Delivery")).toBe(false);
    expect(LINK_URL.test("HTTPS://example.com/x")).toBe(true);
    expect(LINK_URL.test("Mailto:hello@example.com")).toBe(true);
  });
});
