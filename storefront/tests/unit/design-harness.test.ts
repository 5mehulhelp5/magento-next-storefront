import { readFileSync } from "node:fs";

import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";

import {
  BOARDS,
  BUDGETS,
  DESIGN_IMAGE,
  JS_BUDGET_EXCEPTIONS,
  PERFORMANCE,
  budgetsFor,
} from "@/design/manifest";
import { colourDistance, toOklab } from "@/scripts/design/colour.mjs";
import {
  compareImages,
  compareLayout,
  subpixelShift,
  TOLERANCE,
} from "@/scripts/design/compare.mjs";
import { elementKey, normaliseFamily, normaliseLayout } from "@/scripts/design/extract.mjs";
import { readBuildFonts } from "@/scripts/design/fonts.mjs";
import { findOrphans } from "@/scripts/design-export.mjs";
import { compareHashes, compareManifest, recordVersions } from "@/scripts/design-source.mjs";
import { undersizedTargets } from "@/tests/design/interactions/controls";
import { wheelPoint } from "@/tests/design/interactions/drawers";
import { END_STATES } from "@/tests/design/interactions/end-states";
import { animationEasing, motionFailures, splitList } from "@/tests/design/interactions/motion";
import { applyBlocks, generateBlocks, rem } from "@/scripts/design-tokens.mjs";
import { magentoBoards, summarise } from "@/scripts/design.mjs";
import { withDefaults } from "@/scripts/design/canvas.mjs";

// The design-to-code harness's own logic (spec 11; DS-5): colour normalisation, the layout and pixel
// comparisons, the token generator, the source and manifest checks, the font reader and the summary.
// The browser half (export, tests) runs in the Docker browser through pnpm design:export and
// pnpm test:design.

describe("toOklab", () => {
  it("reads the board's oklch() and the build's lab() of one token as the same colour", () => {
    // --foreground, light: the board computes oklch(), Lightning CSS writes lab() for the build.
    const board = toOklab("oklch(0.2 0.012 255)");
    const build = toOklab("lab(7.1945 -0.7283 -4.2654)");
    expect(colourDistance(board, build)).toBeLessThan(TOLERANCE.colour);
  });

  it("reads rgb(), oklab(), color(srgb) and transparent", () => {
    expect(toOklab("rgb(255, 255, 255)")[0]).toBeCloseTo(1, 4);
    expect(toOklab("rgba(0, 0, 0, 0.5)")[3]).toBe(0.5);
    expect(toOklab("oklab(0.5 0.1 -0.1 / 0.4)")).toEqual([0.5, 0.1, -0.1, 0.4]);
    expect(toOklab("color(srgb 1 1 1)")[0]).toBeCloseTo(1, 4);
    expect(toOklab("transparent")).toEqual([0, 0, 0, 0]);
  });

  it("refuses a form it does not know, rather than comparing wrongly", () => {
    expect(() => toOklab("hwb(0 0% 0%)")).toThrow(/not handled/);
    expect(() => toOklab("red")).toThrow(/not a colour/);
  });

  it("counts an alpha difference, and two transparent colours as equal", () => {
    expect(colourDistance([0.5, 0, 0, 1], [0.5, 0, 0, 0.5])).toBe(0.5);
    expect(colourDistance([0.9, 0.1, 0, 0], [0.1, 0, 0.1, 0])).toBe(0);
  });
});

const style = (overrides: Record<string, string> = {}) => ({
  fontFamily: "Archivo, ui-sans-serif",
  fontSize: "14px",
  color: "oklch(0.2 0.012 255)",
  borderTopWidth: "0px",
  borderTopColor: "oklch(0.9 0.005 255)",
  paddingLeft: "32px",
  ...overrides,
});

function layout(
  elements: {
    role: string;
    name: string;
    x: number;
    width: number;
    tag?: string;
    styles?: Record<string, string>;
  }[],
) {
  return normaliseLayout({
    origin: { x: 0, y: 0, width: 1440, height: 400 },
    elements: elements.map((element) => ({
      role: element.role,
      name: element.name,
      tag: element.tag ?? element.role,
      masked: false,
      box: { x: element.x, y: 0, width: element.width, height: 20 },
      styles: element.styles ?? style(),
    })),
  });
}

describe("compareLayout", () => {
  const board = layout([
    { role: "main", name: "", x: 0, width: 1440 },
    { role: "paragraph", name: "404", x: 32, width: 24 },
  ]);

  it("passes when every box is within 1 px and every style equal", () => {
    const page = layout([
      { role: "main", name: "", x: 0, width: 1440.6 },
      { role: "paragraph", name: "404", x: 33, width: 24 },
    ]);
    expect(compareLayout(board, page)).toEqual([]);
  });

  it("names the element and the property when the old page gutter is back", () => {
    const page = layout([
      { role: "main", name: "", x: 80, width: 1280, styles: style({ paddingLeft: "16px" }) },
      { role: "paragraph", name: "404", x: 16, width: 24 },
    ]);
    expect(compareLayout(board, page)).toEqual([
      "main width 1440 → 1280",
      "main x 0 → 80",
      "main paddingLeft 32px → 16px",
      'paragraph "404" x 32 → 16',
    ]);
  });

  it("does not compare an image slot's text properties, but its box, background and the rest (#337)", () => {
    const slots = (tag: string, styles: Record<string, string>) =>
      layout([{ role: "slot", name: "", x: 32, width: 32, tag, styles: style(styles) }]);
    const boardSlot = slots("div", { color: "oklch(0.2 0.012 255)", fontSize: "14px" });
    const transparent = { color: "rgba(0, 0, 0, 0)", fontSize: "16px" };
    expect(compareLayout(boardSlot, slots("img", transparent))).toEqual([]);
    expect(compareLayout(boardSlot, slots("span", transparent))).toEqual([
      "slot fontSize 14px → 16px",
      "slot color oklab(0.2000 -0.0031 -0.0116) → oklab(0.0000 0.0000 0.0000 / 0.0000)",
    ]);
    expect(compareLayout(boardSlot, slots("img", { ...transparent, paddingLeft: "0px" }))).toEqual([
      "slot paddingLeft 32px → 0px",
    ]);
    expect(
      compareLayout(
        slots("div", { color: "oklch(0.2 0.012 255)", backgroundColor: "oklch(0.95 0.005 255)" }),
        slots("img", { ...transparent, fontSize: "14px", backgroundColor: "rgba(0, 0, 0, 0)" }),
      ),
    ).toEqual([
      "slot backgroundColor oklab(0.9500 -0.0013 -0.0048) → oklab(0.0000 0.0000 0.0000 / 0.0000)",
    ]);
    // A page image paired with a board element that is not a slot (a pair the order misaligned)
    // keeps its text check.
    const paragraph = layout([{ role: "paragraph", name: "", x: 32, width: 32 }]);
    const image = layout([
      { role: "paragraph", name: "", x: 32, width: 32, tag: "img", styles: style(transparent) },
    ]);
    expect(compareLayout(paragraph, image)).toEqual([
      "paragraph fontSize 14px → 16px",
      "paragraph color oklab(0.2000 -0.0031 -0.0116) → oklab(0.0000 0.0000 0.0000 / 0.0000)",
    ]);
  });

  it("reports elements missing on either side, and honours pairs, extras and waivers", () => {
    const page = layout([
      { role: "main", name: "", x: 0, width: 1440 },
      { role: "searchbox", name: "404", x: 32, width: 24 },
      { role: "navigation", name: "Shop", x: 32, width: 24 },
    ]);
    expect(compareLayout(board, page)).toEqual([
      'paragraph "404" missing from the page',
      'searchbox "404" not on the board',
      'navigation "Shop" not on the board',
    ]);
    expect(
      compareLayout(board, page, {
        pairs: [{ board: 'paragraph "404"', page: 'searchbox "404"' }],
        extra: [{ page: 'navigation "Shop"' }],
      }),
    ).toEqual([]);
    // A key ending in `*` names every key that starts with the rest.
    expect(
      compareLayout(board, page, {
        pairs: [{ board: 'paragraph "404"', page: 'searchbox "404"' }],
        extra: [{ page: "navigation *" }],
      }),
    ).toEqual([]);
  });

  it("leaves a waived element out on both sides, and a waived property out of one element", () => {
    const page = layout([
      { role: "main", name: "", x: 0, width: 1440 },
      { role: "paragraph", name: "404", x: 90, width: 24 },
    ]);
    const decision = { reason: "r", decision: "#1" };
    expect(
      compareLayout(board, page, { waived: [{ element: 'paragraph "404"', ...decision }] }),
    ).toEqual([]);
    expect(
      compareLayout(board, page, {
        waived: [{ element: 'paragraph "404"', property: "x", ...decision }],
      }),
    ).toEqual([]);
    expect(
      compareLayout(board, page, {
        waived: [{ element: 'paragraph "404"', property: "width", ...decision }],
      }),
    ).toEqual(['paragraph "404" x 32 → 90']);
  });

  it("compares colours by OKLab distance and ignores the colour of a border with no width", () => {
    const page = layout([
      {
        role: "main",
        name: "",
        x: 0,
        width: 1440,
        styles: style({ borderTopColor: "rgb(255, 0, 0)" }),
      },
      {
        role: "paragraph",
        name: "404",
        x: 32,
        width: 24,
        styles: style({ color: "oklch(0.25 0.012 255)" }),
      },
    ]);
    const failures = compareLayout(board, page);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatch(/^paragraph "404" color oklab\(0\.2000 .*\) → oklab\(0\.2500 /);
  });
});

function png(
  width: number,
  height: number,
  paint: (x: number, y: number) => [number, number, number],
) {
  const image = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = paint(x, y);
      image.data.set([r, g, b, 255], (y * width + x) * 4);
    }
  }
  return PNG.sync.write(image);
}

describe("compareImages", () => {
  const white = png(100, 100, () => [255, 255, 255]);

  it("passes identical crops and fails above 0.1 % of differing pixels", () => {
    expect(compareImages(white, white)).toMatchObject({ pass: true, different: 0 });
    const spot = png(100, 100, (x, y) => (x < 4 && y < 4 ? [0, 0, 0] : [255, 255, 255]));
    expect(compareImages(white, spot)).toMatchObject({ pass: false, different: 16 });
  });

  it("pads a crop 1 px larger and fails one that is 2 px off", () => {
    expect(
      compareImages(
        white,
        png(101, 100, () => [255, 255, 255]),
      ).sizeOk,
    ).toBe(true);
    expect(
      compareImages(
        white,
        png(100, 102, () => [255, 255, 255]),
      ).sizeOk,
    ).toBe(false);
  });
});

describe("normalising", () => {
  it("takes the first family, without quotes or next/font's hashed prefix", () => {
    expect(normaliseFamily('"Archivo", ui-sans-serif')).toBe("Archivo");
    expect(normaliseFamily("__Archivo_3c2f1a, __Archivo_Fallback_3c2f1a")).toBe("Archivo");
    expect(normaliseFamily("JetBrains Mono, monospace")).toBe("JetBrains Mono");
  });

  it("keys elements by role, heading level and accessible name", () => {
    expect(elementKey({ role: "heading", name: "Page not found", level: 1 })).toBe(
      'heading[1] "Page not found"',
    );
    expect(elementKey({ role: "list", name: "" })).toBe("list");
  });
});

describe("design:tokens", () => {
  const tokens = JSON.parse(readFileSync("design/source/design-system/tokens.json", "utf8"));
  const css = readFileSync("app/styles/tokens.css", "utf8");

  it("generates exactly the committed blocks (what design:tokens --check runs)", () => {
    expect(applyBlocks(css, generateBlocks(tokens))).toBe(css);
  });

  it("writes every colour token as light-dark(), sizes in rem and radii as fractions", () => {
    const blocks = generateBlocks(tokens);
    expect(blocks.colours).toContain(
      "--primary: light-dark(oklch(0.57 0.19 33), oklch(0.71 0.17 36));",
    );
    expect(blocks["type-scale"]).toContain("--text-3xl: 2.75rem;");
    expect(blocks.radii).toContain("--radius-md: calc(var(--radius) * 0.75);");
    expect(rem("12px")).toBe("0.75rem");
  });

  it("notices a hand edit inside a block and a block without markers", () => {
    const edited = css.replace("--duration-fast: 120ms;", "--duration-fast: 100ms;");
    expect(applyBlocks(edited, generateBlocks(tokens))).toBe(css);
    expect(() => applyBlocks("", generateBlocks(tokens))).toThrow(/no design:tokens markers/);
  });
});

describe("design:source", () => {
  it("lists changed, added and missing files", () => {
    expect(compareHashes({ a: "1", b: "2" }, { a: "1", b: "3", c: "4" })).toEqual([
      "design/source/b changed",
      "design/source/c is not in source.json",
    ]);
    expect(compareHashes({ a: "1" }, {})).toEqual(["design/source/a is missing"]);
  });

  it("checks the manifest against the canvas", () => {
    const canvas = {
      boards: {
        "A.dc.html": { page: "home", title: "A", w: 1440, h: 100 },
        "B.dc.html": { page: "home", title: "B", w: 390, h: 100 },
      },
    };
    const props = () => ({ theme: { editor: "enum", default: "light" } });
    const entry = {
      board: "A.dc.html",
      page: "home",
      title: "A",
      width: 1440,
      height: 100,
      theme: "light",
      themeProp: true,
      status: "active",
      regions: [{ name: "main", status: "expected-fail" }],
    };
    expect(compareManifest([entry, { ...entry, board: "C.dc.html" }], canvas, props)).toEqual([
      "A.dc.html is active but has no route",
      "A.dc.html: region main is expected-fail without an issue",
      "B.dc.html (B) is on the canvas but not in design/manifest.ts",
      "C.dc.html is in design/manifest.ts but not on the canvas",
    ]);
  });
});

describe("the manifest", () => {
  it("lists the 123 boards; the shell, P3-9's areas included, enforced on every active board", () => {
    expect(BOARDS).toHaveLength(123);
    const notFound = BOARDS.find((entry) => entry.board === "NotFound.dc.html")!;
    expect(notFound.status).toBe("active");
    expect(notFound.regions?.map((region) => [region.name, region.status, region.issue])).toEqual([
      ["announcement", "enforced", undefined],
      ["header", "enforced", undefined],
      ["main", "enforced", undefined],
      ["footer", "enforced", undefined],
      ["footer-columns", "enforced", undefined],
    ]);
    // The status pages' `main` (DS-5, DS-10) is enforced on all three active status boards.
    for (const file of ["NotFound.dc.html", "NotFound-mobile.dc.html", "ErrorPage.dc.html"]) {
      const main = BOARDS.find((entry) => entry.board === file)!.regions!;
      expect(main.find((region) => region.name === "main")?.status).toBe("enforced");
    }
    const active = BOARDS.filter((entry) => entry.status === "active");
    expect(active.map((entry) => entry.board).toSorted()).toEqual([
      "Account-addresses-empty-mobile.dc.html",
      "Account-addresses.dc.html",
      "Account-addressform-mobile.dc.html",
      "Account-cancel-done-mobile.dc.html",
      "Account-cancel-done.dc.html",
      "Account-cancel-failed-mobile.dc.html",
      "Account-cancel-failed.dc.html",
      "Account-cancel-invalid-mobile.dc.html",
      "Account-cancel-invalid.dc.html",
      "Account-cancel-mobile.dc.html",
      "Account-cancel.dc.html",
      "Account-checkemail-mobile.dc.html",
      "Account-forgot-mobile.dc.html",
      "Account-forgot.dc.html",
      "Account-lookup-mobile.dc.html",
      "Account-lookup.dc.html",
      "Account-mobile.dc.html",
      "Account-newpassword-mobile.dc.html",
      "Account-order-mobile.dc.html",
      "Account-order.dc.html",
      "Account-orders-empty-mobile.dc.html",
      "Account-orders.dc.html",
      "Account-profile.dc.html",
      "Account-wishlist-empty-mobile.dc.html",
      "Account-wishlist.dc.html",
      "Account.dc.html",
      "CartDrawer-edit-error-mobile.dc.html",
      "CartDrawer-edit-mobile.dc.html",
      "CartDrawer-edit-saving-mobile.dc.html",
      "CartDrawer-edit-unavailable-mobile.dc.html",
      "CartDrawer-empty-mobile.dc.html",
      "CartDrawer-mobile.dc.html",
      "CartDrawer-refused-mobile.dc.html",
      "CartDrawer-refused.dc.html",
      "CartDrawer-updating-mobile.dc.html",
      "CartDrawer.dc.html",
      "CartPage-coupon-mobile.dc.html",
      "CartPage-edit-error.dc.html",
      "CartPage-edit-saving.dc.html",
      "CartPage-edit-unavailable.dc.html",
      "CartPage-edit.dc.html",
      "CartPage-empty-mobile.dc.html",
      "CartPage-empty.dc.html",
      "CartPage-filled.dc.html",
      "CartPage-removed-mobile.dc.html",
      "CartPage-removed.dc.html",
      "CartPage-reorder-mobile.dc.html",
      "CartPage-reorder.dc.html",
      "Category-empty-mobile.dc.html",
      "Category-filters-mobile.dc.html",
      "Category-mobile.dc.html",
      "Category.dc.html",
      "Checkout-delivery-mobile.dc.html",
      "Checkout-delivery.dc.html",
      "Checkout-mobile.dc.html",
      "Checkout-payment-mobile.dc.html",
      "Checkout-payment.dc.html",
      "Checkout-placement-states.dc.html",
      "Checkout.dc.html",
      "CheckoutStates-address.dc.html",
      "CheckoutStates-payment.dc.html",
      "CmsPage-mobile.dc.html",
      "CmsPage.dc.html",
      "Confirmation-mobile.dc.html",
      "Confirmation.dc.html",
      "Contact.dc.html",
      "Email-confirm.dc.html",
      "Email-newsletter.dc.html",
      "Email-order-phone.dc.html",
      "Email-order.dc.html",
      "Email-refund.dc.html",
      "Email-reset-phone.dc.html",
      "Email-shipment.dc.html",
      "Email-welcome.dc.html",
      "ErrorPage.dc.html",
      "Footer.dc.html",
      "Header-drawer-mobile.dc.html",
      "Header-drawer-signedin-mobile.dc.html",
      "Header-mega.dc.html",
      "Header.dc.html",
      "Home-dark.dc.html",
      "Home-mobile-dark.dc.html",
      "Home-mobile.dc.html",
      "Main.dc.html",
      "NotFound-mobile.dc.html",
      "NotFound.dc.html",
      "Product-dark.dc.html",
      "Product-fullscreen.dc.html",
      "Product-mobile-dark.dc.html",
      "Product-mobile.dc.html",
      "Product-wishlist-error-mobile.dc.html",
      "Product.dc.html",
      "ProductType-bundle.dc.html",
      "ProductType-downloadable.dc.html",
      "ProductType-grouped-mobile.dc.html",
      "ProductType-virtual-mobile.dc.html",
      "Register-mobile.dc.html",
      "Register.dc.html",
      "Search-mobile.dc.html",
      "Search-noresults-mobile.dc.html",
      "Search.dc.html",
      "SearchPalette-mobile.dc.html",
      "SearchPalette.dc.html",
      "SignIn-mobile.dc.html",
      "SignIn-submitting-mobile.dc.html",
      "SignIn.dc.html",
      "Toasts-mobile.dc.html",
      "Toasts.dc.html",
      "Unavailable-mobile.dc.html",
    ]);
    // DS-8: a pending Product board names why it waits.
    for (const entry of BOARDS.filter(
      (entry) => entry.page === "product" && entry.status === "pending",
    )) {
      expect(entry.reason, entry.board).toBeTruthy();
    }
    // Every active board that draws the shop's header enforces it (DS-6's done-when).
    for (const entry of active.filter((entry) =>
      entry.regions?.some((r) => r.name === "announcement"),
    )) {
      expect(entry.regions!.find((region) => region.name === "header")?.status).toBe("enforced");
    }
    expect(BOARDS.filter((entry) => entry.status === "template")).toHaveLength(9);
  });

  it("pins the image by digest, and holds the budgets of spec 11 section 5.7", () => {
    expect(DESIGN_IMAGE).toMatch(
      /^mcr\.microsoft\.com\/playwright:v[\d.]+-noble@sha256:[0-9a-f]{64}$/,
    );
    expect(BUDGETS).toEqual({
      lcpMs: 2000,
      tbtMs: 100,
      interactionLongTaskMs: 50,
      interactionMs: 100,
      cls: 0.01,
      jsBytes: 280 * 1024,
      cssBytes: 25 * 1024,
    });
    // DS-7 removed the category page's two expected failures (#249, #267), and #375 the cart's
    // JavaScript (the global error chunk on every page, audit F1): every lab check is enforced.
    expect(
      PERFORMANCE.filter((check) => check.expectedFail !== undefined).map((check) => check.name),
    ).toEqual([]);
    // The account forms with two or more fields may load 290 KB (D-121, D-132), the cart 285 KB
    // (D-202); nothing else may.
    expect(JS_BUDGET_EXCEPTIONS.map((entry) => [entry.routes, entry.jsBytes])).toEqual([
      [["/sign-in", "/register", "/customer/account/createPassword"], 290 * 1024],
      [["/account/profile"], 290 * 1024],
      [["/cart"], 285 * 1024],
      [["/account/addresses"], 290 * 1024],
    ]);
    expect(budgetsFor("/account/addresses/12").jsBytes).toBe(290 * 1024);
    expect(budgetsFor("/account/addresses/new").jsBytes).toBe(290 * 1024);
    // The address list has no form: it keeps 280 KB (the review of #404).
    expect(budgetsFor("/account/addresses").jsBytes).toBe(280 * 1024);
    expect(budgetsFor("/sign-in?next=%2Faccount").jsBytes).toBe(290 * 1024);
    expect(budgetsFor("/account/orders").jsBytes).toBe(280 * 1024);
    expect(budgetsFor("/cart").jsBytes).toBe(285 * 1024);
    expect(budgetsFor("/forgot-password").jsBytes).toBe(280 * 1024);
    expect(budgetsFor("/accounting").jsBytes).toBe(280 * 1024);
  });
});

describe("the export and the summary", () => {
  it("boots a board with its props' defaults replaced", () => {
    const html = `<script data-props='{"theme":{"default":"light"},"notes":{"default":true}}'></script>`;
    expect(withDefaults(html, { notes: false, theme: "dark" })).toBe(
      `<script data-props='{"theme":{"default":"dark"},"notes":{"default":false}}'></script>`,
    );
  });

  it("reads the build's @font-face rules of the two families", () => {
    const css =
      '@font-face{font-family:Archivo;font-style:normal;font-weight:100 900;font-stretch:62% 125%;src:url(../media/a-s.p.woff2)format("woff2");unicode-range:U+0-FF}' +
      "@font-face{font-family:Other;src:url(../media/x.woff2)}";
    expect(readBuildFonts(css)).toEqual([
      {
        family: "Archivo",
        style: "normal",
        weight: "100 900",
        stretch: "62% 125%",
        unicodeRange: "U+0-FF",
        file: "a-s.p.woff2",
        src: "../media/a-s.p.woff2",
      },
    ]);
  });

  it("writes a summary that tells expected failures from real ones", () => {
    const summary = summarise([
      {
        board: "B",
        title: "Board",
        scheme: "light",
        region: "main",
        check: "layout",
        status: "enforced",
        pass: false,
        details: ["main width 1440 → 1280"],
      },
      {
        board: "B",
        title: "Board",
        scheme: "light",
        region: "header",
        check: "visual",
        status: "expected-fail",
        expectedFail: 248,
        pass: false,
        details: [],
      },
    ]);
    expect(summary).toContain("2 checks: 0 pass, 1 fail as expected, 1 fail.");
    expect(summary).toContain("| light | main | layout | **FAIL** |");
    expect(summary).toContain("| light | header | visual | fail (expected, #248) |");
    expect(summary).toContain("  - main width 1440 → 1280");
  });
});

describe("motion", () => {
  it("splits computed lists at top-level commas only", () => {
    expect(splitList("ease, cubic-bezier(0.2, 0, 0, 1), linear")).toEqual([
      "ease",
      "cubic-bezier(0.2, 0, 0, 1)",
      "linear",
    ]);
  });

  it("reads a keyframe animation's easing from animation-timing-function, not the effect's linear", () => {
    expect(
      animationEasing({
        kind: "animation",
        effectEasing: "linear",
        animationName: "enter",
        names: "pulse, enter",
        functions: "linear, cubic-bezier(0.2, 0, 0, 1)",
      }),
    ).toBe("cubic-bezier(0.2,0,0,1)");
    // A shorter function list repeats.
    expect(
      animationEasing({
        kind: "animation",
        effectEasing: "linear",
        animationName: "b",
        names: "a, b",
        functions: "ease",
      }),
    ).toBe("ease");
    expect(
      animationEasing({ kind: "transition", effectEasing: "cubic-bezier(0.4, 0, 0.2, 1)" }),
    ).toBe("cubic-bezier(0.4,0,0.2,1)");
  });

  it("checks duration and easing against the tokens, and reports an endless animation the action started", () => {
    const base = { target: "div", kind: "transition", property: "opacity", endless: false };
    expect(
      motionFailures([{ ...base, duration: 240, easing: "cubic-bezier(0.2,0,0,1)" }], 240),
    ).toEqual([]);
    expect(
      motionFailures([{ ...base, duration: 200, easing: "cubic-bezier(0.4,0,0.2,1)" }], 240),
    ).toEqual([
      "div transition opacity: duration 200 ms → 240 ms",
      "div transition opacity: easing cubic-bezier(0.4,0,0.2,1) → cubic-bezier(0.2,0,0,1)",
    ]);
    expect(
      motionFailures(
        [{ ...base, kind: "animation pulse", endless: true, duration: 2000, easing: "ease" }],
        120,
      ),
    ).toEqual([
      "div animation pulse opacity: an endless animation started by the action (name it in the manifest)",
    ]);
  });
});

describe("design:source --record and design:export's orphans", () => {
  it("requires both artifact versions", () => {
    expect(
      recordVersions(["--record", "--design-system-version", "1-a", "--canvas-version", "2-b"]),
    ).toEqual({
      designSystem: "1-a",
      canvas: "2-b",
    });
    expect(recordVersions(["--record", "--canvas-version", "2-b"]).error).toMatch(
      /--design-system-version/,
    );
    expect(
      recordVersions(["--record", "--design-system-version", "--canvas-version"]).error,
    ).toMatch(/--design-system-version and --canvas-version/);
  });

  it("finds index entries and folders no board in the manifest owns", () => {
    const boards = [{ board: "A.dc.html", page: "home" }];
    expect(
      findOrphans(boards, { "A.dc.html": {}, "Gone.dc.html": {} }, [
        "home/A",
        "home/Gone",
        "search/A",
      ]),
    ).toEqual({ index: ["Gone.dc.html"], folders: ["home/Gone", "search/A"] });
  });

  it("says when a run failed with no failing check recorded", () => {
    const pass = [
      { board: "B", title: "Board", check: "fonts", status: "enforced", pass: true, details: [] },
    ];
    expect(summarise(pass, 1)).toContain(
      "The run failed (exit 1) though no check recorded a failure",
    );
    expect(summarise(pass, 0)).not.toContain("The run failed");
  });
});

describe("touch targets (WCAG 2.5.8)", () => {
  const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

  it("passes 24 px targets, and smaller ones spaced as the boards space their text links", () => {
    // Drawer links: 15 px tall, 30 px apart; footer links: 15 px tall, 28 px apart.
    expect(undersizedTargets([box(0, 0, 36, 36), box(40, 0, 64, 36)])).toEqual([]);
    expect(
      undersizedTargets([box(28, 2, 68, 15), box(28, 32, 54, 15), box(28, 62, 34, 15)]),
    ).toEqual([]);
    expect(undersizedTargets([box(32, 2, 48, 15), box(32, 30, 27, 15)])).toEqual([]);
  });

  it("fails a small target whose 24 px circle meets another target or circle", () => {
    // A link 2 px under a 48 px row (the drawer's first link), and two small links side by side.
    expect(undersizedTargets([box(0, 0, 343, 48), box(28, 50, 68, 15)])).toEqual([1]);
    expect(undersizedTargets([box(0, 0, 16, 16), box(20, 0, 16, 16)])).toEqual([0, 1]);
  });
});

describe("interaction end states and origins (#408, #410)", () => {
  it("names an end state for every interaction the manifest lists", () => {
    const names = new Set(BOARDS.flatMap((entry) => entry.interactions ?? []).map((i) => i.name));
    expect([...names].filter((name) => !(name in END_STATES))).toEqual([]);
  });

  it("gives an expected-fail end state its issue", () => {
    const missing = BOARDS.flatMap((entry) => entry.interactions ?? []).filter(
      (interaction) => interaction.axe === "expected-fail" && !interaction.axeIssue,
    );
    expect(missing).toEqual([]);
  });

  it("refuses the boards a run tests whose origin is magento", () => {
    const boards = [
      { board: "A.dc.html", page: "home", status: "active", origin: "fixtures" },
      { board: "B.dc.html", page: "home", status: "active", origin: "magento" },
      { board: "C.dc.html", page: "cart", status: "active", origin: "magento" },
      { board: "D.dc.html", page: "cart", status: "active" },
      // Not loaded by a run: a pending board, a template.
      { board: "E.dc.html", page: "cart", status: "pending", origin: "magento" },
      { board: "F.dc.html", page: "templates", status: "template", origin: "magento" },
      // A pending board's interactions run.
      {
        board: "G.dc.html",
        page: "cart",
        status: "pending",
        origin: "magento",
        interactions: [{ name: "menu-drawer" }],
      },
    ];
    const names = (list: { board: string }[]) => list.map((entry) => entry.board);
    expect(names(magentoBoards(boards))).toEqual(["B.dc.html", "C.dc.html", "G.dc.html"]);
    expect(names(magentoBoards(boards, { names: ["B@light"] }))).toEqual(["B.dc.html"]);
    expect(names(magentoBoards(boards, { names: ["A.dc.html", "D"] }))).toEqual([]);
    expect(names(magentoBoards(boards, { names: ["A,C@dark"] }))).toEqual(["C.dc.html"]);
    expect(names(magentoBoards(boards, { names: ["E", "F"] }))).toEqual([]);
    expect(names(magentoBoards(boards, { pages: ["cart"] }))).toEqual(["C.dc.html", "G.dc.html"]);
  });
});

describe("the scroll lock's wheel point (#409)", () => {
  const viewport = { width: 390, height: 844 };

  it("wheels over the widest strip of scrim beside the panel", () => {
    // A left sheet 343 px wide: the 47 px strip on its right.
    expect(wheelPoint({ x: 0, y: 0, width: 343, height: 844 }, viewport)).toEqual({
      x: 366.5,
      y: 422,
    });
    // A dialog under the top: the strip below it.
    expect(wheelPoint({ x: 16, y: 80, width: 358, height: 400 }, viewport)).toEqual({
      x: 195,
      y: 662,
    });
  });

  it("wheels over the dialog's centre when it covers the viewport", () => {
    expect(wheelPoint({ x: 0, y: 0, width: 390, height: 844 }, viewport)).toEqual({
      x: 195,
      y: 422,
    });
    expect(wheelPoint(null, viewport)).toEqual({ x: 195, y: 422 });
  });
});

describe("subpixelShift (a region's alignSubpixel, spec 11 §6)", () => {
  it("moves the page region onto the board region's fraction of a pixel", () => {
    // The phone Home boards: the brands start at 3868.875 on the board, 3581 on the page.
    expect(subpixelShift(3868.875, 3581)).toBe(-0.125);
    expect(subpixelShift(2641.88, 2354)).toBe(-0.12);
    expect(subpixelShift(100.25, 50.5)).toBe(-0.25);
    expect(subpixelShift(100.75, 50.5)).toBe(0.25);
  });

  it("never moves by half a pixel or more, and not at all on the same phase", () => {
    expect(subpixelShift(10.9, 20.1)).toBe(-0.2);
    expect(subpixelShift(10.1, 20.9)).toBe(0.2);
    expect(subpixelShift(10.5, 20)).toBe(-0.5);
    expect(subpixelShift(10, 20.5)).toBe(-0.5);
    expect(subpixelShift(42.375, 7.375)).toBe(0);
    expect(subpixelShift(3, 9)).toBe(0);
    for (const [board, page] of [
      [0.999, 0.001],
      [0.001, 0.999],
      [5.4, 2.6],
    ]) {
      const shift = subpixelShift(board, page);
      expect(shift).toBeGreaterThanOrEqual(-0.5);
      expect(shift).toBeLessThan(0.5);
    }
  });

  it("is used only on the phone Home boards' brands and lookbook, and the phone checkout's step 1", () => {
    const aligned = BOARDS.flatMap((board) =>
      (board.regions ?? [])
        .filter((region) => region.alignSubpixel)
        .map((region) => `${board.board} ${region.name}`),
    );
    expect(aligned.toSorted()).toEqual([
      "Checkout-mobile.dc.html address",
      "Home-mobile-dark.dc.html brands",
      "Home-mobile-dark.dc.html lookbook",
      "Home-mobile.dc.html brands",
      "Home-mobile.dc.html lookbook",
    ]);
  });
});
