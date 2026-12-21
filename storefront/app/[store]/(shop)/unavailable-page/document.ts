import type { Translate } from "@/lib/i18n/messages";

// The body of the 503 page (spec 02, section 8; canvas "Shop unavailable · mobile"): a document of
// its own, because a route handler renders no React and has no way to name the build's stylesheet.
// So it repeats, and tests/unit/unavailable-page.test.ts checks against their sources:
// - the colour tokens it uses and the heading's width and weight (app/styles/tokens.css);
// - next/font's files for these faces (design/fonts/fonts.json, which `pnpm test:design` compares
//   with its build). They are named by their content; a name the build lacks leaves the system font.

const FACES = [
  {
    family: "Archivo",
    weight: "100 900",
    stretch: "font-stretch:62% 125%;",
    file: "db545dba463279ae-s.p.1cp9-4nby68jc.woff2",
    range:
      "U+??,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  },
  {
    family: "Archivo",
    weight: "100 900",
    stretch: "font-stretch:62% 125%;",
    file: "068feab4deafcd0f-s.p.0_kz_z3o_slvt.woff2",
    range:
      "U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF",
  },
  {
    family: "JetBrains Mono",
    weight: "100 800",
    stretch: "",
    file: "53897e768d329f66-s.p.3t6q91iet4nsy.woff2",
    range:
      "U+??,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  },
] as const;

const FONTS = FACES.map(
  ({ family, weight, stretch, file, range }) =>
    `@font-face{font-family:"${family}";font-weight:${weight};${stretch}font-display:swap;src:url(/_next/static/media/${file}) format("woff2");unicode-range:${range}}`,
).join("");

const STYLE = `${FONTS}
:root{color-scheme:light dark;
--background: light-dark(oklch(0.985 0.002 255), oklch(0.165 0.008 255));
--foreground: light-dark(oklch(0.2 0.012 255), oklch(0.955 0.004 255));
--muted-foreground: light-dark(oklch(0.47 0.014 255), oklch(0.74 0.012 255));
--border: light-dark(oklch(0.9 0.005 255), oklch(0.29 0.01 255));
--heading-stretch: 82%;
--heading-weight: 700;}
*{box-sizing:border-box;margin:0}
body{background:var(--background);color:var(--foreground);font:14px/20px Archivo,ui-sans-serif,system-ui,sans-serif;overflow-wrap:break-word;-webkit-font-smoothing:antialiased}
header{border-bottom:1px solid var(--border)}
header div,main{width:100%;max-width:1440px;margin-inline:auto;padding-inline:16px}
header div{display:flex;align-items:center;min-height:60px}
.name,h1{font-stretch:var(--heading-stretch);font-weight:var(--heading-weight)}
.name{min-width:0;font-size:20px;line-height:24px;letter-spacing:-0.01em}
main{display:flex;flex-direction:column;gap:32px;padding-block:64px}
section{display:flex;flex-direction:column;align-items:flex-start;gap:16px;max-width:640px}
.status{color:var(--muted-foreground);font-family:"JetBrains Mono",ui-monospace,monospace;font-variant-numeric:tabular-nums}
h1{font-size:32px;line-height:38px;text-wrap:balance}
.body{font-size:16px;line-height:24px}
@media (min-width:48rem){header div,main{padding-inline:32px}h1{font-size:44px;line-height:48px}}`;

const escapeHtml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** The page: the shop's name when it is known, no menu and no footer, which need Magento. */
export function unavailableDocument(shop: {
  readonly locale: string;
  readonly name: string | null;
  readonly t: Translate;
}): string {
  const { locale, name, t } = shop;
  const title = escapeHtml(t("unavailable.title"));
  const header = name
    ? `<header><div><span class="name">${escapeHtml(name)}</span></div></header>`
    : "";
  return `<!DOCTYPE html><html lang="${escapeHtml(locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><style>${STYLE}</style></head><body>${header}<main data-template="unavailable"><section><p class="status">${escapeHtml(t("unavailable.status"))}</p><h1>${title}</h1><p class="body">${escapeHtml(t("unavailable.body"))}</p></section></main></body></html>`;
}
