### 2026-12-16 — #553 The warm-up lists every category and product

The category and product routes are blocking since D-193 (#603), so a page not built in advance makes its first visitor after a deploy wait for its render. The warm-up (`generateStaticParams`, spec 01 section 6) now lists:

- the menu's categories and the products of their first rows first, as before;
- then every other category and product of the store, from the store's own list (`storefrontUrls`), at most 500 categories and 2000 products (`WARM_UP_LIMITS`).

Its own document, `WarmUpUrls`, reads each category's `entity_uid` and the store's `product_url_suffix`, which a product's path carries after its URL key (`productUrlKey`). A store whose list cannot be read falls back to the menu and its first rows. Each candidate is still listed only once the reads its shell needs have answered, as before. No Magento change: `storefrontUrls` is `Shubo_HeadlessGraphQl`'s existing field.

**Verified:**
- Unit tests: `tests/unit/warm-up.test.ts` (`productUrlKey`, `firstThenRest`) and `tests/unit/warm-up-lists.test.ts` (the lists with the cached reads mocked: menu first, the store's others after, only those outside the menu read again, the fallback naming the store; it fails with the store's list dropped). `check:local --commit`.
- Not measured: a build at the bounds (D-198). Staging's catalogue is 35 categories and 161 products (2026-12-16); the staging release after the merge is that build.
- The recordings come from the recording run (`magento-record.yml`) and the local-Magento checks from the Magento check (`magento-pr-check.yml`); the pull request links both.
