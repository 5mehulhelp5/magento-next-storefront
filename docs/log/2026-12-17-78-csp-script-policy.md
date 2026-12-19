### 2026-12-17 — #78 P7-4, part 1: the feasibility check for a hash-based script policy

**Done:**
- Built the storefront three times against the fixture origin, in a cloud session: build A, build A2 (the same commit again) and build B (with `experimental.sri`). The Next.js docs on CSP and SRI were read first.
- Measured, with a new research tool `storefront/scripts/research/csp-probe.mjs`, each template's inline scripts and their hashes across three requests and across builds: home, category, product, search, cart, CMS, sign-in and not-found.
- Loaded each template in Chromium with a Report-Only hash policy and with the fallback, the policy added by the test browser to the documents, and recorded the violations on first load and after an in-app navigation.
- Wrote the results in `docs/research/21-csp-script-policy.md`, updated spec 10 section 4 item 5 and added D-201: `script-src 'self' 'unsafe-inline'`.
- No header on any real route; nothing a shopper sees changed; no Magento change.

**Result:**
- A hash-based script policy does not work.
  - On the five templates with a request-time part, one inline flight-data script changes on every request, and the hash policy refused it on first load.
  - On the static ones, the hashes differ per URL and per build.
  - SRI covers only 7 or 8 external chunks per page.
- The fallback reported no script violation on any template, on first load or after navigation.
- Found on the way: inline `style` attributes on every template, so `style-src` needs `'unsafe-inline'`.

**Verified:**
- On fixture-origin builds with `next start` in this container, in Chromium (two browse runs on build A, one on build B), as section 2 of the research names them.
- Not verified: staging and Vercel, other browsers, signed-in pages, the editor. The research's section 5 lists what the staging check must look at.

**Later** (P7-4's next part, no new issue):
- the enforced policy with `style-src 'unsafe-inline'`;
- the staging Report-Only check of section 5.
