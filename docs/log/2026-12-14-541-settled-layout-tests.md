### 2026-12-14 — #541 and #564 Tests that read the page before it settles

Every number here was measured in a cloud session against the fixture origin: `test:e2e --origin=fixtures --reuse-build` on one build of `eef1a1b`, with the session's preinstalled Chromium (158 build) and CI's placeholder `SESSION_SEAL_SECRET` and `REDIS_URL` (the local kv).

**#541, `editor-placement.spec.ts:66`, "a block with a missing reference keeps its place on a page's canvas": a test bug, fixed.** Before the fix: 0 failures in 30 runs unthrottled, 0 in 50 with Chromium's CPU throttled 4× over CDP, 3 in 50 at 6× (two workers). Each failure read CI's exact numbers: the canvas frame's right edge at 1126 px, the wrapper's at 1133.296875 px. Temporary logging showed the cause:
- The wrapper was measured at rest: 1133.296875 px in every run.
- The frame was not. Puck draws the page in a 1280 px iframe and scales it to fit its frame. When the test read the box, the field panel was still at Puck's default 290 px in 37 of 40 throttled runs (grid columns `68px 0px 1082px 290px`, frame 1034 px, `scale(0.8078125)`, so a right edge at 92 + 1034 = 1126 px).
- Puck applies the editor's 256 px (`SIDEBAR_WIDTH`, as the inline `--puck-user-sidebar-right-width`) from `useSidebarResize`'s effect, after the workspace says it is ready. The frame then widens to 1068 px and Puck's ResizeObserver sets the zoom again, to 0.834375. One run read an intermediate 1143 px.
- The test's two `boundingBox()` calls read the frame before that and the wrapper after.

Fonts, scrollbars and a transition were not involved: fonts were `loaded`, the canvas root had no transition and no animation, and the outer page had no scrollbar. A first attempt that waited only for the zoom to fit the frame still failed 8 of 100 at 6×, because the zoom fitted the still-narrow frame. The fix is in `openAcceptance` (`tests/e2e/support/editor.ts`), so every spec that opens the acceptance tree waits the same way: `canvasAtRest` waits for Puck to apply the field panel's width, then for the scaled canvas to be as wide as its frame. After the fix: 100 of 100 at 6× on two workers, every one measuring 1160 against 1133.3; 60 of 60 on four workers; the four specs that call `openAcceptance` pass. Running the placement spec's first test with `--repeat-each` on four workers fails its save ("Not saved"): its copies save the same fixture page 9210 at once. With one worker it passed 10 of 10. That is a property of repeating it, not of this change. The editor sees the same panel jump on load (290 to 256 px, the canvas zooming again): filed as #573.

**#564, the static-shell tests count content written out of place as shown: a new test, `tests/e2e/shell/first-paint.spec.ts`, marked as failing on #553.** The existing shell tests are unchanged. For the category `/e2e` (header and CMS block) and the product `/e2e-virtual` (section and content block), two tests each:
1. **The prelude as served, without JavaScript:** neither helper moves segments. Neither region is visible, on every run.
2. **Shown at or before the first contentful paint:** each region's first moment in the document under no `[hidden]` (a MutationObserver), against Paint Timing's first contentful paint.

The first-paint profile went through three trials:
- **Lighthouse's mobile throttling, as #553 measured it:** the product's reveal sometimes joined React's first batch. It came in time in 2 of 20 runs on three workers, at 1702 ms against a first paint at 1820 ms, because the inline scripts wait for the stylesheets and then run in one burst. The category's did in 2 of 15 runs on four workers.
- **400 kbit/s with 100 ms latency, stylesheets and scripts cached first:** the bytes decide the race. 15 runs a page on four workers: `/e2e` first paint 160–224 ms, header and block shown 496–550 ms; `/e2e-virtual` 172–232 ms and 506–546 ms. That is the 300 ms hold every time.
- **The adopted profile:** the slow connection with the stylesheets and scripts cached.

Each test is marked `test.fail` with those numbers right before its one assertion, so a broken setup still fails the run. With the mark taken off, each failed at that assertion. A temporary control on the home page (its hero is inline) was shown in the first paint. The four tests failed as expected 120 of 120 times (30 repeats each, four workers).

**How it was verified:** the browser runs above against the fixture origin; the whole fixture-origin suite on two workers, as CI runs it: 300 passed; and `check:local --commit` (the static checks and 1772 unit tests) in the cloud session. CI's `browser` job runs both specs on the pull request.
