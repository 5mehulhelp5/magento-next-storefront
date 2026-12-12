### 2026-12-12 — #487 The Magento check of a pull request branch on GitHub

- **`.github/workflows/magento-pr-check.yml`, new** (D-169): dispatched from `main` with a `branch` input (and `budget`, `dry-run`), it refuses what `magento-record.yml` refuses (not a branch of this repository, no open pull request from it, `main`, `staging`), checks out the branch with its whole history and `origin/main`, installs Magento with `main`'s `magento-stack` action from the signed snapshot in the environment `magento-record`, and runs `check:local --base origin/main --budget <minutes>` with the branch's code. Its summary carries `check:local`'s table, the artifact `magento-check` the step logs. No push, no filing, no token in the check's step, no cache but the snapshot's restore; jobs named "magento check", no required check's name.
- **`docs/WORKFLOW.md`** sections 2, 4, 5 and 6 (the brief's Magento-lane rule): a Magento-lane pull request runs it before the merge, a working rule; the interim small-batch rule of section 2 is gone. **`docs/COMMANDS.md`**, **`magento/README.md`** ("Magento on GitHub Actions"), **`docs/GUARDRAILS.md`** section 4 and the `/coordinate` skill (the plan step that named #487, and the merge step's check of the run) follow.
- **D-169** records it.

**How it was verified**

- `actionlint` 1.7.12 with shellcheck 0.11.0 on the new workflow, `magento-record.yml` and `magento-batch.yml`: no findings (1.7.9 rejects the YAML anchors that both Magento workflows use, which GitHub accepts).
- Compared step by step with `magento-record.yml`'s job `record`: the same refusal step (its error title and the budget check aside), the same checkout with `persist-credentials: false`, the same sparse checkout of `main`'s actions, the stack action first with the same three inputs and no signing key, `setup-storefront` with `cache: none`, the same permissions and environment.
- `check:local --base origin/main --dry-run` in this cloud session: the plan for the branch, and with `--changes` for a `magento/` and `lib/magento/` change, which selects the Magento specs and both PHPUnit suites, 42 specs within the default 10-minute budget on the default averages and all 67 at 30.
- Not verified by a run: a workflow dispatched from `main` runs only once it is on `main`. The coordinator dispatches it for the next Magento-lane pull request after the merge.
