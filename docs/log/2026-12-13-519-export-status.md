### 2026-12-13 — #519 Design export: a failing git status stops the export job

`.github/workflows/design-export.yml`, job `export`, step "The references' diff": `git status` is read into a variable first and its failure stops the step (`::error::git status failed; nothing is pushed.`); only then is it filtered with `cut -c4-` and `grep -v '^storefront/design/reference/' || [ $? -eq 1 ]` (grep's 1 is "every line is a reference", 2 an error that also stops the step), as #518 did in the push jobs. Before, `… | grep -v … || true` in Actions' default `bash -e` (no `pipefail`) turned a failing `git status` into "nothing outside the references", and `changed=true` could still be set. Nothing else in the workflow changed.

**How it was verified:** the step's `run` script, extracted from the workflow with PyYAML, was run with `bash -e` (Actions' default shell) and `GITHUB_OUTPUT`, `GITHUB_STEP_SUMMARY`, `RUNNER_TEMP` and `CHECKED=success` set, in throwaway repositories, for `main`'s version and this branch's:

| Case | `main` | This branch |
| --- | --- | --- |
| Clean tree | exit 0, `changed=false` | exit 0, `changed=false` |
| Only a reference changed | exit 0, `written=true changed=true` | the same |
| A change outside the references (a tracked and an untracked file) | exit 1, `other=true written=true`, both files listed | the same |
| Not a repository | exit 128 (the later `git add` fails) | exit 1, "git status failed; nothing is pushed." |
| `git status` alone fails (a `git` wrapper on `PATH`), with a change outside the references | **exit 0, `written=true changed=true`** (the bug) | exit 1, "git status failed; nothing is pushed.", no outputs |

A real run of the export for one board, dispatched from `main`, is in the pull request; it runs `main`'s workflow file, so the changed step itself first runs on GitHub after the merge. `corepack pnpm check:local --commit` on the branch.
