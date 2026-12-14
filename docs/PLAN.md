# Plan — Next.js storefront on headless Magento 2

Last revised 2026-11-27. This document describes the system; the specs hold the detail; the roadmap holds the order of work; `STATUS.md` says what is built (Phases 0 to 4, and Phase 5 under way).

## 1. How the documents fit together

| Document | Answers | Changes when |
|---|---|---|
| [PLAN.md](PLAN.md) (this file) | What are we building and why does it look like this? | The architecture changes |
| [ROADMAP.md](ROADMAP.md) | What do we build, in what order, and how do we know a task is done? | A task is finished, added or re-ordered |
| [STATUS.md](STATUS.md) | Where are we right now, and what is next? | The plan changes: what is next, the order, or what waits on the owner (D-124) |
| [log/](log/) | What did each session do, and how was it verified? (the session log, one file per entry; [STATUS-LOG.md](STATUS-LOG.md) holds the entries up to 2026-11-27) | Every session adds one file (D-124) |
| [DECISIONS.md](DECISIONS.md) | What was decided, by whom, and why? | A decision is made or superseded |
| [specs/](specs/) | How exactly is each area built? | The design of that area changes |
| [research/](research/) | What evidence is the design based on? | Never edited; new research is added as new files |

Where a research report disagrees with a spec, the spec wins: the research files were not rewritten as the design evolved.

## 2. What we are building

A market-neutral ecommerce storefront that can be sold to shops anywhere (D-036): one storefront deployment and one Magento per shop, configured only through environment variables and Magento, with nothing that blocks a multi-tenant model later. It has:

- **Next.js 16.4** (App Router, Cache Components) as the storefront, hosted on **Vercel** (the demo on a personal Hobby account; a paying shop on Pro, a unscheduled pack: D-042);
- a new **Magento Open Source 2.4.9** install as the backend, reached only through its GraphQL API;
- **Magento as the CMS**, with content edited visually on the real storefront;
- a checkout on Magento's built-in payment and shipping methods behind payment and shipping **adapter interfaces**, with one global payment provider as a core adapter (country-specific integrations, such as the backlog Georgia pack with Flitt and Quickshipper, are further adapters);
- English first; more languages and currencies through Magento store views;
- a distinctive "technical catalogue" design that stays fast and accessible.

The owner's goals, in their words: use Next.js to its full potential (server rendering, partial prerendering), integrate seamlessly and without bugs with Magento's many parts, solve the CMS properly, and have a modern, different design with a good customer experience.

Out of scope for the first version: features that exist only in Adobe Commerce (gift cards, store credit, rewards, B2B, staging, Live Search), returns, a blog, scheduled publishing, social login and passkeys, a second language, a dedicated search engine, multi-tenant hosting, and country-specific integrations (the Georgia pack is backlog). Each can be added later without changing the architecture.

## 3. Architecture

```
Visitor
  │
  ▼
Vercel firewall ── rate limits, bot rules; bypass for the callback prefixes the adapters declare
  │
  ▼
proxy.ts (runs in the Vercel region nearest the visitor)
  │   normalises the URL, resolves it through Magento (cached), answers real 301 / 302 / 404,
  │   rewrites to a typed internal route
  ▼
Next.js on Vercel (functions in the deployment's region; fra1 by default)
  ├─ static shells ......... prerendered, served from Vercel's edge
  ├─ cached reads .......... 'use cache: remote' → Vercel Runtime Cache, tagged with Magento's own tags
  ├─ Suspense holes ........ cart and account: fetched per request, never cached; stock: cached for a minute
  ├─ Server Actions ........ cart, sign-in, checkout — the only way the browser changes anything
  ├─ /api/revalidate ....... signed webhook from Magento; refreshes cached entries by tag
  ├─ /editor ............... visual CMS editor, opened from Magento admin
  │
  ├──► Hosted Redis ........ locks and short-lived checkout state
  └──► Magento server (api.<domain>)
          reverse proxy (TLS, rejects requests without the secret header) ─► Varnish ─► nginx ─►
          Magento 2.4.9 (PHP, MariaDB, OpenSearch, Valkey, cron)
                              ├─ Shubo_NextCache: cache tags → outbox → signed webhook
                              ├─ Shubo_Content: CMS block trees, revisions, editor sessions
                              ├─ Shubo_HeadlessGraphQl and the *GraphQl companion modules
                              └─ the payment provider's module; analytics and country packs later (backlog)
```

### 3.1 Who owns what

Every feature belongs to exactly one owner. If a change cannot name its owner, or reaches into another owner's territory, redesign it.

| Owner | Owns | Must not |
|---|---|---|
| **Magento** | Catalogue, prices, stock, customers, carts, orders, URL space, CMS records and their content, payment and delivery logic, transactional e-mail | Render storefront HTML; be called from the browser |
| **Next.js storefront** | Every pixel the shopper sees, routing and status codes, caching, session cookies, the CMS editor UI, sitemap, canonical, structured data | Compute prices, totals, stock or tax; store business data; duplicate Magento's rules |
| **Custom Magento modules** | Exposing over GraphQL/REST what the storefront needs and core lacks; forwarding cache tags | Contain storefront presentation; fork the owner's base modules |
| **Vercel platform** | TLS, CDN, firewall, running the app, shared cache | Hold business state beyond short-lived locks |

### 3.2 The rules that keep it correct

Most are enforced by lint, a rule-check script, the build or a test; the rest are checked by hand and say so (spec 00, section 4).

1. **Customer-specific data never enters a cached function**, as an argument or otherwise.
2. **Request data (`cookies()`, `headers()`) is read only in the session library.** Suspense holes and Server Actions call it; cached code never does.
3. **Every cached read is `'use cache: remote'` with an explicit lifetime and tags.** Functions named `get*` are cached; functions named `fetch*` hit Magento.
4. **Every route has a static shell**, including cart, checkout, account and the editor; request data is read only inside Suspense. This is enforced at build time (`ensureStatic` on the root layout) and by one test per page type.
5. **The store context is mandatory** on every Magento call; there is no default.
6. **The browser never calls Magento.** Mutations from the browser are Server Actions, or one of the route handlers the specs name (`/editor/enter`, `/editor/api/upload`, `/api/revalidate`); each validates its input and re-reads the session or verifies its signature (D-097).
7. **Cart and customer data are never cached or tagged.**
8. **Magento's URL space is resolved by the proxy**: its redirects and unknown URLs get real status codes. (Application redirects, such as "sign in first", are ordinary redirects.)
9. **Sign-in, sign-out and registration end in a hard navigation.**
10. **Totals, prices, stock and tax always come from Magento.** The storefront displays; it does not compute.
11. **`placeOrder` is never retried automatically and never sent while an earlier attempt's outcome is unknown.** After a timeout the storefront asks Magento what happened.
12. **A broken block, hole or Magento outage degrades one region of the page, never the whole page.**

### 3.3 How a page is put together

| Page | Static shell (cached, prerendered) | Streamed per request |
|---|---|---|
| Home, CMS page | Everything (the cart badge's count is read by the browser, D-112) | Nothing |
| Category, default view | Header, content, facets, first page of products | Nothing |
| Category with filters, sort or page | Header and layout | Products and facets (Varnish-cached at Magento) |
| Product | Gallery, title, description, specs, options, guest price, structured data | Stock, buy-button state |
| Cart, checkout, account | Page chrome | Everything |

### 3.4 How content stays fresh

1. Someone saves a product, publishes a CMS page, or an indexer runs in Magento.
2. Magento emits its normal cache tags (`cat_p_42`, `cms_p_7`, …). `Shubo_NextCache` records them in an outbox table, visible only when the transaction commits.
3. A worker batches, de-duplicates and collapses them, purges Varnish again, and sends one signed request to the storefront.
4. The storefront refreshes every cached entry carrying those tags: stale-while-revalidate for catalogue data, immediate for CMS publishes.
5. Time-based lifetimes (catalogue 1 hour, price 5 minutes, CMS 1 day, stock 1 minute) are the backstop if a webhook is lost.

### 3.5 The CMS in one paragraph

Magento's CMS pages and blocks stay the records editors know (title, URL key, store view, permissions). Their content is a tree of typed blocks stored as JSON with draft, published copy and revisions. "Edit visually" in Magento admin opens a drag-and-drop editor on the storefront, built from the storefront's real components, so what the editor sees is what ships. Blocks reference products by SKU and never copy prices or stock. Category and product pages get content slots through CMS blocks. Spec 04 has the full design. The spike in roadmap task P0-6 proved it on this stack (D-040), and the owner confirmed it in P0-8 (D-041).

## 4. Stack baseline

JavaScript package versions were checked on 2026-11-19 against the npm registry; the Magento version against the Mage-OS package mirror and the 2.4.9 source.

| Component | Version |
|---|---|
| Next.js | 16.4.6 (never below 16.4.5) |
| React | 19.3.x |
| TypeScript | 7.0.x |
| Tailwind CSS | 4.3.x |
| Node | 24.x |
| pnpm | 12.x |
| Puck (CMS editor) | 0.24.1, pinned exactly |
| Magento Open Source | 2.4.9 |
| PHP | 8.5 (the version Adobe lists for 2.4.9) |
| Varnish | 7 (Magento 2.4.9 ships VCL templates for 6 and 7; Adobe's requirements page lists 8, untested here) |

Next.js has shipped several security fixes for Cache Components between September and November 2026. Budget a monthly patch upgrade.

## 5. Specs

| Spec | Area |
|---|---|
| [00-conventions](specs/00-conventions.md) | Repository layout, toolchain, naming, lint rules, how to work a task |
| [01-magento-client-and-caching](specs/01-magento-client-and-caching.md) | The Magento client, error model, cache profiles, tags, revalidation webhook |
| [02-routing-and-proxy](specs/02-routing-and-proxy.md) | URL resolution, route tree, status codes, sitemap |
| [03-catalog-search-seo](specs/03-catalog-search-seo.md) | Listings, product page, search, metadata, images, text |
| [04-cms](specs/04-cms.md) | Content storage in Magento, the visual editor, blocks |
| [05-session-cart-account](specs/05-session-cart-account.md) | Cookies, sign-in, cart, account pages, e-mail links |
| [06-checkout-payment-shipping](specs/06-checkout-payment-shipping.md) | Address form, shipping and payment adapters, the global payment provider, order placement |
| [07-design-system](specs/07-design-system.md) | Direction, typography, tokens, components, budgets |
| [08-magento-backend](specs/08-magento-backend.md) | Install, configuration, custom modules, cache bridge |
| [09-hosting-and-environments](specs/09-hosting-and-environments.md) | Vercel, environments, secrets, callback pass-through |
| [10-quality-and-testing](specs/10-quality-and-testing.md) | Test layers, contract suite, observability, launch checklist |
| [11-design-to-code](specs/11-design-to-code.md) | The approved design as the target: pinned artifacts, generated tokens, exported board references, per-board tests, the design-change checklist |

## 6. Main risks

| Risk | How it is handled |
|---|---|
| Customer data leaking through a shared cache entry | Rules 1, 2 and 7; lint; a two-visitor leak test on every page |
| The CMS editor (Puck) is pre-1.0 | The spike passed (P0-6, D-040); exact version pins, including its CLI dependency; one minor upgrade at a time with the editor browser test; our own renderer as a fallback on the display side; Payload CMS as plan B behind the same interface |
| The CMS module is more work than first estimated | Scope fixed in spec 04; first version excludes scheduling, workflows and a blog; re-estimated after the spike: Phase 3 keeps its tasks (D-041) |
| The chosen payment provider's Magento module may not work fully headless through GraphQL | Task P6-14 checks it on local Magento before the provider is chosen (P6-0); the payment adapter interface keeps the provider replaceable (D-036). |
| Cache Components is young and still receiving security fixes | Monthly patch upgrades; never below 16.4.5 |
| Each deploy empties most cached data | Prerender the important pages at build; Varnish in front of Magento; concurrency cap |
| Vercel usage outgrows Hobby's included amounts (a feature stops instead of being billed) | Narrow proxy matcher; firewall rate limit; no Vercel image optimisation (D-042); the Usage page watched; a paying shop moves to Pro with spend notifications (unscheduled pack) |
| Magento's API host is reachable from the internet | Secret header checked by nginx; introspection off in production; firewall in front of the storefront |
| Magento upgrades change the GraphQL schema or behaviour | Committed schema with a diff check; nightly contract suite |
| Designs that break in longer or non-Latin languages added later | Every string goes through the message catalogue; templates are checked with long strings; fonts are chosen per locale through the token layer (spec 07) |

## 7. Research index

| File | Topic |
|---|---|
| [01-nextjs](research/01-nextjs.md) | Next.js 16.4, Cache Components, hosting options |
| [02-magento](research/02-magento.md) | Magento 2.4.9, GraphQL coverage, local development |
| [03-storefront-frameworks](research/03-storefront-frameworks.md) | Existing frameworks; build versus adopt |
| [04-cms](research/04-cms.md) | CMS options compared; Payload reference architecture (plan B) |
| [05-data-caching](research/05-data-caching.md) | Data layer, caching, invalidation |
| [06-cart-checkout-auth](research/06-cart-checkout-auth.md) | Sign-in, cart, checkout, payments, edge-case checklist |
| [07-catalog-search-seo](research/07-catalog-search-seo.md) | Routing, listings, search, SEO |
| [08-design-ux](research/08-design-ux.md) | Design directions, UX evidence, toolkit |
| [09-fact-check](research/09-fact-check.md) | 28 claims checked against primary sources |
| [10-integration-gaps](research/10-integration-gaps.md) | Conflicts between reports resolved; gaps and fixes |
| [11-vercel-shop](research/11-vercel-shop.md) | Study of Vercel's Shopify storefront source: patterns to adopt, adapt, avoid |
| [12-vercel-platform](research/12-vercel-platform.md) | Vercel facts the build depends on; ready configuration |
| [13-cms-editor](research/13-cms-editor.md) | Puck API and the Magento CMS internals, with the technical design |
| [14-magento-headless-modules](research/14-magento-headless-modules.md) | Cache bridge, extra GraphQL, base URLs, local setup, all read from 2.4.9 source |
| [15-sample-data-inventory](research/15-sample-data-inventory.md) | What Magento's sample data covers, for the demo catalogue |
| [16-project-audit](research/16-project-audit.md) | The project audit of 2026-11-27 |
| [17-best-practices-2026](research/17-best-practices-2026.md) | Current practice compared with the project, per area, with a top 10 (2026-11-27) |
| [18-magento-additions](research/18-magento-additions.md) | Every addition of ours to Magento 2.4.9, what it changes and its upgrade risk (#551, 2026-12-13) |
| [loading-skeletons](research/loading-skeletons.md) | Loading placeholders (DS-12, D-113) |
