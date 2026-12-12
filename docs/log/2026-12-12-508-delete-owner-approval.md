### 2026-12-12 — #508 The owner-approval workflow deleted

The last step of D-173's clean-up, after the owner's `drop-approve-check` and his deletion of the environment `owner-approval` and the Actions policy (D-174).

- Deleted `.github/workflows/owner-approval.yml`.
- `tools/enforce-guardrails.sh`: removed `approve-trigger`, `approve-check`, `drop-approve-check`, the policy lookup only they used, and the check, environment and policy parts of `status`. Kept `status`, `bypass`, `review-check`, `restore-bypass` and `restore`.
- New `tools/guarded_paths.sh <N> [<head SHA>]`: the coordinator's answer to "is this pull request guarded?". It compares `main...<head>` as the workflow did, whatever the base, and prints one line with exit `0` (no guarded path), `1` (guarded) or `2` (unknown: treat as guarded, on a failed read or at GitHub's 300-file limit). It is a guarded path itself.
- `docs/GUARDRAILS.md` section 1 is the pattern's documented source (the one the workflow had, plus the new script), with the script; section 2 drops the check's two rows. Five required checks, not six, in `docs/GUARDRAILS.md`, `docs/WORKFLOW.md`, `docs/COMMANDS.md` and the coordinate skill, whose step 4 and merge conditions run the script (again at merge time, on the exact head).
- Drafts: a pull request is opened ready for review and never moved back to draft (`docs/WORKFLOW.md` sections 3, 6 and 8, `docs/COMMANDS.md` "Pull requests", spec 00 step 7); another review is a session's `/code-review`.
- D-174.

Review rounds: the first listing in the docs (`pulls/<N>/files` piped into `grep`) could not tell a failed read from a clean one, nor see a base moved to `main`; replaced by the script, on the coordinator's word.

Verified: `bash -n` and shellcheck (0.11, from `shellcheck-py`) pass on both scripts. `tools/enforce-guardrails.sh` with no command prints the five commands and exits 1, `approve-check` now prints that usage, and `DRY_RUN=1 tools/enforce-guardrails.sh status` from this cloud session read the ruleset: nobody may merge past it, required checks `static, test, browser, design, review`; no write command was run. `tools/guarded_paths.sh` on GitHub: #510, #502 and #501 (open) exit 1 with their guarded paths; #511 (open, one file) exits 0; merged #499, #495 and #455 exit 0 with 0 files (already in `main`); a pull request that does not exist and a bad argument exit 2; a copy with the limit lowered to 1 file exits 2 on #511 with the limit's message. `corepack pnpm check:local --commit` passed. The workflow ran from `main`, so its absence cannot show on this pull request: its run there still ends in a start-up failure.
