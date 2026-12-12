# Guardrails

Where a session's own authority ends, and what holds it there. `docs/WORKFLOW.md` says how work runs; this file says what a session cannot do by itself. D-159 and D-161 record it.

Sessions act on GitHub as `shubooff`, the repository's owner and admin. So no rule here can rest on who a session is. Each one rests on what GitHub is set to refuse, or on what a cloud session's GitHub access refuses to carry, and where neither holds a rule, this file says so.

The owner's settings are his steps in #472, each one a command of `tools/enforce-guardrails.sh`. All of them are set since 2026-12-12 (section 2); were one taken back, its rule would be a working rule again: sessions keep it, and nothing else does. `tools/enforce-guardrails.sh status` shows what is set.

## 1. Guarded paths

A pull request that changes one of these merges only on the owner's own OK. The check `owner approval` (`.github/workflows/owner-approval.yml`, D-161) holds that: the ruleset requires it since the owner ran `approve-check` on 2026-12-12. The pattern in that workflow is the list GitHub applies, and this table says why each path is on it: change both together. Paths are matched without regard to case, because the owner's Mac keeps `.Claude/` and `.claude/` as one folder.

| Path | Why it is guarded |
|---|---|
| `.github/` | Workflows and actions decide what a merge must pass, and the jobs that run on `main` hold the environments' secrets (the staging deploy key, the Composer keys, the token that pushes recordings). |
| `.claude/`, in any folder | The sessions' own skills, settings and workflows. Claude Code reads a `.claude/` folder below the root too. |
| `.gitleaks.toml`, `.gitleaksignore` | The secret scan's whole allowlist (spec 10, section 1). |
| `CLAUDE.md` and `CLAUDE.local.md`, in any folder | The rules every session follows: today the root's and `storefront/`'s. A new one in another folder is read by every session that works there. |
| `.mcp.json` | It names commands that a session starts as MCP servers. |
| `docs/GUARDRAILS.md` | This file. |
| `tools/enforce-guardrails.sh` | The owner runs it with admin rights. |

- **The OK is the owner's Approve on GitHub.** The workflow runs from `main` on every push to a pull request (`pull_request_target`, so a pull request cannot change the check that judges it; GitHub blocks that event in public repositories unless an Actions policy allows it, and the owner's policy allows it for this one workflow file, D-162). When the pull request changes a guarded path, the job `wait for the owner` waits in the environment `owner-approval`, whose one required reviewer is the owner, until he approves it on the run's page ("Review deployments"; GitHub's phone app has the same button). Nothing is deployed: the environment is only the button. The last job, `owner approval`, is the check the ruleset requires. It passes at once for a pull request that changes no guarded path.
- **One approval, one head.** A later push is a new run and asks again, and "Update branch" is such a push. So the session gets everything else green on top of `main` first, and asks last. A draft asks nobody: its check is red until the pull request is marked ready for review, so a guarded pull request that still needs pushes goes back to draft for them.
- **Were the check not required** (the owner's `restore` of an earlier ruleset, or a repository set up anew before `approve-check`), the OK is the owner's own message to the session that merges, naming the pull request: in the project's chat or the session's own thread. A request relayed by another session is not one. Without the environment's reviewer the check is red on a guarded pull request, and it says so.
- **Why a check and not a code owner's approval.** GitHub lets nobody approve their own pull request, and sessions open theirs as `shubooff`, the owner's one account. A second account for approvals was declined (D-159). An environment's reviewer may approve a run he started himself, so one account is enough.
- **How a guarded change goes.** The session opens the pull request as usual, merges `main` in, gets CI green, and puts the pull request on the owner's list with the link to the run that waits. When `owner approval` is green on the head, it merges.
- **What the check cannot tell.** It asks the owner's account, and sessions act as that account. A session never approves a waiting run itself. And the ruleset knows the check by its name, which a pull request's own workflow can report (#478). Section 4 has both rules, and what is not known.
- **Not guarded, on purpose:**
  - `docs/WORKFLOW.md` and `docs/COMMANDS.md` are procedure and reference, and change in most batches. `docs/WORKFLOW.md` changed in 7 of the 22 pull requests merged from 2026-12-08 to 2026-12-12.
  - The price: `CLAUDE.md` imports `docs/COMMANDS.md`, so its text reaches every session beside the rules, and `docs/WORKFLOW.md` says who may do what. An ordinary pull request can change both. Section 4 has the working rule that covers them.
  - `magento/`: everything under it runs on the staging server through `cli/setup` anyway, so guarding one part of it would protect little. Staging shares no credential with production.

## 2. What a merge needs

| Rule | Held by | Owner's step (#472), a command of the script |
|---|---|---|
| A pull request; merge commits only; no force push to `main`; `static`, `test`, `browser` and `design` green on the head; the head up to date with `main`; every review thread resolved | The ruleset `main` | Set since 2026-12-08 |
| The same for an admin, so for a session | The ruleset's bypass list, empty | `bypass` (set on 2026-12-12) |
| A review took place | The job `review` (#431, D-160) as a required check | `review-check` (set on 2026-12-12) |
| The owner's OK, on a guarded path | The job `owner approval` (D-161) as a required check: it waits for his approval of the environment `owner-approval` | `approve-check` (set on 2026-12-12) |
| That check's workflow starts at all | An Actions policy that allows `pull_request_target` for `owner-approval.yml` alone. GitHub blocks that event in public repositories without one: the run ends in a start-up failure and reports no check (#481, D-162) | `approve-trigger` (set on 2026-12-12, policy 30447) |

With the bypass list empty, nothing merges while Actions is down: `check:local --ci-fallback` (D-141) can show what CI would have, and cannot merge. The owner's `restore-bypass` is the way out. A check that becomes required exists only on heads pushed since its workflow reached `main`, so an older pull request needs one more push. Were the Actions policy removed, `owner approval` would never report, and no pull request could merge until `approve-trigger` had put it back.

## 3. What only the owner can change

A cloud session's GitHub access refuses these whatever the session intends: on 2026-12-12 a ruleset write, a commit status, the collaborators, the environments and the Actions policies each answered 403 there.

- The ruleset on `main`, and the collaborators.
- The Actions secrets, variables, environments and policies, `owner-approval` with its reviewer and the policy that lets its workflow start among them. The staging and Magento secrets sit in environments that admit `main` alone (`magento/README.md`, "Magento on GitHub Actions"), so a workflow reaches them only once it is merged, which is one reason `.github/` is guarded. The code those jobs run is another matter: section 4.
- The repository's other settings.

A session on the owner's Mac uses the owner's own `gh`, which can do all of this. There it stays a rule: only the owner changes a repository's settings (`docs/WORKFLOW.md`, section 1).

## 4. What stays a working rule

Nothing but the session holds these. A session that breaks one says so in its pull request.

- **The guarded paths** (section 1), whenever the check `owner approval` is not required: a session never merges a pull request that changes one without the owner's own OK. While the check is required, as it is since 2026-12-12, GitHub asks for his Approve, and what stays a working rule is the way round below (#478).
- **The Approve itself.** A session never approves a run that waits for the owner, by any call, and never asks another session to. A cloud session's GitHub access refuses to read the environments; whether it would also refuse that approval is not known: the session's own permission check refused the test (2026-12-12), which is a second thing in the way, not a setting on GitHub. A session on the owner's Mac holds his `gh`, which can approve.
- **A check of the same name: an open way round (#478).** The ruleset takes `owner approval` from GitHub Actions by its name, and GitHub's required checks look at nothing else. A workflow that a pull request adds runs as GitHub Actions too, so a job of that name in it puts a green check on the pull request's head while the real run still waits. The Approve button therefore holds a session that keeps the rules or slips, and not a pull request built to get round it. Such a workflow is a change under `.github/` made to deceive: no session writes one, and a review that finds one reports it. Closing it takes a check from an app of the owner's own; the rule that names a workflow file is not offered for a personal account's repository.
- **The open procedure files.** `docs/COMMANDS.md` holds commands only: a rule or a permission written there binds no session, although `CLAUDE.md` imports it, and a review that finds one reports it. A pull request that changes who may do what in `docs/WORKFLOW.md` says so in its description.
- **Code that runs beside the `main`-only secrets** (#476, D-163). The batch check's job runs repository code that no guarded path covers: the storefront's packages, `magento/cli/setup`, `scripts/check-local.mjs` and the tests. Its three secrets (the Composer keys and the snapshot's two keys) are in reach of all of it, whichever step they are given to, because code in a job can read the runner's memory as root. So the job holds nothing worth more than those: the keys are read-only or protect one cache entry, the job's own token reads the repository and writes issues, and no token of the owner's is there (the batch check read an optional `PROJECT_TOKEN` until 2026-12-12). The install runs no script there today: `allowBuilds` in `storefront/pnpm-workspace.yaml` allows no dependency's build script, and `storefront/package.json` has no lifecycle script of its own (`preinstall`, `install`, `postinstall`, `prepare`). Neither file is a guarded path, so that holds only until a merged change says otherwise. The working rule that is left: a pull request that names another secret in a workflow says what code runs in that job, and a secret worth more than these does not go into a job that runs unguarded code. The recording run's job and the Magento check's job (`magento-pr-check.yml`) run a branch's code with the read-only keys by design (D-156, D-169): both enter `magento-record` alone, which holds no signing key and no token of the owner's.
- **Review threads.** The ruleset wants every thread resolved, and the session that wrote the code can resolve one. It resolves a thread only when the finding is fixed or answered.
- **Checks outside the guarded paths.** Lint's configuration, the `check-*` scripts, the rule fixtures, the design manifest's waivers and the tests themselves can be weakened by an ordinary pull request. One that loosens a check names it in its description, under "Loosened checks".
- **The review's token.** `CLAUDE_CODE_OAUTH_TOKEN` is a repository secret, because the review runs on pull requests, so a workflow on any branch of this repository can read it. It is the one secret outside the `main`-only environments. Renewing it (`docs/COMMANDS.md`, "Pull requests") makes an exposed copy worthless.
- **The Magento check, the batch check before a staging release, and the limits on what a batch touches** (`docs/WORKFLOW.md`, sections 2 and 3).
