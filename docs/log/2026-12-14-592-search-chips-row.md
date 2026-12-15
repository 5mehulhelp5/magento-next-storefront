### 2026-12-14 — #592 The filter chips' row kept free on a filtered search page

The follow-up of #577 (D-188) for search, given by the coordinator. It is the same mechanism: the search page's placeholder (`search/x-query/[query]/page.tsx`) was a plain `ListingGridPlaceholder`, so a filtered search's chips moved the grid 52 px when the results arrived.

**What was built:**
- **The search page's fallback** is now `RefineGridPlaceholder`, keeping #570's `footerWaits`.
- **`kept`:** `RefineGridPlaceholder`, `FiltersSpace` and `hasFilterParams` take a list of the listing's own parameters, which are no filters. The search passes its query, `q` (`QUERY_PARAM`); without it every search would reserve a row.
- **Docs:** D-188's known limits and spec 03 section 3.2.

**Measured** on the fixture origin with two new cases in `tests/e2e/late-slots.spec.ts`, 5 runs each, phone 390×844 and desktop 1440×900. The test replays the served document one React reveal at a time and checks every state from the search frame's reveal on.

| Case | Code on `main` | After |
|---|---|---|
| `/search?q=paging&color=4` | failed 10 of 10: the grid at 354 px (phone) / 364 px (desktop) in reveal steps 3–4, then 406 / 416 px with the chips | passed 10 of 10 |
| `/search?q=paging&p=2` (no chips) | passed 10 of 10 | passed 10 of 10 (no row) |

**Not a client-navigation case:**
- Within one search, a filter click keeps the results on screen, dimmed: an unfiltered and a filtered search are one page segment, so the page's placeholder shows only on a full load.
- A test of the reserved row on a filter click (as `category-refine.spec.ts` has for a category's first filter) was written and dropped: the placeholder never shows there.
- The chips then arrive after the shopper's click, which the layout-shift measure does not count (`hadRecentInput`).

**Not covered:** the query layout's `SearchFramePlaceholder` on a full load, before the frame is revealed, has no row, as a category's frame placeholder has none (#553).

**Verified:**
- The two cases above.
- A unit case for `kept` in `listing-url.test.ts`.
- The whole fixture-origin suite: 330 passed on two workers.
- `check:local --commit`: 1801 unit tests.
- Not run: local Magento, a deployed preview, the design boards (CI's `design` job). Loaded pages are unchanged.
