# A hash-based script policy under Cache Components: the feasibility check

P7-4, part 1 (#78): the check that spec 10 section 4 item 5 left open, before P6-7 puts the payment hosts into the policy. Can `script-src` be hash-based (Next.js's subresource-integrity support, or hashes of the inline scripts) on this app, whose every route has a prerendered shell and no nonce (D-025)?

Read with: D-025 (static shells, no nonce), D-201 (the `script-src` this check chose), spec 10 section 4 item 5, spec 06 section 5.3 (the checkout's hosts), research `17-best-practices-2026.md` (the script policy for `/checkout`, PCI SAQ A).

Nothing in the app changed. No header was sent on any route: the policy was added, as `Content-Security-Policy-Report-Only`, by the test browser to the documents it received. The one file this check adds is its tool, `storefront/scripts/research/csp-probe.mjs`.

## 1. Short answer

**No.** A hash-based `script-src` does not work on this app. The fallback works.

- **Inline scripts carry the page, not just the framework.** Every page has 10 to 37 executing inline scripts, 40 KB to 499 KB of them. They are React's flight data (`self.__next_f.push(…)`): the page's own content, its data from Magento and the build ID. So their hashes change with each URL, each build and each change in the data. SRI does not touch them.
- **On every template with a request-time part, one inline script changes on every request.** That is category, product, search, cart and not-found, the 404 page. The changing script is the resumed part's flight data, which holds an identifier that differs on each request. No header written before the response can list its hash. The browser reported exactly that script, on first load, under the hash policy, on all five templates.
- **The fully static pages (home, CMS, sign-in) are stable per request,** and the hash policy reported nothing on them. Even so, their hashes are per URL (a static header would need every URL's) and per build (between two builds of the same commit, 3 of 23 to 37 differed). The hashed text holds data from Magento, so their hashes also change when that data changes.
- **Next.js's SRI (`experimental.sri`) only covers external files, and only some of them.** It put an `integrity` attribute on 7 or 8 of the 17 to 24 external scripts. It changed nothing about the inline scripts, and the hash policy failed on the same templates with it.
- **In-app navigation adds no inline script.** No template reported a script violation after a client navigation, under either policy.
- **The fallback (`script-src 'self' 'unsafe-inline'`) reported no script violation** on any template, on first load or after navigation, in either run.
- **Found on the way, for P7-4's next part:**
  - `style-src 'self'` without `'unsafe-inline'` is refused on every template, through `style` attributes (`style-src-attr`, 5 to 273 per page).
  - `img-src` must list every host that serves images, as section 4 says.

**Recommendation (D-201):** `script-src 'self' 'unsafe-inline'`, with no hash and no `'strict-dynamic'`, plus the payment hosts on `/checkout` (spec 06 section 5.3). Every other directive stays a strict allow-list, as spec 10 section 4 item 5 has it. D-025 stands: no nonce.

## 2. What was run

All of it ran in a claude.ai/code cloud container on 2026-12-17, on `main` at `93d32a99`. The browser was Chromium (Playwright 1.65.1's API with `/opt/pw-browsers/chromium`). There was no Magento: every build and server read the fixture origin (`tests/fixtures/server.mjs --port 4010`, the committed recordings), as CI's `browser` job does (D-057).

| Run | What |
|---|---|
| Build A | `next build` with `NEXT_DIST_DIR=.next-csp-a`, `MAGENTO_GRAPHQL_URL` at the fixture origin and `HTML_IMAGE_SIZES_OFF=1`; the app's config unchanged. `next start --port 3200`. |
| Build A2 | The same commit and config, built again (`.next-csp-a2`, port 3201): the comparison between builds. |
| Build B | Build A's config plus `experimental.sri: { algorithm: "sha256" }`, the docs' SRI setting (`.next-csp-b`, port 3202; the setting was in `next.config.ts` for the build and for `next start`, then reverted). |
| Inline A | `node scripts/research/csp-probe.mjs inline --base http://localhost:3200 --repeat 3`: each template fetched three times with no cookie, every `<script>` listed, each inline one hashed (sha256, as a CSP source). |
| Inline A2, Inline B | The same against builds A2 (two requests) and B (three requests). |
| Browse A, run 1 | `csp-probe.mjs browse` against build A with two policies (below), each template in a new browser context: load until the network is idle, collect every `securitypolicyviolation` event, click one link (an in-app navigation), collect again. |
| Browse A, run 2 | The same, with `'report-sample'` in `script-src` (the first 40 characters of each refused script) and the image host of the recordings added to `img-src`. |
| Browse B, run 2 | Run 2's hash policy against build B: its hash list was Inline B's. |

The templates, and the link each one's navigation clicked:

| Template | URL | Navigation |
|---|---|---|
| home | `/` | → `/women` |
| category | `/women` | → `/` |
| product | `/e2e-simple` | → `/` |
| search | `/search?q=downloadable` | → `/` |
| cart | `/cart` (no cart cookie: the empty cart) | → `/` |
| CMS | `/e2e-cms` | → `/` |
| account sign-in | `/sign-in` | → `/register` |
| not-found | `/no-such-page-csp` (404) | → `/` |

The two policies, both Report-Only:

- **Hash:** `script-src 'self' '<sha256 of every executing inline script of the first request of each template>'`: 93 hashes for build A, 103 for build B. This is the best case for a static header: the hashes were taken minutes before, from the same server. Then the strict rest:
  - `default-src 'self'`, `style-src 'self'`, `font-src 'self'` and `connect-src 'self'`;
  - `img-src 'self' data: blob: <image host>`;
  - `frame-src 'none'` and `object-src 'none'`;
  - `base-uri 'self'`, `form-action 'self'` and `frame-ancestors 'none'`.
- **Fallback:** `script-src 'self' 'unsafe-inline'`, with the same strict rest.

## 3. Measurements

### 3.1 Inline scripts, per template

"Inline" counts the scripts that execute: no `src` attribute, and no `type`, or a JavaScript `type`. The JSON-LD blocks (`application/ld+json`: 2 on home, 2 on product) are data, which CSP does not govern.

| Template | Status | Inline scripts, 3 requests (A) | Their size | Same hash in all 3 requests | Also in build A2 | External scripts / with `integrity` (B) |
|---|---|---|---|---|---|---|
| home | 200 | 37/37/37 | 75 KB | 37 | 34 of 37 | 20 / 7 |
| category | 200 | 11/11/11 | 499 KB | 10 | 9 of 11 | 22 / 8 |
| product | 200 | 11/11/11 | 131 KB | 10 | 9 of 12 | 24 / 8 |
| search | 200 | 13/13/13 | 278 KB | 12 | 9 of 14 | 23 / 8 |
| cart | 200 | 11/11/11 | 115 KB | 10 | 9 of 19 | 23 / 8 |
| CMS | 200 | 24/24/24 | 42 KB | 24 | 21 of 24 | 20 / 7 |
| sign-in | 200 | 23/23/23 | 40 KB | 23 | 20 of 23 | 22 / 7 |
| not-found | 404 | 10/10/10 | 78 KB | 9 | 8 of 10 | 17 / 8 |

- **Between requests (Inline A):** on the five templates with a request-time part, one inline script had a new hash on each of the three requests. On product, a diff of two responses put the first difference 6,054 characters into a 66 KB `self.__next_f.push(…)` script. There, in the head part of the resumed payload, two React keys were built from an identifier that differed between the requests (`Ze0B3GhCeJHpu-gl_crln…` in one, `CVpIBkln1kQE8mN9wLkiw…` in the other). Home, CMS and sign-in had no request-time script that changed.
- **The number of scripts depends on timing:**
  - Build A2's first request to `/cart` (a cold server) had 19 inline scripts; its second had 11.
  - The eight extra were React's reveal function (`$RS=function…`), its calls (`$RS("S:6","P:6")` …) and the flight data split into more pieces. React writes these when a Suspense boundary resolves after the shell has been sent.
  - Build B's first requests to product, search and cart showed the same: 12, 14 and 19 scripts, then 11, 13 and 11.
  - So even the list of scripts a page has is not fixed.
- **Between builds (Inline A2):** 2 to 5 inline scripts per template had a hash build A never produced (10 of 19 on cart, whose first response the timing split), and the external chunk names differed too. Build A's ID (`Lp6NCDn4cZ_LMr6oRLAQv`) is in one of home's inline scripts, and build A2's ID differed. That is one reason, not necessarily the only one.
- **Between URLs:** 13 URLs were each fetched once from build A: three products, two categories, home, the CMS page, sign-in, register, cart, two searches and contact. They had 123 distinct inline hashes. 3 were common to all 13, and 29 were shared by two or more. Each URL had 2 to 30 hashes of its own. The product page's flight scripts hold the product's name: 2 of them contain "E2E Simple", its `<h1>`. So a static header would need a hash for every catalogue URL, and new hashes after every data change.
- **SRI (Inline B):**
  - With `experimental.sri`, 7 or 8 external scripts per page had an `integrity` attribute: the framework's and the root layout's chunks, and `turbopack-…js`.
  - The route chunks (9 to 16 per page) had none.
  - The inline scripts were the same in number and behaved the same as build A's.

### 3.2 Violations reported by the browser

Script violations (`script-src-elem`) per template, on first load / after the in-app navigation:

| Template | Hash, A, run 1 | Hash, A, run 2 | Hash, B (SRI), run 2 | Fallback, A, run 1 | Fallback, A, run 2 |
|---|---|---|---|---|---|
| home | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| category | 1 / 0 | 1 / 0 | 1 / 0 | 0 / 0 | 0 / 0 |
| product | 3 / 0 | 1 / 0 | 1 / 0 | 0 / 0 | 0 / 0 |
| search | 1 / 0 | 1 / 0 | 2 / 0 | 0 / 0 | 0 / 0 |
| cart | 1 / 0 | 1 / 0 | 2 / 0 | 0 / 0 | 0 / 0 |
| CMS | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| sign-in | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| not-found | 1 / 0 | 1 / 0 | 1 / 0 | 0 / 0 | 0 / 0 |

- **What was refused:** in run 2, every refused script was a `self.__next_f.push([1,"<id>:o1,#<id>:o…` chunk. That is the resumed part's flight data:
  - `40:o1,#40:o1cc` on category;
  - `21:o1,#21:ode4` on product;
  - `4f:o1,~4f:o1000` on search;
  - `20:o1,#20:ob24` on cart;
  - `22:o1,#22:o5e2` on not-found.

  On build B, search and cart also refused a `self.__next_f.push([1,"1:\"$Sreact.fragment…` chunk. That one only exists when a first request splits the stream (the timing above).
- **After navigation:** no script violation on any template, under either policy. A client navigation fetches RSC payloads (`connect-src 'self'` allowed them) and runs no inline script.
- **The other directives, identical under both policies:**
  - `style-src-attr` refused inline `style` attributes on every template, on first load: 27 on home, 273 on category, 12 on product, 181 on search, 37 on cart and 5 each on CMS, sign-in and not-found. So `style-src` needs `'unsafe-inline'`, or at least `style-src-attr 'unsafe-inline'`. That is for P7-4's next part.
  - `img-src` violations named the image hosts of this set-up and nothing else. The recordings' image URLs are on local Magento's host (`http://api.shop.test:8180`), and the fixture origin serves the rest (`MAGENTO_MEDIA_ORIGIN`). Run 1 listed only the second, and run 2 only the first. Neither host serves images in a cloud session, so the console errors were failed image loads, never CSP. This is about the set-up; the real policy lists the shop's image hosts.
  - No violation of `connect-src`, `font-src`, `frame-src`, `object-src`, `base-uri` or `form-action` was reported. Only sign-in → register submitted nothing, so `form-action` was not exercised (see section 5).

## 4. Why a hash-based policy cannot work here, and what was considered

- **Hashes of the inline scripts in a static header:** refused on all five templates that have a request-time part (section 3.2). The request-time part's flight data changes on every request, and React adds or splits scripts by timing. On the static pages, the hashes change with the URL, the build and Magento's data, and a static header is written once per build.
- **Next.js's SRI (`experimental.sri`):** it adds `integrity` to some external scripts, which `'self'` already allows. It does nothing for inline scripts (section 3.1), so it cannot make a hash policy work. The docs call it experimental and say it "cannot handle dynamically generated scripts" (`node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`, "Limitations of SRI").
- **`'strict-dynamic'` with hashes:** it needs every inline bootstrap script to match a hash or a nonce, the same problem as above. And under `'strict-dynamic'` the browser ignores `'self'`.
- **A header computed per response from the body:** the header goes out before the streamed body exists. Hashing the body would mean buffering the whole response, which gives up the shell's early bytes and PPR's streaming. Rejected.
- **Nonces:** Next.js's docs say nonces need dynamic rendering and are incompatible with Partial Prerendering. D-025 already rejected them for this app.

**What the fallback still gives:**
- With `script-src 'self' 'unsafe-inline'` and no other host, no script can be loaded from any other origin.
- `object-src 'none'` and `base-uri 'self'` close two classic bypasses.
- `connect-src` and `form-action` limit where injected code could send data.
- The card fields live in the payment provider's own frame (D-025, spec 06).

What it gives up: an injected inline script on the shop's own origin would run. Defending against that rests on the other layers: Magento's HTML through the sanitiser (D-055), `dangerouslySetInnerHTML` only in two files (spec 00 rule 9), and no third-party script outside `/checkout`, where only the payment adapters' declared hosts are allowed (spec 06 section 5.3). On `/checkout` an injected inline script would cost the most, which is why the card fields stay in the provider's frame.

## 5. What was not verified

- **Staging and Vercel.** A cloud session cannot run against a Vercel deployment, so nothing here ran on Vercel. Vercel streams through its own edge, so the stream may be split differently, but that changes the number of inline scripts, not the policy that allows them. The staging check of P7-4's next part, with the policy as Report-Only first, must look at:
  - every template of the brief, on first load and after a client navigation, in a fresh browser, and again with a signed-in customer and a cart;
  - the BotID script (D-111) at the coupon field, which loads only on Vercel: its script and requests go through the shop's own origin, so they need `script-src 'self'` and `connect-src 'self'`. Check that it uses no `eval`, `wasm-unsafe-eval` or worker that a strict policy refuses;
  - anything Vercel injects on the deployment: the toolbar and comments on preview and branch deployments (`vercel.live`), and Web Analytics or Speed Insights if they are ever turned on (`/_vercel/…`, same origin). Record which ones appear on the staging branch;
  - the image hosts actually used (the resizer on the Magento host, D-056), so that `img-src` is complete;
  - `form-action`, with real form posts: sign-in, register, the contact form and the coupon. Server Actions post to the page's own URL;
  - `/checkout` with the payment hosts (P6-7), which does not exist yet.
- **Other browsers.** Only Chromium ran. Firefox and Safari report CSP the same way, but that was not checked.
- **Signed-in pages and a cart with lines.** Only pages with no cookie ran. The account pages and a full cart have the same structure (a static shell and request-time holes), so the same per-request flight script is expected, but that was not measured.
- **The editor (`/editor/…`)** was not loaded. Puck's interface may need more than `'self'` for styles.
- **Data changes.** That a revalidated shell gets new hashes is inferred from the hashed text holding Magento's data (section 3.1), not measured by a revalidation.
- **`next dev`** needs `'unsafe-eval'` (Next.js docs). Only production builds were checked.

## 6. How to run it again

From `storefront/`, with the fixture origin on port 4010. `next start` needs the runtime variables CI gives it (`SESSION_SEAL_SECRET`, `REDIS_URL`, `EDITOR_HMAC_SECRET`, `REVALIDATE_HMAC_SECRET`, `MAGENTO_ORIGIN` and `FIXTURES_ORIGIN` at the fixture origin):

```sh
node tests/fixtures/server.mjs --port 4010 &
NEXT_DIST_DIR=.next-e2e-reuse/csp-a MAGENTO_GRAPHQL_URL=http://127.0.0.1:4010/graphql HTML_IMAGE_SIZES_OFF=1 node_modules/.bin/next build
git checkout tsconfig.json   # next build rewrites it
NEXT_DIST_DIR=.next-e2e-reuse/csp-a node_modules/.bin/next start --port 3200 &   # with the runtime variables above
node scripts/research/csp-probe.mjs inline --base http://localhost:3200 --out inline.json --repeat 3
# policy.json: {"hash": "script-src 'self' 'sha256-…' …; …", "fallback": "script-src 'self' 'unsafe-inline'; …"}
CSP_PROBE_CHROMIUM=/opt/pw-browsers/chromium \
  node scripts/research/csp-probe.mjs browse --base http://localhost:3200 --policy policy.json --out browse.json
```

The runs above built into `.next-csp-a`, `.next-csp-a2` and `.next-csp-b`, and deleted them afterwards. A re-run builds under `.next-e2e-reuse/`, which git, oxlint and oxfmt already ignore; a build folder outside the ignore lists would be scanned by `lint`, `format:check` and `check:secrets`. Afterwards, stop both servers and `rm -rf .next-e2e-reuse/csp-*`.

The raw results (`inline-*.json`, `browse-*.json`) stayed in the session's scratch folder and are not committed. The tables above are taken from them.

One change since the runs: the tool also tagged each inline script with its position against the first resumed Suspense boundary. That tag put every script after the boundary, on every page, so it measured nothing, and it was removed before the commit. No number above uses it.
