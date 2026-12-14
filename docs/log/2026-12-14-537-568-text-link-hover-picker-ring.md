### 2026-12-14 — #537 and #568 One text-link hover, and the editor picker's focus ring

The owner's answer of 2026-12-14 to both proposals: "Recommended" (#537, #568).

**#537.** Every link that draws the boards' `wf-link` is now `textLinkVariants()`, with its 2 px hover line, its pointer and its focus ring: the cart drawer's "View cart" (both places), the empty cart's "Sign in", the listing's "Clear all" (`sm`, keeping its `leading-5`), the filter panel's "Show N more" / "Show fewer" (`sm`, on its disclosure trigger), the product blocks' "View all" (`text-sm`) and the link list's box links. The "not `textLinkVariants()`" comments are gone; the downloadable product's sample link keeps its own look and comment, as the proposal said. The primitive's comment and spec 07's "Text link" paragraph say every text link takes it. `tests/unit/__snapshots__/cms-unchanged.html` changes only in the class strings of "View all" and the "On this page" box's links (three each); the test's comment names that change.

Not done: no board draws a hover, so no board, reference, manifest or waiver changed, and no export was needed. The design system artifact's "States" were not edited in this change (the proposal said they would name the hover); that is the coordinator's or the owner's to decide.

**#568.** The editor picker's result row (`components/editor/fields/search-dialog.tsx`) has `outline-none focus-visible:focus-ring`, drawn 2 px inside the row (`focus-visible:-outline-offset-2`): the results list scrolls, so it clips a ring outside the row, as the review of #596 found. Nothing else changed. The compiled CSS (Tailwind 4.3.3) puts the inset offset after `focus-ring`, so it wins.

**Verified:** `corepack pnpm check:local --commit` in a cloud session (static checks and unit tests, all ok, after the snapshot update). The static render of each touched link is unchanged apart from classes that act only on hover, on disabled or as the pointer, so the design boards are expected to pass with no reference changed; that is CI's `design` job to confirm. The hover line and the picker's ring were not checked in a browser here (a cloud session has no Playwright browsers for this suite).
