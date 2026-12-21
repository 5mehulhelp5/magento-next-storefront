### 2026-12-21 — #643, #646 The progress line's flaky tests measure the line, not the machine

Found: the line is not at fault; `tests/e2e/navigation-pending.spec.ts` was. Measured in 60 runs of its two reported tests with the CPU overloaded:

- **#643 (192 ms against 195).** The 200 ms is an animation's delay, which runs on the document's clock. That clock was 7 to 86 ms behind `performance.now()` at the click, so the recorder could read less than 200 (198 at the lowest here) while the line had waited its 200 ms on its own clock in every run.
- **#646 (2565 ms against 2100).** The line's last frame was the one in which Next.js recorded the navigation in the history, in all 60 runs. The fixed limit measured how long the server took after the hold. The 2565 ms itself was not reproduced (1788 at the most), so that it was a slow answer is inferred.

Done, in the spec alone: the delay is read from the line's own animation and must be 200 ms in full (it was 195); the end is the frame that records the navigation, as the tests with a new address already had it. The animation must also have started after the click, on the same clock (the review of #651). Six tests now wait for hydration before their click: without it the browser followed the link itself, which failed two of them under load.

Verified against the fixture origin in a cloud session (Chromium 1243's headless shell), four busy loops beside four workers on four cores: the two reported tests 50 of 50 runs each, the two hydration fixes 30 of 30 each, the five others that use the new check 20 of 20 each. The whole file with no extra load: 55 of 55. With the component broken on purpose, a delay of 185 ms fails all five tests run, and a line that ignores the history's state fails both reported tests. After the review, the seven tests with the check: 140 of 140 runs under the same load, and all seven fail with the animation moved to 300 ms before the click.

Later: "a click whose page was prefetched shows no line" and "the menu drawer's link to the page it is on" failed 5 and 6 of 20 runs under that load, because the page then took over 200 ms and the line rightly showed. Neither has failed in CI as far as the issues say; left as they are.
