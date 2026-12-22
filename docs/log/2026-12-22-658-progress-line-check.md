### 2026-12-22 — #658 The progress line's browser test says what it saw, and reads its bound from the page's frames

Part of #658. Tests only: `storefront/tests/e2e/navigation-pending.spec.ts`.

**The early frame stays unexplained.** In a batch check the test "a menu drawer link whose page redirects back to the one it is on" once saw the progress line before its 200 ms, and the log kept no values. It did not happen again in about 750 click cycles (about 270 in a cloud session, 474 on a CI runner; all on the recordings, none against a real Magento). The numbers are on the issue. So the check is unchanged, and when it fails it now prints the first early frame and the frame before it on one line, with the line's animations (name, start time, current time, state), so that `check:local`'s last lines hold them.

**Changed check: the line shows soon enough.** `at < 400` measured wall-clock time from the click. With four CPU loops beside three workers it failed 7 of 40 runs (401 to 501 ms) on a line that was right: the browser drew its frames late. `expectPrompt` replaces it in both places it was used (six tests), read from the page's own frames and the line's own animation clock:

- the line starts to wait within 12 frames of the click (200 ms at 60 frames a second, the slack the old bound had);
- no recorded frame hides the line once its animation has waited its 200 ms and the 1 ms of its appearance.

Not covered any more: a page that draws no frame at all for more than 200 ms after the click, which the old bound could not tell from a busy machine.

**Verified** in a cloud session, on the fixture origin (`test:e2e --origin=fixtures`, the preinstalled Chromium 158, not the pinned one), not against a real Magento:

- the whole file: 11 passed;
- the redirect test under the load that gave the 7 failures (`--repeat-each=40 --workers=3`, four CPU loops): 40 of 40 passed;
- the line delayed to 400 ms in `tokens.css`: the six tests with the bound fail ("the line hidden after its delay");
- the line added to the page 250 ms late in `navigation-pending.ts`: the same six fail ("frames until the line starts to wait", 15 or 16 for at most 12);
- the delay shortened to 100 ms: the check for an early line fails and prints the two frames.

The three changes to the app were temporary and are not in the pull request.
