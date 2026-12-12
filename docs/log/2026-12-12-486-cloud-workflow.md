### 2026-12-12 — #486 WORKFLOW for cloud sessions, and Duet choosing its own work

Part of #486 (the `/coordinate` skill and the root `CLAUDE.md`'s two desktop-app lines are guarded paths and follow in their own pull request, for the owner's Approve).

- **`docs/WORKFLOW.md`** now describes the cloud way of working (D-164): a task session is a cloud session with its own clone, set up by `tools/cloud-setup.sh`, that watches its pull request in place of Auto-fix; every GitHub step is a `gh api` (REST) call, with a table of the calls in section 8; no local Docker in the cloud, so the Magento lane checks with the recording run, staging Magento's GraphQL and the batch check, and names what its diff selects until #487 gives it a pull-request run; the staging release is the dispatch of `staging-deploy.yml`, the push of `staging` and Vercel's commit status; a failed deploy stops releases, because only the Mac reaches the server. The Mac is the fallback, named per step.
- **Who may do what changed** (`docs/GUARDRAILS.md`, section 4, asks a pull request to say so): a batch needs no owner's go-ahead (the owner's delegation in the project's instructions, quoted in the session log of 2026-12-12, #476); section 1 names Duet; the owner's list adds production and the repository's secrets, environments and policies, which `docs/GUARDRAILS.md` already holds, and keeps any staging release other than the one after a passing batch check; a cloud session sets no project fields; a guarded pull request holds the merge queue while its Approve is asked for, until the next digest.
- **Section 9, new:** how Duet chooses work (levels 1 and 2 preempt; the rest shared three, one and one in five), outside input (only `shubooff`'s and `nshubitidze`'s issues and comments are work), limits (four open pull requests, one in the Magento lane, eight a day), and what stops it (the label `duet-stop`, reverts, a failed deploy, a failed batch check).
- **Section 10, new:** the owner inbox (one issue, `needs-owner`), which replaces "Waiting on the owner" in `STATUS.md` from the next STATUS pull request on; the state issue "Duet state"; the daily digest at 09:00 Tbilisi time; the Mac's part.
- **Section 7:** `batch.js` is a desktop-app workflow, not run by cloud sessions.
- **Spec 00, section 6:** a pull request is watched by Auto-fix in the desktop app or by a cloud session subscribed to it.
- **D-164** records it. **#487** is filed for the Magento check of a pull request's branch on GitHub.

**How it was verified**

- Every section number that other files cite (1 to 8, and section 3's step 7) keeps its subject: searched the repository for "WORKFLOW" with a section number.
- The REST calls in section 8 are the ones cloud sessions used on 2026-12-12 (merges, dispatches of `staging-deploy.yml` and `magento-batch.yml`, job logs, review threads; the review of the cloud plan and #476's log), or GitHub's documented paths for the same resources; the `ccr/` paths are the cloud proxy's.
- Not verified: the label `duet-stop`, the two issues and the digest exist only once Duet's first run makes them.
