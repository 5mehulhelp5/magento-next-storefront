### 2026-12-14 — #563 Product JSON-LD availability from the stock entry

**What.** The product page's `Product` JSON-LD took `availability` from the product content document (`catalog` profile: refreshed after 1 h, served up to its 7-day expiry on a quiet page), while the stock badge reads `getProductStock` (`stock` profile, never more than 2 min old). Without a webhook, crawlers could read `InStock` beside "Sold out" for an hour or more. A grouped child's or bundle selection's stock save never reached that document at all. The evidence is on the issue (comment of 2026-12-14). Now `productJsonLd` takes the stock entry's `inStock` (none on a failed stock read). `ProductStructuredData` keeps the `BreadcrumbList` and the `og:type` / `product:price:*` tags in the static shell. It renders the `Product` script in its own request-time hole (Suspense, no fallback), which reads `getProductStock` and takes the shell's price as a prop. No GraphQL document, cache profile or `'use cache'` function changed, and nothing a shopper sees changed. D-186. Spec 03 section 6 and spec 01's profile table say so.

**Verified.**
- Unit: `tests/unit/seo.test.ts`. Availability follows the stock entry, not the document's `stockStatus`. With no stock there is no availability, and the data stays valid.
- `corepack pnpm check:local --commit`: all steps ok, 1763 unit tests passed.
- Browser, fixture origin, in this cloud session: `test:e2e --origin=fixtures tests/e2e/metadata.spec.ts tests/e2e/stock.spec.ts`, 10 passed.
  - `metadata.spec.ts`: the product shell has only the `BreadcrumbList`. The whole document's `Product` availability and price equal the buy box and the shown price for `/e2e-simple`, `/e2e-soldout` and `/e2e-config`.
  - `stock.spec.ts`: after the injected sold-out stock answer (no webhook), the JSON-LD turns `OutOfStock` with the badge.
  - The run used the container's Chromium 1243 linked in place of Playwright's 1255, with CI's placeholder `SESSION_SEAL_SECRET` and the local kv as `REDIS_URL`. CI's run is the one that counts.
- After review: one cold request for `/e2e-soldout`, run alone, sent exactly one `ProductStock` request to the fixture origin (count 0, then 1). So the hole's stock read joins the stock box's and is not a second Magento call. `metadata.spec.ts` keeps this as a test, `fixture-origin` only, asserting at most one more.
- That build's `check:shell-tags`: the product page has 75 shells, at most 34 tags. This equals `main`'s CI browser job of 2026-12-14 (run 49185816238), so the shell's tags are unchanged.
- Not run: the `magento` project against local Magento (none in a cloud session).
