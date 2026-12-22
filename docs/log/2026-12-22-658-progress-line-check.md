### 2026-12-22 — #658 The progress line's browser tests say what they saw, and read their bounds from the page's frames

Part of #658. Tests only: `storefront/tests/e2e/navigation-pending.spec.ts`.

**The early frame stays unexplained.** In a batch check the test "a menu drawer link whose page redirects back to the one it is on" once saw the progress line before its 200 ms, and the log kept no values. It did not happen again in about 750 click cycles (about 270 in a cloud session, 474 on a CI runner; all on the recordings, none against a real Magento). The numbers are on the issue. What the check accepts is unchanged; when it fails it now prints the first early frame and the frame before it on one line, with the line's animations (name, start time, current time, state), so that `check:local`'s last lines hold them.

**A gap found: a hover on a category page does not prefetch another category's layout.** Once a category page has settled, hovering a link to another category requests the page and count segments and never the layout segment (`x-category/$d$uid`), so the click waits for the server's answer. Measured on the recordings with the navigation's request held: from a category to its parent, 54 of 54 hovers without the layout in one run and 5 of 5 clicks waiting in another; from a product to a category and from a category to a product, every click committed at once (10 of 10 each). The page is right either way: the cost is one wait for the server, with the line shown when it passes 200 ms. The cause inside Next.js's prefetching is not known (the category layout reads its parameters outside a boundary, D-193, which may matter). Not fixed here: filed as #660. The test "a category's prefetched link to another category does not wait for the server (#660)" is marked `test.fail()`, so it turns red the day the gap is closed.

**Changed checks**

- *The line shows soon enough.* `at < 400` measured wall-clock time from the click. With four CPU loops beside three workers it failed 7 of 40 runs (401 to 501 ms) on a line that was right: the browser drew its frames late. `expectPrompt` replaces it in both places it was used (six tests): the line starts to wait within 12 frames of the click (200 ms at 60 frames a second, the slack the old bound had), shows within 24, and no recorded frame hides it once its animation has waited its 200 ms and the 1 ms of its appearance.
- *"A click whose page was prefetched shows no line"* failed in a Magento check (run 50947239535). It hovered the parent's link on a category page while the page was loading, so the layout came or not by a race, and it did not look. It now starts from a product, waits for the layout and both page segments to arrive in full, and holds the server's answer to the click to the end, so a page that commits did not wait for the server.
- *That test, and "the menu drawer's link to the page it is on"* (which now also checks that the click asks the server for nothing), accepted no line at all. A slow browser commits such a page late, and the line is then right to show. They now fail on a line before its 200 ms or after the frame that commits the page.

Not covered any more: a page that draws no frame for more than 200 ms after a click, and a page that needs no server and still commits late. The tests cannot tell either from a busy machine.

**Verified** in a cloud session, on the fixture origin (`test:e2e --origin=fixtures`, the preinstalled Chromium 158, not the pinned one), not against a real Magento:

- the whole file: 12 passed, the #660 test as its expected failure;
- the #660 test: fails as expected 30 of 30 under load (waiting only for an idle network, 3 of 20 passed there unexpectedly, so it also waits for the link's own first prefetch); started from a product, where the prefetch is complete, it is reported as an unexpected pass;
- under the load that gave the 7 failures (three workers, four CPU loops): the redirect test 40 of 40, the two "no line" tests 30 of 30 each;
- the prefetched click with the CPU slowed 4, 8 and 14 times: passes with the line shown; without the hover: fails;
- the line delayed to 400 ms in `tokens.css`, and the line added to the page 250 ms late: the six tests with the bound fail;
- the delay shortened to 100 ms: the check for an early line fails and prints the two frames;
- the line left on the page 300 ms after the commit: both "no line" tests fail.

The changes to the app were temporary and are not in the pull request.
