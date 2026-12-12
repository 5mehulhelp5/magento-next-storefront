### 2026-12-12 — #508 The owner-approval workflow deleted

The last step of D-173's clean-up, after the owner's `drop-approve-check` and his deletion of the environment `owner-approval` and the Actions policy (D-174).

- Deleted `.github/workflows/owner-approval.yml`.
- `tools/enforce-guardrails.sh`: removed `approve-trigger`, `approve-check`, `drop-approve-check`, the policy lookup only they used, and the check, environment and policy parts of `status`. Kept `status`, `bypass`, `review-check`, `restore-bypass` and `restore`.
- `docs/GUARDRAILS.md` section 1 is now the guarded paths' pattern's one home, as a `grep -iE` pattern (the one the workflow had), with the call the coordinator uses to decide whether a pull request is guarded; section 2 drops the check's two rows. Five required checks, not six, in `docs/GUARDRAILS.md`, `docs/WORKFLOW.md`, `docs/COMMANDS.md` and the coordinate skill.
- `docs/WORKFLOW.md` sections 3 and 6: a pull request is opened ready for review and never moved back to draft; section 8 drops the call that moves one back.
- D-174.

Verified: `bash -n` and shellcheck (0.11, from `shellcheck-py`) pass on the script; `tools/enforce-guardrails.sh` with no command prints the five commands and exits 1, `approve-check` now prints that usage, and `DRY_RUN=1 tools/enforce-guardrails.sh status` from this cloud session read the ruleset: nobody may merge past it, required checks `static, test, browser, design, review`. No write command was run. The pattern, copied from the doc, matched a hand-made list of guarded and unguarded paths as expected, and the documented loop (pages counted from `changed_files`) on this pull request's own files listed its four guarded paths, and on #455 (354 files) it read all 354 over four pages. `corepack pnpm check:local --commit` passed. The workflow ran from `main`, so its absence cannot show on this pull request: its run there still ends in a start-up failure.
