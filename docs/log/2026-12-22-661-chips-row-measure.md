### 2026-12-22 — #661 The chips' row test measures the grid that is shown

**Cause.** "a filter from the default view reserves the chips' row in its placeholder" (`category-refine.spec.ts`) found the loaded grid in one step and measured it in the next. A grid that React replaces or hides in between measures 0 px, so the test read "346 px held, 0 px loaded". The page was right.

**Changed.** The test asks "is this grid in the document and shown?" and measures it in the same call in the page, and asks again only while the answer is no. The placeholder's grid is measured the same way (the review of #666). The first shown grid's top is compared once, with the same 1 px bound. The bound itself is not polled: a grid that loads in the wrong place and then moves would pass a polled one.

**Verified** (fixture origin, `next start`, a cloud session). With the grid replaced, or hidden for 150 ms, just before it is measured: the old measure gives 0 px, the numbers of the CI failure; the new one 346 px, asked twice. With the grid moved down 52 px: both give 398 px, so the test still fails. The test itself: 30 of 30, three workers. The whole file: 9 passed. Those replacements were made by a throwaway spec; the failure was not reproduced on its own, and which of React's steps replaced the grid in CI is not known.
