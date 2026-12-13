### 2026-12-13 — #519 Design export: a failing git status stops the export job

`.github/workflows/design-export.yml`, job `export`, step "The references' diff": `git status` is read into a variable first and its failure stops the step (`::error::git status failed; nothing is pushed.`); only then is it filtered, by one `sed` that both drops the references' lines and strips the status columns (`sed -n '/^.. storefront\/design\/reference\//!s/^...//p'`), so the filter is the pipeline's last and only fallible command and its failure stops the step too. Before, `… | cut -c4- | grep -v … || true` in Actions' default `bash -e` (no `pipefail`) turned a failing `git status` into "nothing outside the references", and `changed=true` could still be set. The first push used `cut -c4- | { grep -v … || [ $? -eq 1 ]; }`, as #518 does in the push jobs; the review found that a failing `cut` still read as nothing outside (shown below), hence the `sed`. Nothing else in the workflow changed.

**How it was verified:** the step's `run` script, extracted from the workflow with PyYAML, was run with `bash -e` (Actions' default shell) and `GITHUB_OUTPUT`, `GITHUB_STEP_SUMMARY`, `RUNNER_TEMP` and `CHECKED=success` set, in throwaway repositories, for `main`'s version and this branch's:

| Case | `main` | This branch |
| --- | --- | --- |
| Clean tree | exit 0, `changed=false` | exit 0, `changed=false` |
| Only a reference changed | exit 0, `written=true changed=true` | the same |
| A change outside the references (a tracked and an untracked file) | exit 1, `other=true written=true`, both files listed | the same |
| Not a repository | exit 128 (the later `git add` fails) | exit 1, "git status failed; nothing is pushed." |
| `git status` alone fails (a `git` wrapper on `PATH`), with a change outside the references | **exit 0, `written=true changed=true`** (the bug) | exit 1, "git status failed; nothing is pushed.", no outputs |
| The filter fails (a failing `cut` for the first push's version, a failing `sed` for the final one), with a change outside the references | first push: **exit 0, `written=true changed=true`** | exit 1, "Filtering git status failed; nothing is pushed.", no outputs |

Case 2 on the final version also had an untracked `storefront/design/referencex/a`, listed as outside.

On GitHub: run 49115493483 of `design-export.yml`, dispatched from `main` for this branch's first commit, `account` / `SignIn.dc.html`: exported, `--check` "1 boards reproduced byte for byte", the references unchanged, nothing pushed (the job `push the references` skipped). It ran `main`'s workflow file, so it shows the export still works on this branch, not the changed step, which first runs on GitHub after the merge. `corepack pnpm check:local --commit` on the branch.
