import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import type { BrowserContext } from "@playwright/test";

// The e-mail boards (P6-16, spec 11 section 5): an e-mail is no page of the app, so a board whose
// manifest entry has `email` is compared with the HTML Magento sent, as Mailpit held it: the copy in
// tests/fixtures/emails/, which tests/e2e/magento/emails.spec.ts compares with a fresh one. The
// boards write a shop's own data as placeholders ("[Shop address]"); the copy's data is replaced by
// them here, each replacement having to match. The template's own words are never replaced.
// Archivo and JetBrains Mono are served as the boards get them (design/fonts/); a mail client uses
// the reader's own.

const APP = process.cwd();
export const EMAILS = "/e2e-email/";
const FONTS = path.join(APP, "design/fonts");

type Replacement = [from: string | RegExp, to: string];

const link = (text: string): Replacement => [
  /(Copy this link:\s*<span[^>]*>)[^<]*/,
  `$1${text.replaceAll("&", "&amp;")}`,
];
const FOOTER: Replacement = [
  "North Loom · 1 Loom Street, 97204 Portland · support@example.com",
  "North Loom · [Shop address] · [Shop email]",
];
const ORDER: Replacement[] = [
  [">000000042<", ">[000000042]<"],
  [">Nov 22, 2026<", ">[22 Nov 2026]<"],
];

/** Per e-mail: the shop's, the shopper's and the order's data, as the boards write it. */
export const BOARD_DATA: Record<string, Replacement[]> = {
  order: [
    FOOTER,
    ...ORDER,
    link("https://[shop]/sales/guest/view?…"),
    [
      /Account holder: North Loom, [^<]*/,
      "[Bank transfer instructions from Magento's payment settings: account holder, IBAN, reference = the order number]",
    ],
    ["Qty 2<", "One size · Qty 2<"],
    [/Portland,\s+Oregon, 97204/, "Portland, OR 97204"],
    [/United States<br \/>\s*T: <a[^>]*>[^<]*<\/a>/, "United States"],
    ["Free shipping - Orders over $100", "Free shipping"],
    ["-$24.40", "−$24.40"],
    ["support@example.com", "[shop email]"],
  ],
  shipment: [
    FOOTER,
    ...ORDER,
    ["E2E Carrier", "[Carrier title]"],
    ["1Z999AA10123456784", "[1Z 999 AA1 01 2345 6784]"],
  ],
  refund: [
    FOOTER,
    ...ORDER,
    link("https://[shop]/account/orders/…"),
    ["3–5 working days", "[3–5 working days]"],
    [/\$109\.00/g, "[$$89.00]"],
    ["$0.00", "[$$0.00]"],
  ],
  welcome: [FOOTER, link("https://[shop]/sign-in"), ["support@example.com", "[shop email]"]],
  confirm: [FOOTER, link("https://[shop]/customer/account/confirm?…")],
  reset: [FOOTER, link("https://[shop]/customer/account/createPassword?…")],
  newsletter: [FOOTER, link("https://[shop]/newsletter/subscriber/confirm?…")],
};

/** The e-mail's copy with the boards' placeholders in place of its data. */
export function boardEmail(name: string): string {
  const replacements = BOARD_DATA[name];
  if (!replacements) throw new Error(`no e-mail named ${name}`);
  let html = readFileSync(path.join(APP, "tests/fixtures/emails", `${name}.html`), "utf8");
  for (const [from, to] of replacements) {
    const next = html.replace(from, to);
    if (next === html) throw new Error(`${name}: nothing to replace with "${to}"`);
    html = next;
  }
  return html;
}

type Face = {
  family: string;
  style: string;
  weight: string;
  stretch: string | null;
  unicodeRange: string | null;
  file: string;
};

function fontCss(): string {
  return (JSON.parse(readFileSync(path.join(FONTS, "fonts.json"), "utf8")) as Face[])
    .map(
      (face) =>
        `@font-face { font-family: "${face.family}"; font-style: ${face.style}; font-weight: ${face.weight};` +
        `${face.stretch ? ` font-stretch: ${face.stretch};` : ""} font-display: block;` +
        ` src: url("${EMAILS}fonts/${face.file}") format("woff2");` +
        `${face.unicodeRange ? ` unicode-range: ${face.unicodeRange};` : ""} }`,
    )
    .join("\n");
}

/** A 1 × 1 picture for the lines' product pictures, which the comparison masks. */
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

/** Serves the e-mail named by the manifest, its fonts and its pictures to a board's page. */
export async function serveEmail(context: BrowserContext, name: string): Promise<void> {
  // The focus check reads the ring's colour from the app's token, which an e-mail does not have.
  const html = boardEmail(name).replace(
    "</head>",
    `<style>${fontCss()}\n:root { --ring: #12161b; }</style></head>`,
  );
  await context.route("**/e2e-picture.jpg", (route) =>
    route.fulfill({ contentType: "image/gif", body: PIXEL }),
  );
  await context.route(`**${EMAILS}**`, (route) => {
    const file = path.basename(new URL(route.request().url()).pathname);
    if (file === name)
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    const font = path.join(FONTS, file);
    if (!file.endsWith(".woff2") || !existsSync(font)) return route.fulfill({ status: 404 });
    return route.fulfill({ contentType: "font/woff2", body: readFileSync(font) });
  });
}
