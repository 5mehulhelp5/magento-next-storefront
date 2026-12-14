### 2026-12-14 — #585 The category chips on the 404 page and under search's empty states, in place

Given by the coordinator from v1's Bugs line, in the same family as #577 and #592.

**The cause:** on the 404 page and under search's prompt and "no results", the menu's top categories were awaited inside a `Hole` that React writes out of place.
- Its placeholder is four chips of placeholder text (`TopCategoryLinks categories={null}`), one row.
- On a 390 px phone the real names wrap to a second row, so the footer moved down 40 px when they arrived.
- Placeholder chips cannot fix it alone: their labels do not wrap as the names do.

**The fix** is the one the audit (research 19, section 6.4) and #571 used for the footer's category column: the chips are rendered in place from a read that never rejects.
- `readInlineNavigation` moved from `components/shell/shop-frame.tsx` to `components/shell/inline-navigation.ts`, so the footer, the 404 view and the search's empty state share it.
- When that read fails, the chips fall back to their hole over `getNavigation`, as before.
- The markup is unchanged, so the loaded pages look as they did.
- After a failed read, search's fallback placeholder still carries D-189's footer-wait. The 404 page's (`TopCategoryLinks categories={null}`) never had it, so there a failed read still moves the footer when the names arrive and wrap. Not changed here: D-189 names the placeholders the owner approved it for, and the 404 page is not one of them.
- Spec 03 says so.

**Measured** on the fixture origin with three new cases in `tests/e2e/late-slots.spec.ts` (which gained a `status` for the 404 page), 5 runs each. The test replays the served document one React reveal at a time and compares the footer's top in each state with the loaded page's.

| Case | Code on `main`, phone 390×844 | After, phone | Desktop 1440×900, both |
|---|---|---|---|
| `/e2e-no-such-page` (404) | failed 5 of 5: footer at 464 px, then 504 px | passed 5 of 5 | passed |
| `/search` (prompt) | failed 5 of 5: 546 → 586 px | passed 5 of 5 | passed |
| `/search?q=qqzzxx` (no results) | failed 4 of 5: 574 → 614 px | passed 5 of 5 | passed |

The fifth no-results run on `main`'s code stopped earlier, in the test's own parser of the served document ("static shell: segment S:0 is not where React writes it"). It did not recur in the 30 runs after the fix or in the full suite. If it shows up in CI, it is the harness (`revealSteps`), not the page.

The issue's CLS figures (0.036 on the phone profile) were not measured again here. The test measures the footer's position, and it no longer moves.

**Verified:**
- The whole fixture-origin suite: 336 passed on two workers.
- `check:local --commit`: 1804 unit tests.
- Not run: local Magento, a deployed preview, the design boards (CI's `design` job).
