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
- **The rewritten #296 test:** passes on the branch. It fails on `main`, which shows the placeholder (corrected below).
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
- `ensureStatic = "prefetch"` on the store layout is unchanged (rule 8), but `instant = false` turns `next build`'s static-shell check off for the two routes (rule 8's build half; see the correction);
- every page type keeps its static-shell test (rule 20).

**Correction (#603's review, 2026-12-14).** The first version of this entry, D-193, the pull request and table (c)/(c') on #553 said client navigations measured no different. That was wrong. The sampler read the previous page's heading from the router's hidden `<Activity>`. The test's sampler was fixed in 8854a31; the record is corrected here.
- **Client navigation with only the App Shell prefetched,** the destination held back 1.5 s, only what is visible counted (fixture origin, `next start`):
  - categories: `main` 4/4 placeholder at 38–54 ms; the branch 4/4 the old page for 1.66–1.69 s;
  - products, a card past the first row: `main` 4/4 placeholder at 32–49 ms; the branch 4/4 the old page for 1.59–1.61 s.
  - The fixed #296 test fails on `main` (`"none"` recorded) and passes on the branch.
- **What a shopper loses:** the placeholder that shows at once. Nothing else showed a pending navigation. The owner chose the progress line below.
- **Rule 8's build half:** `instant = false` turns `next build`'s static-shell check off for the two routes. Measured: with `await connection()` outside a boundary in the category layout, `next build` passed (230/230). `check:shell-tags` now fails a concrete category or product shell whose heading is not written in place. It failed on all 29 category shells of that build, and on 102 of `main`'s, where the frame is written out of place. It passes on the branch's build. Unit cases are in `tests/unit/shell-tags.test.ts`.
- **After `expire`** (a built product's is 1 h): the next full load waits for a fresh render on `main` too. Next.js 16.4 treats an expired entry as an on-demand revalidation and renders blocking, whatever the fallback. Measured with a product's stored files backdated 2 h: first byte 179–299 ms on `main`, 170–342 ms on the branch, against 82–87 ms fresh.
- **Stale text fixed:** spec 03's placeholder bullet, and the count page's comment.

**The navigation progress line (2026-12-14).** The owner approved it in words, with no board, after reading the correction ("Okay got it. lets try ur suggested approach and I will see how it goes"): D-193, spec 07 section 4.2.
- **Built (first version, replaced below):** `PendingLine` in `components/ui/link.tsx`, Next.js's `useLinkStatus`, drawn into `<body>` by each link. Its animations are in `tokens.css`: shown after 200 ms, grows while it waits, stands still at full width under reduced motion. The colour is `primary`, the brand colour; `accent` is the grey hover surface.
- **Where it shows:** a navigation by a link through the Link wrapper to a site path, in the page or in a drawer. Not the listing's filter, sort and page links (they go through the listing's router; the grid dims), `router.push`, back and forward, or hard navigations.
- **Verified** (fixture origin, local Chromium through an uncommitted config change):
  - `tests/e2e/navigation-pending.spec.ts`: 20/20 (4 cases × 5 runs, fresh server).
    - It does not show on a click whose page segments (the listing's and the count's) were prefetched.
    - On a held click it shows from 200 ms until the page commits, for a category and a product, and moves.
    - Under reduced motion it stands still at full width.
  - The whole fixture-origin suite: 320 passed.
  - `tests/unit/navigation-pending.test.tsx`: 3 cases at the time; 5 now.
  - The `next/link` mocks of nine unit test files gained `useLinkStatus`.
  - `check:local --commit` passed (1804 tests).
- **Bytes:** the Link wrapper's chunk is +147 gzipped (9,460 → 9,607). The stylesheet is about +128 gzipped (its rules stripped from the built stylesheet and recompressed). I first reported "about 280 bytes" for the whole change; that missed the duplicate below.
- **Found on the way:** a hover's full prefetch on a server that has not rendered the URL carries only the route's App Shell (#153), and the count's page segment can answer after the listing's. Either way the click waits and the line rightly shows; the test waits for both segments.

**The listing's controls built twice (design job, `/cart` 283.6 KB > 280).**
- **Cause:** taking the frame's placeholder out of the category layout dropped the layout's import of `FiltersSpace`. Turbopack then built the layout its own copy of the listing's controls: chunk `2kufnnyvxrdq3`, the same module ids as `3bgqv79j3qs6z` minus that one module, which went into a 772 B chunk of its own.
- **Cost:** a cold load downloaded about 6.2–6.3 KB more script on a category page and on any page whose links fully prefetch a category. The bundle stats list one copy per route, a different one for search.
- **Measured** (fixture-origin build, the design test's own method: script `encodedDataLength`, one cold load at 390 × 844; it reproduces CI's 283.6 exactly):
  - branch against `main` 4735da5: `/cart` 283.6 against 277.4; home 258.4 against 252.9; category 274.8 against 268.5;
  - with the fix: 277.5, 253.0 and 268.6.
- **Fix:** a commented import of `filters-space` in the layout (the coordinator's choice; the empty cart's links were left as they are).
- **Guard:** `check:bundles` now fails when the category, refine and search routes do not share one chunk for the controls. It fails the build without the import and passes `main`'s; 3 new unit cases.
- **Headroom and pages:** D-193. The 404 page is already over 280 KB on `main` (289.2) and is not budget-checked.

**The line in a closing drawer (#603's second review).** On a phone, the menu drawer closes on its link's click. The line was a child of that link, so it went with it about 20 ms after it appeared, the review measured. The cart drawer's links did the same.
- **Fix:** each link now only reports while `useLinkStatus` says it is pending, to `components/ui/navigation-pending.ts`. That module adds the one line to `<body>` and removes it. A link removed while pending leaves the line until the address changes (later also a new history state: the third review, below).
  - **First tried, then dropped:** a React component for the line in the store's layout and in the global not-found page. A layout that imports it gave its route its own copy of the Link wrapper's chunk: the 404 page went from 289.8 KB to 299.6 KB of script.
- **Limit:** a site path that answers with a download leaves the page where it is, and Next.js keeps the link pending for good. Measured: the line stayed past 6 s. It now stops after 15 s.
- **Docs:** the listing's filter, sort and page links never showed the line (they go through the listing's router), and the docs now say so. The stale `CategoryFramePlaceholder` names are fixed. The duplicate's cost is stated as measured.
- **Verified** (fixture origin, local Chromium through an uncommitted config change):
  - `navigation-pending.spec.ts`: 7 cases, each passing in 2 or 3 runs.
    - The two drawer cases are new, plus the download case (clock run forward).
    - With the fix undone (a removed link drops the line at once), both drawer cases fail.
  - The unit test has 4 cases.
  - The whole suite and the byte measurements are in the pull request.
- **Rule 14:** its example in spec 00 and in `storefront/CLAUDE.md`, a guarded path, now names the line's waiting link beside the scroll-settle listeners.

**The third review (#603).**
- **B1, a line left standing:** once its link was gone, the line waited only for the address to change. A navigation ending on the same address left it for its 15 s limit. Now a new history state also ends it: Next.js writes one when the page commits.
  - Two new browser tests: a removed link to the page it is on, whose navigation asks the server (test page `orphan-link.test`), and a drawer link whose request is redirected back to the page it is on.
  - Both fail with the address alone and pass with the fix.
  - The drawer tests now check that the link left the document.
  - A same-URL tap in the menu drawer sends no request: Next.js commits it from its cache within about 60 ms, while the drawer's closing still holds the link. Tested too.
- **B2, the refine view's shell:** a static-shell test now checks that a refine request is answered from a shell with the frame's heading and trail and the refine view's own part (its grid's placeholder; not the layout's fallback, which a request-time read in the page leaves).
  - It fails with `await connection()` in the category layout, and with it in the refine page; `next build` passed both.
- **N1:** the line is now removed after the commit's other effects (a microtask), so a second link starting in the same commit keeps it. Not tested: by reading React's effect order.
- **N2:** `pagehide` drops the line (unit test).
- **N3:** rule 14 now says "a client module (with `'use client'`, or one only such modules import)", in spec 00 and `storefront/CLAUDE.md`.
- **N4:** a browser test shows the line above the open menu drawer.
- **N6:** the line inside the product image's view transition is not checked. The morph runs only on a click whose prefetch had answered, and then Next.js reports no pending link, so no line.

**The fourth review (#603).**
- **`client-only`:** `components/ui/navigation-pending.ts` imports it, so the build fails if a server module imports the file (rule 14's client-module clause; Next.js's documented behaviour, not tried here). Vitest resolves it through an alias to Next.js's own copy (`vitest.config.mts`), as it has no browser condition.
- **The count slot cannot be checked from the response.** With `await connection()` before the hole in `@count/refine/page.tsx`, the test still passed: the resolved count ("50 products") was in the prelude, before the cut. The refine prelude is rendered for the request (its count is the URL's), so no assertion on it can see that read. No count assertion was added; D-193 says the slot is not covered.
- **The grid selector's second branch, explained and removed.** Sampled 80 refine responses: the grid never resolved before the cut. In one, the page's part finished after it, so the prelude held the layout's busy `<ul>` in its place, which is what full7's one failure saw. The branch `ul:not([aria-busy])` could not have matched that. Now the frame is checked on every response and the page's placeholder on one of up to three: the late case cannot be told apart from a read in the response (no page placeholder in the prelude, the layout's busy `<ul>` instead; 2 of 120 more samples). With `connection()` in the refine page, 60 of 60 sampled responses lacked it, so the test fails; a fault that spoiled only some responses would pass.
- **Stale text:** spec 07's line now "stays until Next.js records the navigation in the history"; the same-page drawer test's comment names the regression tests (the removed link and the redirect).

## Later

- **The 404 page** loads 289 KB of script at 390 px on `main` and on this branch, over the 280 KB of the budgeted pages. No budget check covers it.
- **A CI timeout, seen once:** `listing-canvas.spec.ts`'s facet test timed out once in CI on 45843bf (both tries) and passed on the job's re-run. Locally it passed every time, in two runs of the whole suite.
