# 18 — Our Magento additions: what each one changes, for the owner's review (#551)

2026-12-13, on `main` at `76ca9b03` (staging's commit at the owner's review). This is a document only. It changes no code and no configuration, and proposes nothing that would be built before the owner decides (owner's rule, 2026-12-13: Magento 2 core behaviour is not changed without his approval).

**What was read.** Every module under `magento/app/code/Shubo/` (Content, ContentGraphQl, DemoContent, Downloads, E2eFixtures, HeadlessGraphQl, NextCache): every `etc/**/*.xml`, `schema.graphqls`, `webapi.xml`, `db_schema.xml`, the plugins, observers, cron classes, the one setup patch, the admin UI component XML and the README of each module. Also `magento/patches/` (with `README.md` and `series`), `magento/composer.json`, `magento/app/etc/config.php` (the module list) and `magento/cli/setup` (every `config:set`, `setup:install` and `setup:config:set` call).

**What was not read.**
- **`shubo/module-sample-catalog`** (`Shubo_SampleCatalog`). It is a private Composer package in `vendor/`, and a cloud checkout has no `vendor/`. Section C describes it from spec 08 (sections 3 and 7) and D-044/D-047 only. **Its plugins, observers, tables and configuration writes were not read and are not listed here.** The owner, or a session on the Mac, should check `vendor/shubo/module-sample-catalog/etc/`.
- **Stock Magento 2.4.9's own code and defaults.** `vendor/` is absent here, so the "Stock 2.4.9" text below comes from this repository's specs and READMEs, which name the core class and line they measured, and from general knowledge of Magento. A stock default marked *(not verified here)* was not checked against `vendor/magento/*/etc/config.xml`.
- **`magento/docker/` and the compose files** (`compose.yaml`, `compose.staging.yaml`): the edge proxy's origin-secret check (`docker/edge/`), the Varnish VCL (`docker/varnish/default.vcl`), the PHP and nginx settings (`docker/php/`, `docker/web/`) and the TLS front. They change how Magento answers but are outside #551's list, and they were not audited here.
- Nothing was run. No Magento, no tests, no upgrade. Every "file:line" below was read in this checkout. **The Risk column is a judgement from reading our code, not the result of trying an upgrade.**

**No preference replaces a core class.** The 16 `<preference>` entries all map one of our interfaces to one of our classes (`Content/etc/di.xml:3-12`, `E2eFixtures/etc/di.xml:3-6`, `NextCache/etc/di.xml:3-4`). No module has an `extension_attributes.xml`, and no `Shubo_*` resolver replaces a core resolver.

Paths without a leading `magento/` are relative to `magento/app/code/Shubo/`. "Every shop" means it runs wherever the module is enabled. Today that is every stack `cli/setup` builds, because `app/etc/config.php:370-377` enables all eight `Shubo_*` modules. "Demo only" and "test only" describe what the module is for, not what is enabled today. Finding F1 is about that gap.

---

## Summary table

Most intrusive first within each group. **Risk** is the risk when Magento is upgraded (2.4.9 → 2.4.10 or a `-p` release). **Drop?** says whether stock Magento could do this without us and what we would lose without it.

### A. Changes core behaviour

| # | What | Where it hooks | Runs on | Risk | Drop? |
|---|---|---|---|---|---|
| A1 | Adobe's security patches (5 files) applied to `vendor/` | `git apply` of `magento/patches/series` over core code | every stack `cli/setup` runs on | medium: must be emptied on every upgrade | **No.** Security fixes Adobe ships only as files (D-125) |
| A2 | `route` / `urlResolver`: loop guard, 404 page → `null`, home page at another path → redirect to `/` (301 unless the rewrite has its own code) | **around** `UrlRewriteGraphQl\Model\Resolver\AbstractEntityUrl::resolve` | every shop (graphql) | medium: core's walk is private, so ours copies it | Loop guard: no (a loop holds a PHP worker until timeout). The 404/home answers are SEO choices the owner could revisit |
| A3 | Saving a custom URL rewrite in a loop: skip core's cache clean | **around** `UrlRewrite\Model\UrlRewrite::cleanEntitiesCache` | every shop, every area | medium | No, while loops can be saved: core never returns (P1-6) |
| A4 | `cmsBlocks` by identifier: the store view's own block wins over All Store Views | **around** `CmsGraphQl\…\DataProvider\Block::getBlockByIdentifier` | every shop (graphql) | low–medium | Only if per-store-view slot blocks are given up (D-114, D-119) |
| A5 | Admin CMS: slot blocks cannot lose their identifier or be deleted/unassigned while they are a store view's last one | observer on `cms_block_save_before` / `cms_block_delete_before` (admin) + **around** `Cms\…\Block\MassDelete::execute` | every shop (admin) | low | Yes technically; the shop could then lose its footer or announcement by accident |
| A6 | Admin CMS forms: WYSIWYG content, Design, Custom Design Update and meta keywords hidden; buttons added; "Save and edit visually" redirect | **after** `Cms\Model\{Page,Block}\DataProvider::getMeta`, **after** `Cms\…\{Page,Block}\Save::execute`, `cms_*_form.xml` | every shop (admin) | low–medium (UI component names) | Yes, cosmetically; the fields would be editable again but the storefront ignores them (D-114) |
| A7 | Admin CMS lists: status / last published / last edited / used-on columns joined into core's grid; layout & design columns disabled; core's Pages and Blocks menu items moved | **after** `UiComponent\DataProvider\CollectionFactory::getReport`, `cms_*_listing.xml`, `menu.xml` `<update>` | every shop (admin) | medium (grid collection SQL) | Yes; editors lose the status overview (D-114) |
| A8 | GraphQL: related/upsell/cross-sell nested more than 2 levels → validation error | **before** `Framework\GraphQl\Query\QueryProcessor::process` (adds a webonyx rule) | every shop (graphql) | low–medium (webonyx API) | No: 17 levels exhaust PHP memory (#149). Core's own limiter is off in developer mode |
| A9 | GraphQL answers with `errors[]` are never cached by Varnish | **after** `QueryProcessor::process` → `CacheableQuery::setCacheValidity(false)` | every shop (graphql) | low | No: a transient fault stayed cached (#234, D-107) |
| A10 | Core configuration set by `cli/setup`: Varnish, GraphQL sessions off, no URL suffixes, no category-product rewrites, sold-out shown with "only 5 left", 30-day customer token, store links on the storefront host, admin URL, sitemap off, 2FA Google (unless `ADMIN_TWO_FACTOR=off`, which switches core's two 2FA modules off, local only), mail to Mailpit; also our bridge and editor settings | `bin/magento config:set` and `env.php` (`cli/setup:23-45`, `:241-321`) | every stack `cli/setup` runs on | low (config paths) | Most values are spec 08's (sections 1, 2.1, 2.2). Weight unit, optional-zip countries and `force_providers` have no row there. Non-`--lock-env` default-scope values changed in the admin are overwritten by the next `cli/setup` run; `--lock-env` ones cannot be changed in the admin. SMTP-to-Mailpit is not for a real shop (F2) |

### B. Adds functionality beside core

| # | What | Where | Runs on | Risk | Drop? |
|---|---|---|---|---|---|
| B1 | Cache-tag bridge to the storefront: observers on core's cache events, an outbox, a cron worker that re-purges Varnish and POSTs signed webhooks | `Shubo_NextCache`: 3 observers on 6 events, **after** `PageCache\Model\Cache\Type::clean`, 3 tables, own cron group | every shop (`cli/setup` enables it on every stack; module default off) | low–medium (relies on `clean_cache_by_tags`) | No stock equivalent: the storefront's cache would go stale (D-054) |
| B2 | Block trees for CMS pages/blocks: draft, publish, revisions, editor sessions | `Shubo_Content`: 3 tables, 10 REST routes (`anonymous` + HMAC + session), 2 cron jobs, observer on CMS deletes, ACL resources, admin controllers, Shop areas page | every shop | low (own tables; no columns on core's) | No: the visual editor (D-081, D-085, D-089) |
| B3 | GraphQL fields for the trees: `CmsPage`/`CmsBlock.{page_id\|block_id, blocks_json, blocks_version, blocks_revision, updated_at}`, `ProductInterface.content_block`, EAV attribute `content_block` | `Shubo_ContentGraphQl`: `schema.graphqls`, data patch | every shop | low | No (D-083) |
| B4 | GraphQL: `storefrontUrls`, `ProductInterface.listing_attributes`, `AggregationOption.swatch_data` (+ an **after** plugin on `Aggregations::resolve` that copies `attribute_code` onto options), `confirmNewsletterSubscription`, `unsubscribeNewsletterByCode` | `Shubo_HeadlessGraphQl` | every shop | low | Each fills a gap core GraphQL has (D-065, D-091, D-136). Core's `swatch_data` route is broken on 2.4.9 |
| B5 | Downloadable links for token customers: `POST /shubo-downloads/link/download`; `title`, `link_title`, `link_hash` on `CustomerDownloadableProduct` (**after** plugins on two core classes); config field in core's `catalog/downloadable` section | `Shubo_Downloads` | every shop | medium (copies core's `Link::execute()` rules) | No: core's download needs a Luma PHP session (D-146, D-177) |

### C. Test and demo only

| # | What | Where | Runs on today | Risk | Drop? |
|---|---|---|---|---|---|
| C0 | **What the control token unlocks**, on every stack with `Shubo_E2eFixtures` enabled: an editor entry code for the first active real admin, for any CMS page or block; deleting any guest's cart; creating an admin user and role; shop-wide switches (every new customer must confirm, every customer may cancel orders, cache bridge sent to another port); invalidating the catalogue-rule index; a GraphQL fault with no time limit | `Shubo_E2eFixtures` control routes behind `X-E2E-Token` | wherever the module is enabled; `cli/setup:356` writes the token on every stack | — | Ties to F1 and #557: this module must not be enabled on a real shop |
| C1 | Browser-test fixtures and 27 token-guarded REST control routes; **4 plugins on core classes and 1 on our bridge's config** (account confirmation, order cancellation, quote access, `products` resolver; bridge targets), each inert unless a test switch is on | `Shubo_E2eFixtures` | **local and staging, and enabled in the committed `config.php`** (F1) | medium: three plugins sit on core in every area, one in graphql | Must not reach a real shop. Needed by the browser tests (D-057) |
| C2 | The demo's CMS content (home tree, slot blocks, text pages, images) | `Shubo_DemoContent` | local and staging (enabled in `config.php`) | low | Demo only (D-096) |
| C3 | The demo catalogue | `Shubo_SampleCatalog` (Composer package, **not read**) | local, staging (spec 08: also the demo's production, once it exists) | unknown: not read | Demo only (D-044, D-047) |
| C4 | Demo and test configuration: `shubo_headless/listing/attributes = material,fit`, the E2E control token | `cli/setup:351,356` | every stack `cli/setup` runs on | none | Demo/test only |

**Findings for the owner** (details at the end): **F1.** The test-fixture module and both demo modules are enabled in the committed module list, and `cli/setup` installs all three on every stack. The "disabled in production" step that spec 08 promises exists nowhere yet, and P7-1 does not name it. **F2.** `cli/setup` points mail at Mailpit on every stack, and writes it again on every run (filed with F1 in #557). **F3.** The sample catalogue was not read.

---

## A. Changes core behaviour

### A1. Adobe's security patches applied to vendor code

- **Stock 2.4.9:** `composer install` installs 2.4.9 as released. Adobe ships 2.4.9's monthly security fixes only as isolated patch files, not as Composer versions (`magento/patches/README.md`, first paragraph).
- **Ours:** `cli/setup` applies the five files of `magento/patches/series` with `git apply` in the php container, after `composer install` (`magento/cli/lib/patches.sh:7`, `:217`; `magento/cli/setup:165-176`). The README says the files are Adobe's, byte for byte, and gives the sha256 of Adobe's zips, not of the committed files *(not verified here: the files were not compared with the zips)*. What they touch (counted from their `diff --git` lines): `249-2026-07-001-CE` 32 files (framework, catalog, catalog-inventory, catalog-url-rewrite-graph-ql, checkout, customer, gift-message, quote, store, translation, async-config, `nginx.conf.sample`, and Adobe's `vendor/bin/patch-status`); `-08-` 10 files (cms, customer, review, `lib/web/underscore.js`, `vendor/bin/patch-status`); `-09-` 8 (framework, backup, customer, customer-graph-ql, import-export, instant-purchase, paypal, sales); `-10-` 22 (framework, catalog, customer, email, persistent); `VULN-39341_249` 9 (framework, backend, email, newsletter, `pub/errors/processor.php`).
- **Why:** D-125. Without them 2.4.9 has open CVEs, among them CVE-2026-75650 (CVSS 10.0, no login, exploited in the wild) and CVE-2026-103849 (README table).
- **Runs on:** every stack `cli/setup` builds. A real shop needs the same.
- **Composer patches:** none. `magento/composer.json` has no `cweagans/composer-patches` or similar plugin, and `extra` holds only `"magento-force": "override"` (`magento/composer.json:87-89`).
- **Upgrade risk:** medium, and documented. The files do not apply to a newer release, so `series` must be emptied or replaced in the same change as the upgrade (README, "Upgrading Magento").
- **Drop?** No. Stock Magento has no other way to get these fixes on 2.4.9.

### A2. `route` and `urlResolver`: loop guard, 404 page, home page

- **Stock 2.4.9:** core follows a rewrite chain until the next rewrite's target equals the current one, so two custom rewrites pointing at each other never end and the request holds a PHP worker until `max_execution_time` (measured in P0-7, `HeadlessGraphQl/README.md`, "`route`"). Core answers the store's 404 CMS page (`/no-route`) and the home CMS page at their own URL keys like any other page.
- **Ours:** `Plugin/RouteResolver.php`, an **around** plugin on `Magento\UrlRewriteGraphQl\Model\Resolver\AbstractEntityUrl::resolve` (`HeadlessGraphQl/etc/graphql/di.xml:5`; graphql area only).
  - Before core runs, `RewriteChain` walks the chain with the same lookups. Past `MAX_HOPS` = 10 (`Model/RewriteChain.php:17`) it logs a warning and throws `GraphQlNoSuchEntityException` (`Plugin/RouteResolver.php:49-57`). Both `route` and the deprecated `urlResolver` get this.
  - After core, `route` only: the store's 404 page answers `null` (`:66-68`). The home page asked for at any path but `/` answers `relative_url: ""` with its redirect code, or 301 (`:69-72`).
- **Why:** spec 08 section 5 and spec 02 section 3 (P1-6): no worker held by a loop, and no CMS page served at a second URL.
- **Runs on:** every shop.
- **Upgrade risk:** medium. Core's walk is private, so `RewriteChain` re-implements its lookups. A change in how core resolves rewrites would make the two disagree. Unit and integration tests cover it (`HeadlessGraphQl/README.md`, "Tests"), and they would show the drift.
- **Drop?** The loop guard: no, unless the admin can be stopped from saving loops (core does not stop it). The 404 and home answers are behaviour choices: dropping them puts `/no-route` and `/home` back on the shop as duplicate pages.

### A3. Saving a custom URL rewrite that loops

- **Stock 2.4.9:** `UrlRewrite::cleanEntitiesCache()` runs after a rewrite is saved or deleted. For a custom rewrite it follows the redirect chain from the target with no limit, so saving the second rewrite of a loop never returns (measured in P1-6; `HeadlessGraphQl/README.md`, "Saving a custom rewrite").
- **Ours:** `Plugin/UrlRewriteCacheClean.php`, an **around** plugin on `Magento\UrlRewrite\Model\UrlRewrite::cleanEntitiesCache` in every area (`HeadlessGraphQl/etc/di.xml:5`). It calls core unchanged for every non-custom rewrite and for a chain within the limit (`:36-37`, `:58-59`). Only when the walk from the new or the former target exceeds `MAX_HOPS` does it skip core. Then it cleans the entity of each walk that ends, with core's entity-to-tag map. A former target is walked only when `target_path` changed (`:40-42`), and a looping walk ends on no entity (`Model/RewriteChain.php:66`). So when no walk ends, nothing is cleaned and core's clean is skipped too. The map is in `etc/di.xml:7-15`, the cleaning at `:61-69`, and the loop is logged at `:47-54`.
- **Why:** P1-6. The E2E fixtures save a loop on purpose, and an admin can too.
- **Runs on:** every shop, every area (admin, import, CLI).
- **Upgrade risk:** medium. The plugin depends on the method's name, on its being public, and on core's tag map.
- **Drop?** No, while Magento lets a loop be saved.

### A4. `cmsBlocks`: the store view's own block first

- **Stock 2.4.9:** `cmsBlocks(identifiers:)` takes whichever active block its unordered list returns first. A store view's own block therefore cannot reliably replace an All Store Views block (`ContentGraphQl/Plugin/StoreViewBlockFirst.php:11-14`).
- **Ours:** an **around** plugin on `Magento\CmsGraphQl\Model\Resolver\DataProvider\Block::getBlockByIdentifier` (`ContentGraphQl/etc/graphql/di.xml:4`). When `Shubo\Content\Model\ServedBlock` finds the store view's own active block, the plugin returns that block by ID. Otherwise it calls core (`StoreViewBlockFirst.php:25-28`). The doc comment says this is the order Magento's own Luma block loading uses *(not verified here against core)*.
- **Why:** D-114 and D-119. A shop can hide a slot in one store view by publishing an empty tree there.
- **Runs on:** every shop (graphql).
- **Upgrade risk:** low to medium. It depends on the data provider's method name and signature.
- **Drop?** Only if per-store-view slot blocks are given up.

### A5. Slot blocks protected in the admin

- **Stock 2.4.9:** any CMS block can be renamed, unassigned or deleted *(not verified here)*. Core's mass delete has no error handling of its own (`Content/Plugin/Adminhtml/ProtectSlotBlocksOnMassDelete.php:15-18`).
- **Ours:**
  - `Observer/ProtectSlotBlock.php` on `cms_block_save_before` and `cms_block_delete_before`, admin area only (`Content/etc/adminhtml/events.xml:12,15`). It throws `LocalizedException`, so core refuses the save or delete, when a slot block (`storefront-announcement`, `-footer`, `-nav-extra`, `-delivery-note`, `-contact`) would lose its identifier, or when the last block of an identifier serving an active store view would be deleted or saved for other store views (`ProtectSlotBlock.php:27-43`).
  - `Plugin/Adminhtml/ProtectSlotBlocksOnMassDelete.php`, an **around** plugin on `Magento\Cms\Controller\Adminhtml\Block\MassDelete::execute` (`Content/etc/adminhtml/di.xml:19`). It checks the ticked blocks together. If they may all go, it calls core. Otherwise it deletes nothing and redirects to the list with an error message (`:31-43`).
- **Why:** spec 04 section 3.6, D-114, D-119. The shop's header, footer and contact details come from these blocks.
- **Runs on:** every shop, admin only. Installers and tests run outside the admin area and are not stopped (`Content/README.md`, "Shop areas").
- **Upgrade risk:** low. Core events, plus one controller's `execute`.
- **Drop?** Yes, technically. An editor could then delete the footer or announcement by accident, and the storefront would show nothing there.

### A6. The CMS page and block forms

- **Stock 2.4.9:** the forms show the WYSIWYG (or Page Builder) content field, the page's Design and Custom Design Update sections and meta keywords. Save returns to the list or the form *(not verified here)*.
- **Ours:**
  - `Plugin/Adminhtml/VisualContentField.php`, an **after** plugin on `Magento\Cms\Model\Page\DataProvider::getMeta` and `Block\DataProvider::getMeta` (`Content/etc/adminhtml/di.xml:4,7`). It hides the Design and Custom Design Update sections and meta keywords on a page (`:38-41`), and the content field on every page and block (`:46`), and puts a note in its place. Hidden fields are still submitted, so no stored value changes (`:14-16`).
  - Buttons added to core's forms through `view/adminhtml/ui_component/cms_page_form.xml:5-8` and `cms_block_form.xml:5-8`: "Edit visually", "Convert to visual", and "Save and edit visually" on a new entity.
  - `Plugin/Adminhtml/SaveAndEditVisually.php`, an **after** plugin on `Magento\Cms\Controller\Adminhtml\Page\Save::execute` and `Block\Save::execute` (`di.xml:13,16`). Only when the "save and edit visually" parameter is present (`:37-39`), after a successful save by an admin with `…_edit`, it changes the redirect: to the editor launch, or back to the form with the store view list open (`:45-55`). Without the parameter, core's answer is returned unchanged.
- **Why:** D-085 and D-114. The shop shows a page or block only from its block tree, so the HTML field and Magento's layout/design settings would edit things the storefront never reads.
- **Runs on:** every shop (admin).
- **Upgrade risk:** low to medium. The meta array keys (`design`, `custom_design_update`, `search_engine_optimisation`, `content`) and the form's UI component names are core's and could be renamed.
- **Drop?** Yes, cosmetically. Editors would see fields again that the storefront ignores.

### A7. The CMS lists and the admin menu

- **Stock 2.4.9:** Content › Elements › Pages and Blocks, each a grid of core's columns.
- **Ours:**
  - `Plugin/Adminhtml/ListingStatusColumns.php`, an **after** plugin on `Magento\Framework\View\Element\UiComponent\DataProvider\CollectionFactory::getReport` (`Content/etc/adminhtml/di.xml:10`). It acts only for `cms_page_listing_data_source` and `cms_block_listing_data_source` (`:19-20`, `:29`). It joins our document, its published revision and the draft's admin to core's grid collection and maps the new columns for filtering and sorting (`:27-34`).
  - `cms_page_listing.xml` and `cms_block_listing.xml` add the Content status, Last published, Last edited and (blocks) Used on columns, and the mass action "Convert to visual". Core's `actions` column is **replaced** by our class on both lists (`cms_page_listing.xml:94`, `cms_block_listing.xml:68`), and core's columns are reordered (`cms_page_listing.xml:25-34`, `cms_block_listing.xml:25-32`). On pages they disable core's columns `page_layout`, `custom_theme_from`, `custom_theme_to`, `custom_theme`, `custom_root_template` and `meta_keywords` (`cms_page_listing.xml:64-91`).
  - `etc/adminhtml/menu.xml:11-12` moves core's menu items `Magento_Cms::cms_page` and `Magento_Cms::cms_block` under a new "Storefront content" entry, keeping core's ACL, and adds "Shop areas" (`:13-14`).
- **Why:** spec 04 section 3.6, D-114: a visual-first admin.
- **Runs on:** every shop (admin).
- **Upgrade risk:** medium. The join is SQL over core's grid collection, and a change to core's grid tables or column names breaks the lists. The menu IDs have been stable *(not verified here across releases)*.
- **Drop?** Yes. Editors would lose the status overview and find Pages and Blocks back under Elements.

### A8. Linked-product depth limit

- **Stock 2.4.9:** core's depth, complexity and alias limits go through `QueryComplexityLimiter`, which Magento applies only outside developer mode. Its `queryDepth` of 20 allows 17 nested `related_products`, which exhausted the 756 MB memory limit (#149; `HeadlessGraphQl/README.md`).
- **Ours:** `Plugin/LinkedProductDepthLimit.php`, a **before** plugin on `Magento\Framework\GraphQl\Query\QueryProcessor::process` (`HeadlessGraphQl/etc/graphql/di.xml:9`). It adds the webonyx validation rule `Model/LinkedProductDepth` with `maxDepth` 2 (`etc/graphql/di.xml:15-19`; `Plugin/LinkedProductDepthLimit.php:23-26`). A document nesting `related_products`, `upsell_products` or `crosssell_products` deeper answers a validation error before anything runs. `maxDepth` 0 switches it off.
- **Why:** #149, a denial-of-service with one request.
- **Runs on:** every shop (graphql), in every mode.
- **Upgrade risk:** low to medium. It uses webonyx's `DocumentValidator::addRule`, a library API that a Magento upgrade could bump.
- **Drop?** No. Core's limiter allows a `queryDepth` of 20 (README), and it is applied only outside developer mode *(the mode rule is the README's, not verified here against core)*.

### A9. Answers with GraphQL errors are not cached

- **Stock 2.4.9:** a GET answer is cacheable as soon as any resolver added cache tags. A query whose other field failed transiently answered 200 with "Internal server error", and Varnish kept it until its tags were next purged (#234).
- **Ours:** `Plugin/UncacheableErrors.php`, an **after** plugin on `QueryProcessor::process` (`HeadlessGraphQl/etc/graphql/di.xml:13`). When the result has `errors`, it calls core's `CacheableQuery::setCacheValidity(false)` (`:28-31`). Core's own GraphQlCache plugin then sends no-cache headers. The plugin never makes an answer cacheable.
- **Why:** #234, D-107.
- **Runs on:** every shop (graphql).
- **Upgrade risk:** low.
- **Drop?** No. An incident showed why it is needed.

### A10. Core configuration that `cli/setup` writes

Unless its row says otherwise, every value below is written with `bin/magento config:set` on each `cli/setup` run, local and staging (`--lock-env` ones go to `env.php`). Exceptions: the `setup:install` options apply only on the first install (`if [ ! -f app/etc/env.php ]`). `optional_zip_countries` and `logo_alt` are written only when their `.env` value is set. `force_providers` is written only when `ADMIN_TWO_FACTOR` is not `off`. The rationale is spec 08 sections 2.1 and 2.2 (their tables), except where a row cites something else. "Stock" defaults are *(not verified here)* unless noted.

| Path (`cli/setup` line) | Stock | Ours | Why |
|---|---|---|---|
| `web/{unsecure,secure}/base_url` (241-242) | install's URL | the API host | headless: Magento's own URL is the API |
| `web/*/base_link_url`, store `default` (243-244) | the base URL | **the storefront's origin** | links in e-mails and sitemaps point at the shop (spec 08 §2) |
| `web/*/base_media_url`, store `default` (245-246) | `{{unsecure_base_url}}media/` / `{{secure_base_url}}media/` | API host `media/` | media served by Magento |
| `admin/url/custom`, `use_custom` (247-248), admin store's base URLs (252-254) | off | the admin host | admin on its own host; edge refuses admin paths on the API host |
| `graphql/session/disable` (255) | 0 | 1 | no PHP session per POST; checked to break none of the storefront's operations (spec 08 §2.3, P0-7) |
| `system/full_page_cache/caching_application` (256) | 1 (built-in) | 2 (Varnish) | spec 08 §2 |
| `catalog/seo/product_url_suffix`, `category_url_suffix` (257-258) | `.html` | empty | clean URLs (spec 02) |
| `catalog/seo/product_use_categories` (259) | 0 | 0 | stated explicitly |
| `catalog/seo/generate_category_product_rewrites` (260) | 1 | 0 | smaller rewrite table |
| `webapi/jwtauth/customer_expiration` (261) | 60 min | `CUSTOMER_TOKEN_MINUTES` (43200, 30 days) | owner's decision, D-116 |
| `sitemap/generate/enabled` (262) | 0 | 0 | Next.js owns the sitemap (D-065) |
| `cataloginventory/options/show_out_of_stock` (264) | 0 | 1 | sold-out products keep their page (D-039, #114) |
| `cataloginventory/options/stock_threshold_qty` (265) | 0 | 5 | "only N left" (spec 08 section 2.2, `docs/specs/08-magento-backend.md:74`) |
| locale, timezone, weight unit, country, currency, optional-zip countries (268-276) | install's | from `.env` (optional-zip countries only when set) | per shop (weight unit and optional-zip countries have no row in spec 08) |
| `design/header/logo_alt` (281) | — | `STORE_NAME`, only when set | the shop's name in the storefront (#165) |
| `system/smtp/{disable,transport,host,port}` (306-309) | sendmail | **SMTP `mail:1025` (Mailpit)** | local mail catcher (spec 08 section 1, the `mail` service); see F2 |
| `twofactorauth/general/force_providers` (319) | none | google, only when `ADMIN_TWO_FACTOR` is not `off` | admin 2FA (spec 08 section 1, "Admin locally"; no row in spec 08 section 2) |
| `security:tfa:google:set-secret` for the admin user (320-321) | — | the TOTP secret from `.env` | same; only when 2FA is on |
| **`ADMIN_TWO_FACTOR=off`**: `Magento_TwoFactorAuth` and `Magento_AdminAdobeImsTwoFactorAuth` set to 0 in `env.php` (23-45, 311-314) | on | **off** | local only; `cli/setup:94-100` refuses it on staging (spec 08 section 1, "Admin locally") |
| `shubo_nextcache/general/enabled`, the target's `enabled`, `url`, `secret`, the other target off (294-299, `--lock-env`) | module default off (`NextCache/etc/config.xml`) | **on**, to this stack's storefront | D-054 (B1) |
| `shubo_content/editor/hmac_secret` (303, `--lock-env`) | empty | `EDITOR_HMAC_SECRET` | spec 04 section 5 (B2) |
| `setup:install` options (184-199, **first install only**) and `setup:config:set --page-cache=valkey` (236-237, every run) | — | Valkey caches and sessions, OpenSearch, Varnish purge host | stack choice (spec 08 §2) |
| deploy mode (227-232) | default | production on staging, developer locally | |

- **Upgrade risk:** low *(a judgement; not verified across releases)*. A renamed path would silently stop applying.
- **Drop?** These are configuration, not code. A `config` call without `--scope` writes only the default scope (`cli/setup:255-276`, `:281`, `:306-309`, `:319`; the comment at `:278-279` says so for `logo_alt`). So an admin change at the **default** scope to a value that is not `--lock-env` (the URL suffixes, `show_out_of_stock`, `stock_threshold_qty`, SMTP and the others) lasts only until the next `cli/setup` run, and on staging that is every deploy. A value saved for a **website or store view** survives the run and wins there, wherever the field allows that scope. Which scopes each core field allows was not checked here, because `vendor/` is absent. A `--lock-env` value cannot be changed in the admin at all. Most values are decisions in spec 08. The weight unit, the optional-zip countries and `force_providers` have no row there.

---

## B. Adds functionality beside core

### B1. `Shubo_NextCache`, the cache-tag bridge (D-054; spec 08 section 4)

- **Stock 2.4.9:** cache tags purge Magento's own caches and Varnish. Nothing tells an external storefront.
- **Ours:**
  - Observers: `clean_cache_by_tags` → `CollectTags`; `adminhtml_cache_flush_system` and `adminhtml_cache_flush_all` → `CollectFlushAll`; `catalog_category_save_after`, `catalog_category_delete_after` and `category_move` → `CollectNavigation` (`NextCache/etc/events.xml:4-19`). Each does nothing while the bridge is disabled (`Observer/CollectTags.php:31`, `CollectNavigation.php:30`).
  - An **after** plugin on `Magento\PageCache\Model\Cache\Type::clean` (`etc/di.xml:10`). On a clean of mode `all` it adds the flush-all marker (`Plugin/PageCacheTypeClean.php:25-31`) and returns core's result unchanged.
  - Tables `shubo_nextcache_pending`, `shubo_nextcache_target_tag` and `shubo_nextcache_target_state` (`etc/db_schema.xml`).
  - Its own cron group `shubo_nextcache`, run as a separate process, every minute (`etc/cron_groups.xml`, `etc/crontab.xml:4`). The worker purges Varnish again for the batch's tags (`Model/Worker.php:147`), then signs and POSTs.
  - Admin section "Storefront Cache Bridge", ACL resource `Shubo_NextCache::config`, three console commands, and a log file.
- **Runs on:** every shop. The module's default is off, and `cli/setup:294-299` turns it on and points it at the stack's storefront on every stack (A10).
- **Upgrade risk:** low to medium. It relies on the event name `clean_cache_by_tags`, on core's `CacheContext`, and on the cache-type class.
- **Drop?** No stock equivalent. Without it the storefront's cache would not know what changed.

### B2. `Shubo_Content`, block trees for CMS pages and blocks (D-081, D-085, D-089, D-114, D-119)

- **Stock 2.4.9:** a page or block holds HTML (or Page Builder HTML) in `content`.
- **Ours:**
  - Tables `shubo_content_document`, `shubo_content_revision` and `shubo_content_editor_session` (`Content/etc/db_schema.xml`). No column is added to `cms_page` or `cms_block` (comment, `db_schema.xml:2`).
  - Ten REST routes under `/V1/shubo-content/` (`etc/webapi.xml`: editor session exchange and revoke; document get, draft, publish, discard, revisions, revision, restore; media upload). All are `anonymous` to Magento's ACL, and the module itself requires the storefront's HMAC signature, then a live admin editor session (`Model/Auth/Authenticator.php`; `Content/README.md`, "REST routes").
  - Observers: `cms_page_delete_after` and `cms_block_delete_after` delete the document inside the delete's transaction (`etc/events.xml:5,8`). `cms_page_save_after` and `cms_block_save_after` in the admin record the new ID (`etc/adminhtml/events.xml:5,8`).
  - Cron, group `default`: `shubo_content_prune_revisions` at 03:17 and `shubo_content_purge_editor_sessions` at 03:23 (`etc/crontab.xml:4-9`).
  - ACL resources under core's "Save Page" and "Blocks" (`etc/acl.xml:15-24`). A restricted role saved before the module has none of them.
  - Admin route `shubo_content` (`etc/adminhtml/routes.xml:4-5`): editor launch, Convert to visual, Shop areas. Admin section "Visual Content Editor" (Advanced tab) with ACL resource `Shubo_Content::config` (`etc/acl.xml:32`, `etc/adminhtml/system.xml:7-8`).
- **Runs on:** every shop.
- **Upgrade risk:** low. It uses its own tables and core's CMS events.
- **Drop?** No. This is the visual editor.

### B3. `Shubo_ContentGraphQl`, the trees in GraphQL (D-083)

- `CmsPage.page_id`, `CmsBlock.block_id`, and on both `blocks_json`, `blocks_version`, `blocks_revision` and `updated_at`. These are the **published** tree only, never a draft (`ContentGraphQl/etc/schema.graphqls:4-18`).
- `ProductInterface.content_block: CmsBlock`, with its own cache identity (`schema.graphqls:20-22`).
- Data patch `Setup/Patch/Data/AddContentBlockAttribute.php`: a product attribute `content_block` (int, select of CMS blocks, store-view scope, not user-defined, not visible on the front or in grids), revertable (`:39-58`, `:69`).
- **Runs on:** every shop.
- **Upgrade risk:** low.
- **Drop?** No.

### B4. `Shubo_HeadlessGraphQl`'s additions

- `Query.storefrontUrls(type, after_id, page_size)`: canonical product, category and CMS URLs for the sitemap, not cacheable (`HeadlessGraphQl/etc/schema.graphqls:1-32`; D-065, P2-10). Stock GraphQL has no such list.
- `ProductInterface.listing_attributes`, from the store config `shubo_headless/listing/attributes` (admin section "Headless Storefront" in core's Catalog tab, on core's ACL resource `Magento_Catalog::config_catalog`, `HeadlessGraphQl/etc/adminhtml/system.xml:4-8`), empty by default (`schema.graphqls:34-44`; `etc/config.xml`; D-091).
- `AggregationOption.swatch_data` (`schema.graphqls:46-50`), plus an **after** plugin on `Magento\CatalogGraphQl\Model\Resolver\Aggregations::resolve` (`etc/graphql/di.xml:22`). The plugin copies each facet's `attribute_code` onto its options' arrays and exposes nothing new (`Plugin/AggregationOptionAttribute.php:19-35`). Core's own `swatch_data` route is deprecated and answers "Internal server error" on 2.4.9 (README).
- `Mutation.confirmNewsletterSubscription` and `unsubscribeNewsletterByCode` (`schema.graphqls:52-68`; D-136). Core GraphQL cannot act on the newsletter e-mails' links. Ours compares codes with `hash_equals` where core's model uses `==` (README).
- **Runs on:** every shop.
- **Upgrade risk:** low.
- **Drop?** A 2.4.10 that adds equivalents would make some of these redundant.

### B5. `Shubo_Downloads` (#441, D-146, D-177)

- **Stock 2.4.9:** `/downloadable/download/link/id/<hash>/` serves a non-shareable link only to the customer of the Luma frontend PHP session.
- **Ours:**
  - Frontend route `shubo-downloads` (`Downloads/etc/frontend/routes.xml:4`). `Controller/Link/Download.php` is POST only (`:35`), takes the customer's bearer token, applies core's access rules, takes the download count **before** sending (core counts after), and ends with `exit(0)` as core's does (`:106`). CSRF validation is switched off for it, because a server calls it with a token and no cookie (`:127-130`).
  - **after** plugins on `Magento\DownloadableGraphQl\Model\ResourceModel\GetPurchasedDownloadableProducts::execute` (keeps core's rows, result unchanged, `Plugin/PurchasedLinkFields.php:35-39`) and `CustomerDownloadableGraphQl\…\CustomerDownloadableProducts::resolve` (adds `title`, `link_title` and `link_hash` to each item, `:46-72`), graphql area (`etc/graphql/di.xml:7,4`). Schema: `etc/schema.graphqls:3-7`.
  - A field in core's own admin section, `catalog/downloadable/shubo_serve_url_links`, default 0 (`etc/config.xml:7`, `etc/adminhtml/system.xml:6`). URL links are refused by default because core's helper follows redirects (README).
- **Runs on:** every shop.
- **Upgrade risk:** medium. The access rules copy 2.4.9's `Link::execute()`, which a release could change.
- **Drop?** No, while customers sign in by token.

---

## C. Test and demo only

### C0. What the control token unlocks

All of this sits behind `X-E2E-Token` (`E2eFixtures/Model/Guard.php:32-53`: 404 without a configured token of at least 32 characters, 401 for a wrong one). `cli/setup:356` writes a token on every stack. So wherever `Shubo_E2eFixtures` is enabled, someone holding that token, or a leaked copy, can do the following. It is not limited to fixtures:
- `POST editor-entry-code` makes a visual-editor entry code for **the first active real admin who may edit**, for **any CMS page or block** (`Model/Control.php:260-276`, `:316-325`; README: "any page or block, not only fixtures"). With the storefront's editor, that means editing and, with that admin's rights, publishing the shop's content.
- `POST carts/delete` deletes **any guest's cart** by its masked ID, as well as a test customer's (`Model/CartLifecycle.php:63-81`).
- `POST test-editor` creates an admin user `e2e-editor` and its role (`Model/EditorAccess.php:102-132`).
- `PUT account-confirmation` makes **every new customer** confirm their address (`Plugin/ForcedAccountConfirmation.php:23-26`). `PUT order-cancellation` lets **every customer** cancel their orders (`Plugin/ForcedOrderCancellation.php:24-27`). `PUT cache-bridge/port` sends the bridge's deliveries to another port of the configured host (`Plugin/BridgeTargetPort.php:25-36`). These three lapse after ten minutes (`Model/TimedSwitch.php:19`, `Model/BridgePort.php:20`), and can be set again.
- `PUT graphql-fault` makes `products(search: "e2e-graphql-fault")` fail and has **no time limit** (`Model/GraphQlFault.php:22-34`).
- `POST catalog-rule-prices` invalidates the real catalogue-rule index (`Model/CatalogRulePrices.php:37`).
- The other routes change prices, stock and status, make customer tokens, place orders and send newsletters, for fixture products and `e2e-…@example.com` addresses only (README).

This is why F1 matters. Filed with it in #557.

### C1. `Shubo_E2eFixtures` (D-057; spec 10 section 2)

- Fixtures installed by `shubo:e2e-fixtures:install`: `E2E-` products, `e2e` categories, seven custom rewrites (two of them a deliberate loop), CMS pages and blocks, two customers, the coupon `E2E10`, board carts and fixture orders (`E2eFixtures/README.md`).
- 27 REST routes under `/V1/shubo-e2e/`, all `anonymous` to the ACL (`etc/webapi.xml`, 27 `anonymous` resources counted). Each checks `X-E2E-Token` against `shubo_e2efixtures/control/token`, and answers 404 when no token of at least 32 characters is configured (README). What they can do, including the routes that reach beyond fixtures, is in C0. Admin section "Browser-Test Fixtures" (Advanced tab) with ACL resource `Shubo_E2eFixtures::config` (`etc/adminhtml/system.xml:7-8`, `etc/acl.xml:9`).
- **Plugins** (four on core classes, one on our own bridge's config):
  - **after** `Magento\Customer\Model\AccountConfirmation::isConfirmationRequired`, every area (`etc/di.xml:15`)
  - **after** `Magento\OrderCancellation\Model\Config\Config::isOrderCancellationEnabledForStore`, every area (`:20`)
  - **after** `Magento\Quote\Api\ChangeQuoteControlInterface::isAllowed`, every area (`:25`)
  - **before** `Magento\CatalogGraphQl\Model\Resolver\Products::resolve`, graphql area (`etc/graphql/di.xml:5`)
  - **after** our own `Shubo\NextCache\Model\Config::targets`, every area (`etc/di.xml:10`)

  Each changes nothing unless a flag set by a control route is on (`FixtureOrderQuoteAccess`: an in-request marker). With the module enabled and no switch on, two of them (account confirmation, order cancellation) read a flag on core's path, and the bridge-port plugin reads one on our own config. That is a small cost, not a change of behaviour. The account-confirmation, order-cancellation and bridge-port flags lapse after ten minutes. The GraphQL fault does not (C0).
- **Runs on:** local and staging today, through `cli/setup:355-364`. `app/etc/config.php:377` enables it. See F1.
- **Upgrade risk:** medium. The plugins sit on core interfaces.
- **Drop?** It must never be enabled on a real shop. It is needed by the local-Magento browser tests.

### C2. `Shubo_DemoContent` (D-096)

The demo's home tree, slot blocks, terms page and text-page trees, and images copied under `pub/media/wysiwyg/storefront/demo/`. Installed by `shubo:demo-content:install` (`cli/setup:340-348`). No plugins or observers: its `etc/di.xml` registers only the console command. It remembers what it created in the flag `shubo_demo_content` and keeps editors' changes (`DemoContent/README.md`). Demo only. `config.php:372` enables it.

### C3. `Shubo_SampleCatalog` (D-044, D-047) — not read

From spec 08 (table in section 3, section 7) only: the demo shop's fashion catalogue, a private Composer package `shubo/module-sample-catalog` (`magento/composer.json:25`, `^0.3.2`), installed by `shubo:sample-catalog:install` (`cli/setup:326-338`). Spec 08 says it is "installed locally, on staging and on the demo's production; never on a real shop". `config.php:376` enables it. **Its `etc/` (any plugin, observer, table, cron job or config write) was not read in this session**, because `vendor/` is absent from a cloud checkout.

### C4. Demo and test configuration in `cli/setup`

- `shubo_headless/listing/attributes = material,fit` (`cli/setup:351`), the demo's card attributes. A shop sets its own.
- `shubo_e2efixtures/control/token` from `E2E_CONTROL_TOKEN` (`cli/setup:356`).

---

## Findings

**F1 — The test and demo modules have no off switch yet.** `app/etc/config.php:372,376,377` enables `Shubo_DemoContent`, `Shubo_SampleCatalog` and `Shubo_E2eFixtures`. `cli/setup` installs all three on every stack it builds (`:326-364`), with no `STACK` condition. Spec 08 section 3 says "the production deploy leaves the module disabled (it is enabled in the committed `app/etc/config.php`, so that deploy disables it)". There is no production deploy yet, and P7-1's roadmap text (`docs/ROADMAP.md:212`) does not name this step. A real shop set up with today's `cli/setup` would get test routes, plugins on core and demo content. The routes reach beyond fixtures (C0): an editor entry code for a real admin, any guest's cart, a new admin user, shop-wide switches. The routes would answer 404 without a token, but `cli/setup:356` writes one. This was read, not run. Filed as #557 so it is not lost. No change is proposed here beyond naming the step.

**F2 — Mail goes to Mailpit on every stack.** `cli/setup:306-309` sets SMTP to `mail:1025` unconditionally, on staging too (intended, `magento/README.md`, "Staging server": Mailpit is installed there). It does this on every run, with no `STACK` condition. A production deploy that runs `cli/setup`, as staging's deploy does, would therefore put the default-scope SMTP values back on Mailpit each time. A provider configured only at the default scope would be overwritten. One saved at website or store-view scope would still win there, if core's SMTP fields allow those scopes, which was not checked here. P7-1's "an SMTP provider" does not cover this, because it names no change to `cli/setup`. Filed with F1 in #557, whose wanted state includes "writes no … Mailpit SMTP settings".

**F3 — The sample catalogue was not audited.** See C3.

## For the owner to decide

Nothing above is proposed for change. The choices this audit puts in front of you:
1. Whether the **behaviour choices** in A2 (the 404 page answering `null`, the home page redirecting to `/`), A6 (hidden form fields) and A7 (moved menu items, removed columns) stay. They are product decisions, not necessities.
2. Whether the **safety plugins** A2 (loop guard), A3, A8 and A9 stay. Without them, known failures come back: a held worker, a save that never returns, an out-of-memory error, a cached fault.
3. How **F1** is closed: a `STACK`- or flag-driven `cli/setup` that leaves the test and demo modules off, or a separate shop setup. That is P7-1's design, and it waits for your go-ahead.
