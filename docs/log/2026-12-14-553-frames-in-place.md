### 2026-12-14 — #553 The category frame and the product section in place in the static shell

**Brief:** the coordinator's comment on #553, then the owner's "ok" to option 1 (recorded on #553, 2026-12-14). The coordinator split it: this pull request is option 1 ("Part of #553"). Building every category and product page in advance is the Magento-lane follow-up that closes #553, because it needs `entity_uid` in the `StorefrontUrls` document and a recording run.

**Done (D-193; specs 01 and 07):**
- **In place:** the category's frame (trail, header, CMS block, toolbar; `x-category/[uid]/layout.tsx`) and the product's section (`x-product/[urlKey]/page.tsx`) render with no Suspense boundary around them, so React writes them in place. Both routes export `instant = false`, which `next build` requires once `params` is read outside a boundary.
- **Removed:** `CategoryFramePlaceholder` and `ProductViewPlaceholder`, now unused, and their entries in the hole inventory.
- **Unchanged:** the request-time parts inside keep their own holes.
- **`tests/e2e/shell/first-paint.spec.ts`** (#564's, merged with both regions marked as failing until #553):
  - the marks are removed, and `/sale` is added (a block that leads with an image);
  - the first-paint assertion is now "shown within 150 ms of the first contentful paint", not "at or before it" (see "How it was verified").
- **`tests/e2e/category-refine.spec.ts`:** #296's "a click on another category commits from the route's App Shell" is replaced by "a click without a full prefetch keeps the page until the category is ready". The route is no longer an Instant Navigation route (D-193).

**How it was verified** (the fixture-origin build, in a cloud container with its Chromium 1243 headless shell through an uncommitted `playwright.config.ts` change; CI runs the pinned browser):
- **The whole fixture-origin suite:** 313 passed, 3 failed before these test changes.
  - The two first-paint prelude cases "failed" only as "expected to fail, but passed".
  - #296's `instant()` case failed on the branch and passed on `main`.
- **`first-paint.spec.ts`:** 30 of 30 runs (5 per case) passed on the branch.
  - The regions were shown 9–58 ms after the first contentful paint, at 400 kbit/s, where the header paints before the main column's bytes arrive.
  - On `main`'s code the spec fails: 326–368 ms after it, React's 300 ms reveal hold.
- **The rewritten #296 test:** passed 3 of 3 on the branch, and also on `main`. With the destination held back 1.5 s, neither showed a frame placeholder on a real client navigation. Only the testing lock's property differs.
- **`check:local --commit`:** passed (1793 tests).
- **Measurements** (#553's comments; Chromium, Lighthouse's mobile throttling through CDP, 5 runs; the prototype, whose render path this pull request keeps):
  - **Warm full load:** header, block and product section in the first paint 5/5 against 0/5. LCP on the mobile profile 1740–1788 ms against 2088–2144 ms.
  - **Cold, unlisted URL:** no placeholder in 22 of 22 first paints, against 20 of 22 on `main`.
  - **JavaScript off:** heading, header, block and product section visible, where `main` showed none of them.
  - **Shell:** about 50 KB smaller on category pages; shell tags and JavaScript unchanged.
- **Build time:** unchanged. The same 230 prerendered pages, generated in 8.9 s (`main`: 8.4–9.1 s) and compiled in 26.2 s (`main`: 22.0–25.2 s), on three workers in the container.
- **The editor's publish:** the block's cached read and its tags are untouched. `tests/e2e/magento/cms-live-content.spec.ts`, check 9 ("publishing the category's block refreshes the category page"), runs in the batch check. Not run here: no Magento.

**A URL not built in advance**, until the follow-up lands (on staging: 6 of 35 categories and 87 of 160 products, #553):
- Its first request after a deploy waits for its render, which is then stored for the next visitor. The shopper sees the previous page, on a full load the browser's own loading state, and then the whole page.
- How long: about Magento's read time, roughly 0.3–1 s on staging (its API, timed from the container, not measured on staging).
- Before, they saw the frame placeholder at once, and the content about the same moment later.

**#577 (PR #582):**
- The frame placeholder that moved the grid on a full load no longer exists: the frame is in place.
- The filtered refine route keeps its own boundary and its reserved chip row under this layout.
- The two branches overlap in one test file only (`hole-fallbacks.test.ts`, neighbouring lines).

**Rules checked by hand** (spec 00 section 4):
- no cached function, tag or session code touched (rules 1 to 4);
- no `loading.tsx` (rule 7);
- `ensureStatic = "prefetch"` on the store layout is unchanged (rule 8);
- every page type keeps its static-shell test (rule 20).
