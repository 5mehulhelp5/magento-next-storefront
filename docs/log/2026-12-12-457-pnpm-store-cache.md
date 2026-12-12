### 2026-12-12 — #457 No pnpm store cache in CI (D-172)

**Done.** Worked out whether a pnpm store written into `main`'s Actions cache by a branch's code (a recording run or a Magento check) could change what `ci.yml` installs. It can, so the store's cache is gone: `.github/actions/setup-storefront` installs from the registry every time, its `cache` input is removed, and `magento-record.yml`, `magento-pr-check.yml`, `magento-batch.yml` and `design-export.yml` (D-170, merged meanwhile) no longer pass `cache: none`. D-172 records the answer, the evidence and the cost; `docs/COMMANDS.md`'s description of the setup action follows.

**The experiment** (pnpm 12.21.0 through Corepack, in a scratch folder outside the repository, a scratch store; never this repository's cache). A project with one dependency, `is-odd@3.0.1` (which brings `is-number@6.0.0`), installed into `--store-dir <scratch>/store`; the store copied as a baseline. pnpm 12's store is `v11/files/<sha512 hex>` plus an SQLite `v11/index.db`, keyed by `<lockfile integrity>\t<name>@<version>`, whose value lists each file with its `digest` (sha512 hex), `mode`, `size` and `checkedAt`. Each case: the store reset from the baseline, the change below, `rm -rf node_modules`, `pnpm install --frozen-lockfile --store-dir <scratch>/store`, then `node -e "console.log(require('is-odd')(3))"`. The changed `index.js` had the same size and returned `"TAMPERED"`.

| Case | pnpm's progress line | `is-odd(3)` |
|---|---|---|
| unchanged store | `resolved 2, reused 2, downloaded 0` | `true` |
| `index.js` changed in the store, new modification time, index untouched | `resolved 2, reused 1, downloaded 1` | `true` (refetched) |
| `index.js` changed in the store, its modification time put back, index untouched | `resolved 2, reused 2, downloaded 0` | `TAMPERED` |
| a new file under its own sha512 in `files/`, the index's digest for `index.js` pointed at it | `resolved 2, reused 2, downloaded 0` | `TAMPERED` |
| as above, `checkedAt` also set to the new file's time | `resolved 2, reused 1, downloaded 1` | `true` (refetched) |
| the two `TAMPERED` cases with `pnpm_config_verify_store_integrity=true` and `pnpm_config_strict_store_pkg_content_check=true` | `reused 2, downloaded 0` | `TAMPERED` |
| control: the first changed case with `pnpm_config_verify_store_integrity=false` | `reused 2, downloaded 0` | `TAMPERED` (the variable is read) |

Every install exited 0. So pnpm checks a store file only against the store's own index, and only when the file's modification time moved; nothing ties the index to the lockfile's tarball `integrity`. pnpm 12 is a native binary, so there was no source to read: its `CHANGELOG.md` says the same ("An install that had to re-hash store files to verify them … their timestamps changed since the store recorded them"), and the binary's settings list `verifyStoreIntegrity`, `strictStorePkgContentCheck` and `sideEffectsCache`.

**What else a restored cache carried:** nothing but the store (D-172 has the list: setup-node's cache off, gitleaks in `node_modules/.cache/` checked by sha256 and never cached, Playwright's browser downloaded, the design image by digest, the stack snapshot signed).

**The cost,** from the job logs of seven `ci.yml` runs on 2026-12-12 (28 jobs): restore plus install 7.4 s on average with the store restored (20 jobs), 4.0 s without it (8 jobs whose key missed), plus 2–4 s to save the store in a job that missed. Without the cache each job is about 3 s faster.

**How it was verified:** the experiment above, run here. The YAML of the changed action and workflows parses (Python `yaml`), and no workflow passes the removed input. `actionlint` was not run: fetching it was refused in this session. `ci.yml` uses the action from the pull request's checkout, so this pull request's four CI jobs are the first runs of the new setup; the Magento and design export workflows run from `main` only, so theirs is first run after the merge. `corepack pnpm check:local --commit` passed.
