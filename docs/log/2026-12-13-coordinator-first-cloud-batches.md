### 2026-12-13 — Coordinator: the first cloud batches (2026-12-12 and 13)

The coordinator Duet's first batches in claude.ai/code cloud sessions (D-164), from 2026-12-12 16:00 UTC to 2026-12-13 07:02 UTC. Its running record is the issue "Duet state" (#491); this entry is the summary. Written by #526's task session from the coordinator's facts, each checked against GitHub on 2026-12-13.

**Merged** (pull request: issue), in merge order: #492 (#485), #493 (#479), #499 (#498, cross-spawn 7.0.6 to 7.1.2 in the lock file), #494 (#487, the Magento check of a pull request branch, D-169), #495 (#59, P5-7 Wishlist, D-165), #506 (#505, guarded paths no longer wait for the owner's Approve, D-173), #500 (#496, design references exported on GitHub, D-170), #510 (#508, the owner-approval workflow deleted, `tools/guarded_paths.sh`, D-174), #502 (#457, CI without the pnpm store cache, D-172), #501 (#483, #503, #507, the review gate's lookup, D-171), #514 (#509) and #518 (#515), the push jobs accepting only their own files and checking every mode, #521 (#520, only `staging` deploys on a push, D-179), #511 (#497, the wishlist boards active and the Product buy box enforced, D-175), #516 (#441, the account's purchased downloads, `Shubo_Downloads`, D-177, D-178), #525 (#524, `config.php`'s module order; `check:local` reports a dirty checkout), #523 (#504, the product-price test reads the visible price). #494 and #506 merged on the owner's Approve; from #500 on, nothing waited for one.

**How it was verified:**

- **CI:** every pull request merged with the required checks green on its exact head (`static`, `test`, `browser`, `design`, `review`, and `owner approval` until #506) and its threads resolved (the merge call names the head). Guarded pull requests had a second fresh reviewer (D-173).
- **The Magento check** (`magento-pr-check.yml`, D-169), on the Magento-lane pull requests: #495 (run 49016734647 on `8ec0865`: 58 specs, 290 tests; PHPUnit skipped, nothing under `magento/` changed but the README), #516 (run 49071109554 on its merged head: 69 specs, 314 tests, Magento's 262 unit and 195 integration tests, nothing deferred), #525 (run 49077247226 on `ed87a9f`).
- **Batch checks** (`magento-batch.yml`): passed on `520dcaf` (run 49009005732), `0addfc6` (run 49018459353) and `428aeff` (run 49070949496, "ok (flaky only)": the product-price test failed and passed on the re-run, #504). On `ed79010` it could not run (run 49073526138: the runner's checkout was dirty after the Magento set-up, #524). On `ae9d16b` (run 49078828264, `since` `428aeff`, covering #516 and #525): "ok (flaky only)", 69 local-Magento specs with 313 tests passed and 1 (`stub-templates.spec.ts:29`, the test #523 fixed; `ae9d16b` is the commit before that fix) failed and then passed on the re-run; Magento's 262 unit and 195 integration tests passed (the counts as the coordinator read them from the run).
- **Staging:** released at `0addfc6` (staging deploy run 49021145151; `staging` pushed at 20:29 UTC on 2026-12-12) and at `428aeff` (run 49072517928; `staging` pushed at 05:46 UTC on 2026-12-13, Vercel's status `success` at 05:48 UTC). STAGING-PENDING: the release of `ae9d16b` was running when this entry was written. Checked from the cloud: the deploy runs, Vercel's commit status and staging Magento's GraphQL (HTTP 200). **Not checked:** the staging storefront's pages (its host is not on the cloud environment's allowlist; on #490) and `shubo:nextcache:status` (server only).

**Found by checks outside per-push CI:**

- The Magento check on #495, its first real use: one of 290 tests, the product price in `stub-templates.spec.ts`, failed once (run 49012856837) and passed on the re-run. Filed as #504; the cause (Playwright's strict mode on React's hidden streamed copy of the price) was fixed by #523.
- The full board runs on #511, which the pull request's capped `design` job does not select: the wishlist cards' buttons and footers against the board, then the cards' bottom 4–5 px, both fixed or cropped before the merge (session log, 2026-12-12, #497).
- The batch check's clean-tree rule after #516: `setup:upgrade` rewrote `magento/app/etc/config.php`'s module order, so the batch check refused to run (#524, fixed by #525).

**Loosened checks** (each named in its pull request and reviewed):

- #506: the check `owner approval` stopped holding anything; guarded paths rest on working rules (a second reviewer, a digest line), D-173. #510 then removed the check.
- #511: the phone buy box masks the quantity value's glyphs and the wishlist button (D-175, #512), card 4 of `Account-wishlist` is expected-fail on #285, and cards 1 to 3 are compared above a crop at 479 px.
- #516: the Account boards' menu regions omit the Downloads entry, which no board draws (D-178).

**Not verified:** the storefront's pages on staging, as above; the editor round trip on staging (last run 2026-11-22); no release check has run (#379).
