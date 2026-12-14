### 2026-12-14 — #611 The wishlist merge test no longer depends on how many times the page reads the wishlist

**What was wrong.** `tests/e2e/fixture-origin/wishlist.spec.ts`, "a guest's list is merged once the visitor is signed in", failed in CI once on #610 (job 152080109606). It saw no `AddProductsToWishlist` where it expected one. Run alone on a fresh fixture origin, it failed every time.

**The cause, traced.** The test injected `CustomerWishlistEntries` answers in a fixed order: two answers of `[SIMPLE]` (the heart's read and the merge's read), then three of `[SIMPLE, CONFIG]` (the reads after the merge). The fixture origin answers injections first in, first out, so any extra read before the merge shifted every answer by one. The merge's own read then got `[SIMPLE, CONFIG]`, found nothing to add, emptied the guest list and sent no add: exactly what CI saw.

Logged at the fixture origin and in the browser (temporary logging, not committed), the extra reads come from the product page mounting its wishlist store more than once:
- **The guest's page** mounted another store about 785 ms after it loaded, after the test had seen the first heart enabled and set the session cookie. That store's read ran signed in and spent the first `[SIMPLE]`.
- **The page after the reload** logged React's hydration error #418 and rendered the provider again (two stores created, one mounted).

The second hypothesis in #611 (the count read before the add arrives) is ruled out by the code: `mergeGuestWishlistNow` empties the guest list only after the merge action has answered, so by the time the test sees an empty list the add has been sent. Production is not affected: against real Magento an extra read returns the same list, and the merge reads Magento's current state.

**The fix (the test only).**
- **No guest page left behind:** the guest's page is closed before the session cookie is set, and the signed-in visit is a new page, so no guest-page store can read as the customer.
- **Answers that don't depend on the number of reads:** `CustomerWishlistEntries` answers `[SIMPLE]` for every read (up to 20, taken back after the test).
- **The same assertions:** exactly one `AddProductsToWishlist`, carrying E2E-CONFIG alone; the guest list emptied; E2E-SIMPLE's heart pressed. Nothing skipped, retried or loosened.

**How it was verified.** On the fixture origin (`test:e2e --origin=fixtures --reuse-build`, Chromium), each run a separate process with a fresh origin, the test alone (`-g "guest's list is merged"`). Repeating within one run is no use here: the origin's request counts carry over between repeats.
- The original test: 20 runs, 3 failed, each with the CI failure's assertion (`AddProductsToWishlist` 0 where 1 was expected); 17 passed.
- The fixed test: 100 runs, 100 passed.
- The whole `wishlist.spec.ts`, and the full fixture-origin suite: `wishlist.spec.ts` 5 runs, 5 of 5 tests passing each time; the full fixture-origin suite once, 330 passed.
- `check:local --commit` passes.

**Later** (not filed: outside v1, `docs/V1.md`):
- The product page logs React's hydration error #418 on the fixture origin, and the wishlist provider then renders again with a new store, which costs one more wishlist read for a signed-in customer.
- The store's "one store for the page's life" (`components/wishlist/wishlist-product.tsx`) does not hold across such a re-render.
