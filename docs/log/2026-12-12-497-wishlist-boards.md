### 2026-12-12 — #497 The wishlist boards active and the Product boards' buy box enforced

#59 (pull request #495) left the boards `Account-wishlist` and `Account-wishlist-empty-mobile` pending, with their regions and account states written but no region references, and the Product boards' `buy-box` region expected-fail on #497, because its committed reference was the whole box, exported before the region's 93 px crop. `design/manifest.ts` now makes both boards active and the buy box enforced (on the phone boards too); `tests/unit/design-harness.test.ts` lists the two boards among the active ones. The virtual type board's buy box stays expected-fail on #68.

The references came from the design-export workflow (D-170), its first real run, dispatched once for the pages `account` and `product` (`boards` takes one page only, so both pages went in one run).

**How it was verified:** `check:local --commit` (static checks and unit tests) in this cloud session. The boards themselves: CI's `design` job on pull request #511, on the workflow's references; a cloud session has no Docker browser, so nothing was rendered here.
