### 2026-12-15 — #616 A browser's guest-wishlist merges run one at a time

**What was wrong.** `mergeGuestWishlistNow` (`lib/wishlist/browser.ts`) had no guard against a merge already running. Each product-page wishlist store, the wishlist page and the sign-in call it, and the guest list is emptied only once the merge action has answered (up to 3 s). So two calls that overlapped would both send `mergeGuestWishlist`. That action reads Magento's list and then adds what is missing, so both would add the same products, and Magento raises the quantity of a product added twice (spec 05, section 5). Found by the review of #615. Not reproduced on a normal load: 40 signed-in product-page loads with a guest list on the fixture origin each sent one merge (#616 has the measurement).

**What was done.**
- **The fix:** each merge now runs under the Web Locks API (`navigator.locks.request("sf_wishlist_merge", …)`) and reads the guest list when its turn comes. A second merge waits for the first, finds what it took gone, and sends nothing, in this tab or another. A browser without the Web Locks API merges as before.
- **From the pull request's review:** a lock the browser refuses (an opaque origin, a document no longer active) falls back to the unlocked merge, so a sign-in still navigates. A merge that gave up its 3 s wait while queued behind another leaves the queue and sends nothing later. The lock stays held until the merge's answer arrives, however long that takes: releasing it earlier would let the next merge send the same products again. A merge that stalls therefore makes each later merge give up after 3 s with the list kept, as a failure does.
- **No module state:** a module-level "merge in flight" variable would need rule 14's allowed list changed, and that list lives in a guarded file.
- **The rest of the behaviour is unchanged:** the 3 s wait, the list emptied only of what was sent, and a refused list dropped.
- **Spec 05**, section 5 (a guest's wishlist), says so.

**How it was verified.**
- **Unit tests** (`tests/unit/wishlist-browser.test.ts`):
  - "sends the list once when a second merge starts while the first runs" starts two merges against a stand-in lock manager that grants one lock at a time. It expects one `mergeGuestWishlist` call. It fails without the fix (two calls) and passes with it.
  - "sends nothing later for a merge that gave up waiting for the one before" and "merges when the Web Locks API refuses the lock" cover the review's two cases; each fails without its change.
  - "merges without the Web Locks API, as before" covers the fallback.
  - The file's other 14 tests pass with the fix and without it.
- `check:local --commit` passes.
- Not run in a browser: the fixture-origin wishlist test runs in CI's `browser` job.
