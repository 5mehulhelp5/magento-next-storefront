# Shubo_HeadlessGraphQl

What the headless storefront needs from Magento's GraphQL that core lacks (spec 08, section 5). Phase 1 (P1-6): the `route` query's hop limit and its answers for the store's 404 and home CMS pages; the depth limit on linked products (#149). Phase 2 (P2-10): `storefrontUrls`. Phase 3 (#225, D-091): `listing_attributes` and `AggregationOption.swatch_data`. #234 (D-107): GraphQL answers with errors are not cached. Phase 5 (P5-5, D-136): the newsletter e-mails' links. Phase 6 (P6-5): `StoreConfig.storefront_address_fields`; (P6-7) `orderByCartId`; (P6-9) `CustomerOrder.payment_instructions`. A later phase adds `shipmentTrackingByHash`.

## `route` (and the deprecated `urlResolver`)

An around plugin on `Magento\UrlRewriteGraphQl\Model\Resolver\AbstractEntityUrl::resolve`, graphql area only (`etc/graphql/di.xml`).

- **Hop limit.** Core follows a chain of rewrites until the next one has the same target as the current one, so two custom rewrites pointing at each other never end: the request holds a PHP worker until `max_execution_time` (measured in P0-7). Core's walk is private, so `Model/RewriteChain.php` walks the chain first with the same lookups; past `RewriteChain::MAX_HOPS` (10) the plugin answers `graphql-no-such-entity` and logs a warning naming the URL. The storefront's proxy answers that with a 404. Cost: one or two indexed `url_rewrite` lookups per `route` call that reaches PHP.
- **The store's 404 page** (`web/default/cms_no_route`) answers `null` in `route`, so `/no-route` is not a CMS page at a second URL.
- **The store's home page** (`web/default/cms_home_page`), requested at any path but `/`, answers a redirect (its own code, or 301) with `relative_url` `""`, the site root. `route(url: "/")` is unchanged.

## Saving a custom rewrite

Core's `UrlRewrite::cleanEntitiesCache()` runs after a URL rewrite is saved or deleted and, for a custom rewrite, follows the redirect chain from its target without a limit: saving the second rewrite of a loop never returns (measured in P1-6, in `shubo:e2e-fixtures:install`). `Plugin/UrlRewriteCacheClean.php` (every area, `etc/di.xml`) checks that walk first. When the walk from the new or the former target exceeds `MAX_HOPS`, it skips core's cleaning and logs a warning, and cleans the entity the other walk ends on itself (a loop leads to no entity whose cache it could clean), with the same entity-to-tag map core's `UrlRewrite` uses (`etc/di.xml`).

Admin rule, still: custom rewrites target an entity path. A rewrite to a path without an entity is answered as core answers it (spec 02, section 6).

## Depth limit on linked products (#149)

`related_products`, `upsell_products` and `crosssell_products` may nest at most 2 levels deep along any path of a document (through fragments; other fields in between do not reset the count). Each level multiplies the products Magento loads by the number of links per product: 17 nested `related_products` exhausted PHP's 756 MB memory limit and answered PHP's fatal error, while staying under core's `queryDepth` of 20. A deeper document now answers a GraphQL validation error ("…may be nested 2 levels deep, but this query nests them N levels deep.") before anything runs.

`Model/LinkedProductDepth.php` is a webonyx validation rule; `Plugin/LinkedProductDepthLimit.php`, a before plugin on `Magento\Framework\GraphQl\Query\QueryProcessor::process` (graphql area), adds it on every request. Core's own limits (depth, complexity, aliases) go through `QueryComplexityLimiter`, which Magento applies only outside developer mode; this rule applies in every mode. The limit is the plugin's `maxDepth` argument in `etc/graphql/di.xml` (0 switches the rule off). The storefront's product page nests `related_products` and `upsell_products` one level (`ProductRails` in `storefront/lib/catalog/operations.ts`).

- A fragment is walked once and its own nesting reused wherever it is spread, so a short document that spreads fragments many times cannot make the check itself slow.
- A selection removed by a literal `@skip(if: true)` or `@include(if: false)` is not counted. A condition on a variable (`@include(if: $deep)`) still counts, because validation runs before variables are applied: write a document so that its deepest possible shape is within the limit.
- Only these three fields are counted. Other nested product lists (category products, configurable variants, bundle and grouped items) multiply products too and are not limited yet (#176).

## `orderByCartId(cart_id)` (P6-7)

The order placed from a cart, by the cart's masked ID, for a storefront that lost `placeOrder`'s answer (spec 06 section 5.2: the storefront never sends `placeOrder` again; it asks this instead). Read-only: no plugin, no preference (`Model/OrderByCart.php`, `Model/Resolver/OrderByCartId.php`).

- **Answer:** `{ status: PLACED, order: { number, token } }`: the order's number and its token for `guestOrderByToken` (core's `Magento\SalesGraphQl\Model\Resolver\Token`, as on `placeOrder`'s `orderV2`), and nothing else of the order, since a guest's masked cart ID is all it takes to ask; or `{ status: NOT_PLACED, order: null }` while the cart has no order. The cart's newest order (`sales_order.quote_id`, indexed).
- **Who may ask:** as core's cart queries, on a quote that may no longer be active (read from `quote` as stored, since core's cart loading refuses an inactive one): an unknown masked ID, or a quote of another store, answers core's "Could not find a cart with ID" (`graphql-no-such-entity`); a customer's quote answers only its signed-in customer (core's authorisation refusal otherwise); a guest's quote answers whoever holds its masked ID, as `cart` does before the order.
- **A guest's order** is answered only while it is younger than `shubo_headless/order_by_cart/guest_max_age` seconds (`etc/config.xml`, 86400): an older one answers as unknown, so an old leaked ID does not show an order for ever.
- Not cacheable (`@cache(cacheable: false)`): the storefront sends it by POST.

## `CustomerOrder.payment_instructions` (P6-9)

The payment instructions Magento stored on the order's payment when it was placed, for the storefront's confirmation page (spec 06 section 7): `additional_information['instructions']`, which core's `Magento\OfflinePayments\Observer\BeforeOrderPaymentSaveObserver` copies from the bank transfer or cash on delivery method's "Instructions" setting at placement. Trimmed plain text, or null when there are none (every other method, or the setting empty). Read-only (`Model/Resolver/PaymentInstructions.php`): it reads the order core's `customer.orders`, `guestOrder` and `guestOrderByToken` already loaded (`$value['model']`, as core's `Token` resolver does), so it adds no query and answers only who may already read the order. Core answers the method's title only (`payment_methods.name`).

## `storefrontUrls(type, after_id, page_size)`

The store's canonical product, category and CMS page URLs, one keyset page at a time, for the storefront's sitemap and warm-up (`etc/schema.graphqls`, `Model/Resolver/StorefrontUrls.php`, `Model/StorefrontUrlList.php`). Plain SQL on `url_rewrite`, no entity loads:

- **A URL** is a rewrite (`redirect_type = 0`) that Magento generated (`is_autogenerated = 1`) for a product, category or CMS page in the request's store, without a category path (no `catalog_url_rewrite_product_category` row). Redirects, custom rewrites and rewrites added by hand for an entity (second URLs, which the proxy redirects) are left out.
- **A product** is listed when the store's category-product index (`catalog_category_product_index_store<id>`) has its row under the store's root category: every enabled product of the website visible in the catalogue, in search or both. A saved product enters the list once that indexer has run.
- **A category** when it is active (the store's value, else the default) and under the store's root category.
- **A CMS page** when it is active and assigned to all stores or this one, with a published tree (`Shubo_Content`, P3-13, D-114), except the store's 404 page (`web/default/cms_no_route`). The home page (`web/default/cms_home_page`) is listed with or without a tree, with `is_home: true`; the storefront lists it as `/`.
- `id` is the rewrite's ID and the cursor: items are ordered by it, `last_id` is the page's last one, and `has_more` comes from reading one row more than `page_size`. `type` omitted means all three types. `page_size` must be 1–1000 and `after_id` not negative (`graphql-input` otherwise).
- `entity_uid` is the base64 of the entity ID (core's `Uid` encoder), `updated_at` the entity's update time as `YYYY-MM-DDTHH:MM:SSZ`.
- Not cacheable (`@cache(cacheable: false)`): the storefront sends it by POST and caches the result.

## `ProductInterface.listing_attributes` (D-091)

The attributes a product card shows, `[{ code, label, value }]`, for the storefront's listings (`etc/schema.graphqls`, `Model/Resolver/ListingAttributes.php`, `Model/ListingAttributes.php`).

- **Which:** the store-scoped config `shubo_headless/listing/attributes` (`etc/config.xml`, `etc/adminhtml/system.xml`: Stores > Configuration > Catalog > Headless Storefront), comma-separated codes in the card's order. Codes are trimmed and lower-cased; anything that is not an attribute code, a repeat or an unknown attribute is skipped; at most ten. Empty (the default): every product answers `[]`. `cli/setup` sets `material,fit` for the demo.
- **How:** a batch resolver collects the products of the whole answer and loads one product collection in the request's store with those attributes selected, never a product each (core's `custom_attributesV2` loads every product through the repository). `value` is the store's text: an option's label, a multi-select's labels joined by ", ", or the value; an attribute the product has no value for is left out. `label` is the attribute's store label.
- **Cache:** cacheable; it rides on the listing's own query and its product tags. A change of the config reaches cached answers when they expire or the cache is flushed.

## `AggregationOption.swatch_data` (D-091)

The swatch of a facet option, in core's `SwatchDataInterface` types: `ColorSwatchData` (a hex value), `ImageSwatchData` (the file and its thumbnail URL) or `TextSwatchData`; null for an option whose attribute is not a swatch attribute, for price ranges and categories, and for an option without a swatch.

- `Plugin/AggregationOptionAttribute.php`, an after plugin on core's `Aggregations` resolver (graphql area), copies each facet's `attribute_code` onto its options' arrays; nothing the schema exposes changes.
- `Model/Resolver/AggregationOptionSwatch.php`, a batch resolver, reads the swatches of every option of the answer with one `Swatches\Helper\Data::getSwatchesByOptionsId` query, for options of swatch attributes only.
- Core's own route, `products.filters { ... on SwatchLayerFilterItem { swatch_data } }`, is deprecated and answers "Internal server error" on 2.4.9 (`module-swatches-graph-ql/Plugin/Filters/DataProviderPlugin.php` reads a missing `filter_items` key).

## Answers with errors are not cached (#234, D-107)

`Plugin/UncacheableErrors.php`, an after plugin on `QueryProcessor::process` (graphql area): when the result has `errors[]`, it sets core's `CacheableQuery` validity to false. Core's `GraphQlCache` plugin then sends no-cache headers and no `X-Magento-Tags`, so Varnish passes the answer instead of keeping a passing fault ("Internal server error" beside partial data) until its tags are next purged. Every error counts, a `graphql-no-such-entity` one too. An answer without errors keeps whatever cacheability its fields gave it; the plugin never makes an answer cacheable. Spec 08, section 2.3.

## Tests

`cli/test unit` (`Test/Unit`: the chain walk, `Model/RewriteChainTest.php`, and the plugins, `Plugin/RouteResolverTest.php` and `Plugin/UrlRewriteCacheCleanTest.php`) and `cli/test integration` (`Test/Integration/RouteTest.php`: the `route` query through Magento's GraphQL controller, with a loop, a non-entity rewrite, `no-route`, `home` and `/`; `RewriteSaveTest.php`: saving a loop returns; `LinkedProductDepthTest.php`: 17 levels answer the error, 2 do not; `StorefrontUrlsTest.php`: which products, categories and CMS pages are listed, paging by one gives the same list, and the argument checks). The unit tests also cover the depth rule (`Test/Unit/Model/LinkedProductDepthTest.php`) and its plugin, and `storefrontUrls`' paging and output (`Test/Unit/Model/Resolver/StorefrontUrlsTest.php`). For D-091: `Test/Unit/Model/ListingAttributesTest.php` (reading the config list) and `Test/Unit/Plugin/AggregationOptionAttributeTest.php`; `Test/Integration/ListingAttributesTest.php` (a select and a multi-select on three products, the order, a product without values, an empty list) and `Test/Integration/AggregationOptionSwatchTest.php` (core's visual swatch fixture: colours for its options, null for a price range, another attribute and an option without its attribute). For #234: `Test/Unit/Plugin/UncacheableErrorsTest.php` and `Test/Integration/UncacheableErrorsTest.php` (a GET through the GraphQL controller: `storeConfig` alone is cacheable with its tags; beside a missing CMS block, the same field's tags are there but the answer is not cacheable). The browser test `storefront/tests/e2e/magento/graphql-errors-cache.spec.ts` checks it through Varnish.

## The newsletter e-mails' links (P5-5, D-136)

`confirmNewsletterSubscription(input: { id, code })` and `unsubscribeNewsletterByCode(input: { id, code })`, each answering `{ status: SubscriptionStatusesEnum! }` (`etc/schema.graphqls`, `Model/Resolver/ConfirmNewsletterSubscription.php`, `Model/Resolver/UnsubscribeNewsletterByCode.php`, `Model/NewsletterLink.php`). Core GraphQL has no way to act on the links in Magento's newsletter e-mails, `newsletter/subscriber/confirm/id/<id>/code/<code>/` and `newsletter/subscriber/unsubscribe/id/<id>/code/<code>/`, which `Newsletter\Helper\Data` builds on the store's link URL, so the storefront's routes call these.

- **The checks:** the subscriber is loaded by its ID; an unknown one, one without a code, a code that differs (`hash_equals`, where core's model compares with `==`), a code longer than 64 characters and a subscriber whose store is not in the request's website are all refused with the same `graphql-input` error, "This newsletter link is not valid.", so an answer does not tell whether a subscriber exists.
- **Confirm** acts only on a subscription that waits for its confirmation (`NOT_ACTIVE`): core's `Subscriber::confirm()` makes it `SUBSCRIBED` and Magento sends its success e-mail. An already confirmed one answers `SUBSCRIBED` unchanged, with no second e-mail. A subscriber who has unsubscribed since, or whose account waits for its own confirmation (`UNCONFIRMED`), is refused, where core's Luma controller would subscribe them again.
- **Unsubscribe** calls core's `unsubscribe()`, which sends Magento's unsubscription e-mail when the status changes; opened again it answers `UNSUBSCRIBED`.
- No sign-in and no bot check: the 32 random characters of the code are the proof, as in core. Mutations are not cached.

Tests: `Test/Unit/Model/NewsletterLinkTest.php`, `Test/Unit/Model/Resolver/NewsletterByCodeTest.php`, and `Test/Integration/NewsletterLinksTest.php` (through the GraphQL controller, with the link format Magento builds).

## `storeConfig { storefront_address_fields { company vat_id } }`

Whether the address form shows and requires the company and the VAT number (spec 06 section 3; P6-5): `HIDDEN`, `OPTIONAL` or `REQUIRED`, read from the store's own settings, `customer/address/company_show` (empty, `opt`, `req`) and `customer/create_account/vat_frontend_visibility` (shown or not; never required). Core GraphQL exposes neither: `attributesForm` lists both attributes whatever the settings say. `Model/AddressFields.php` only reads the configuration; no plugin, preference or setting is involved, and Magento's own behaviour is unchanged. Part of `storeConfig`, so it is cached and cleaned with the store's configuration.
