#!/usr/bin/env node
// node scripts/research/csp-probe.mjs <inline|browse> --base <url> --out <file> [options]
//
// The feasibility check of a hash-based script policy (P7-4, #78; docs/research/21-csp-script-policy.md).
// A research tool, run by hand against a `next start` of a fixture-origin build; nothing runs it in CI
// and nothing in the app imports it. It sends no header itself on any route: in `browse` the browser
// adds the policy, as Content-Security-Policy-Report-Only, to the document responses it receives.
//
// inline: fetches each template --repeat times (default 2) with no cookie and lists its <script>
//   elements: for each inline one the sha256 of its text (the CSP hash source), its size, its type
//   and its first characters; for each external one its src and integrity attribute. Writes JSON.
// browse: loads each template in Chromium with --policy (a JSON file {name: policy}, one run per
//   policy), collects every securitypolicyviolation event and console error, then does one in-app
//   navigation (a click on the template's link) and collects again. Writes JSON.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

import { chromium } from "@playwright/test";

// The templates of the brief, with the fixture recordings' URLs, and the link each one's in-app
// navigation clicks (a href the page has in its header, its listing or its body).
const TEMPLATES = [
  { name: "home", path: "/", next: "/women" },
  { name: "category", path: "/women", next: "/" },
  { name: "product", path: "/e2e-simple", next: "/" },
  { name: "search", path: "/search?q=downloadable", next: "/" },
  { name: "cart", path: "/cart", next: "/" },
  { name: "cms", path: "/e2e-cms", next: "/" },
  { name: "sign-in", path: "/sign-in", next: "/register" },
  { name: "not-found", path: "/no-such-page-csp", next: "/" },
];

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 ? process.argv[index + 1] : fallback;
}

const sha256 = (text) => `sha256-${createHash("sha256").update(text, "utf8").digest("base64")}`;

// The types a browser runs as script (HTML's JavaScript MIME types, matched without regard to case).
const SCRIPT_TYPES = new Set([
  "application/ecmascript",
  "application/javascript",
  "application/x-ecmascript",
  "application/x-javascript",
  "text/ecmascript",
  "text/javascript",
  "text/javascript1.0",
  "text/javascript1.1",
  "text/javascript1.2",
  "text/javascript1.3",
  "text/javascript1.4",
  "text/javascript1.5",
  "text/jscript",
  "text/livescript",
  "text/x-ecmascript",
  "text/x-javascript",
  "module",
]);

/** Every <script> of an HTML document, in order. */
function scriptsOf(html) {
  const out = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const attrs = match[1];
    const src = /\ssrc="([^"]*)"/.exec(attrs)?.[1];
    const type = /\stype="([^"]*)"/.exec(attrs)?.[1] ?? null;
    if (src) {
      out.push({
        kind: "external",
        src,
        integrity: /\sintegrity="([^"]*)"/.exec(attrs)?.[1] ?? null,
      });
    } else {
      const text = match[2];
      out.push({
        kind: "inline",
        type,
        executes: type === null || type === "" || SCRIPT_TYPES.has(type.trim().toLowerCase()),
        hash: sha256(text),
        bytes: Buffer.byteLength(text),
        start: text.slice(0, 48),
      });
    }
  }
  return out;
}

async function inline(base, repeat) {
  const result = {};
  for (const template of TEMPLATES) {
    const runs = [];
    for (let i = 0; i < repeat; i++) {
      const response = await fetch(new URL(template.path, base), { redirect: "manual" });
      const html = await response.text();
      runs.push({ status: response.status, scripts: scriptsOf(html) });
    }
    result[template.name] = { path: template.path, runs };
  }
  return result;
}

async function browse(base, policies) {
  const browser = await chromium.launch({ executablePath: process.env.CSP_PROBE_CHROMIUM });
  const result = {};
  try {
    for (const [policyName, policy] of Object.entries(policies)) {
      result[policyName] = {};
      for (const template of TEMPLATES) {
        const context = await browser.newContext();
        try {
          const page = await context.newPage();
          await page.addInitScript(() => {
            window.__cspViolations = [];
            document.addEventListener("securitypolicyviolation", (event) => {
              window.__cspViolations.push({
                directive: event.effectiveDirective,
                blocked: event.blockedURI,
                sample: event.sample,
                source: event.sourceFile ? `${event.sourceFile}:${event.lineNumber}` : null,
              });
            });
          });
          const consoleErrors = [];
          page.on("console", (message) => {
            if (message.type() === "error") consoleErrors.push(message.text().slice(0, 300));
          });
          await page.route("**/*", async (route) => {
            if (route.request().resourceType() !== "document") return route.continue();
            const response = await route.fetch();
            const headers = {
              ...response.headers(),
              "content-security-policy-report-only": policy,
            };
            return route.fulfill({ response, headers });
          });
          await page.goto(new URL(template.path, base).href, { waitUntil: "networkidle" });
          const onLoad = await page.evaluate(() => window.__cspViolations.splice(0));
          const loadErrors = consoleErrors.splice(0);
          const navigation = { clicked: template.next, reached: null };
          const link = page.locator(`a[href="${template.next}"]`).filter({ visible: true }).first();
          try {
            if ((await link.count()) > 0) {
              await link.click({ timeout: 15_000 });
              await page.waitForURL((url) => url.pathname === template.next, { timeout: 15_000 });
              await page.waitForLoadState("networkidle");
              navigation.reached = new URL(page.url()).pathname;
            } else {
              navigation.reached = "no visible link";
            }
          } catch (error) {
            navigation.reached = `failed: ${String(error).slice(0, 200)}`;
          }
          const afterNavigation = await page.evaluate(() => window.__cspViolations.splice(0));
          result[policyName][template.name] = {
            path: template.path,
            onLoad,
            loadErrors,
            navigation,
            afterNavigation,
            navigationErrors: consoleErrors.splice(0),
          };
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  return result;
}

const mode = process.argv[2];
const base = arg("base");
const out = arg("out");
const repeat = Number(arg("repeat", "2"));
const policyFile = arg("policy");
if (
  !["inline", "browse"].includes(mode) ||
  !base ||
  !out ||
  (mode === "inline" && !(Number.isInteger(repeat) && repeat > 0)) ||
  (mode === "browse" && !policyFile)
) {
  console.error(
    "usage: csp-probe.mjs inline --base <url> --out <file> [--repeat <n ≥ 1>]\n" +
      "       csp-probe.mjs browse --base <url> --out <file> --policy <file>",
  );
  process.exit(2);
}
const data =
  mode === "inline"
    ? await inline(base, repeat)
    : await browse(base, JSON.parse(readFileSync(policyFile, "utf8")));
writeFileSync(out, `${JSON.stringify(data, null, 2)}\n`);
console.log(`csp-probe: wrote ${out}`);
