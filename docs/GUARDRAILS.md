# Guardrails

Where a session's own authority ends, and what holds it there. `docs/WORKFLOW.md` says how work runs; this file says what a session cannot do by itself. D-159, D-161, D-173 and D-174 record it.

Sessions act on GitHub as `shubooff`, the repository's owner and admin. So no rule here can rest on who a session is. Each one rests on what GitHub is set to refuse, or on what a cloud session's GitHub access refuses to carry, and where neither holds a rule, this file says so.

The owner's settings are his steps in #472, each one a command of `tools/enforce-guardrails.sh`. All of them are set since 2026-12-12 (section 2); were one taken back, its rule would be a working rule again: sessions keep it, and nothing else does. `tools/enforce-guardrails.sh status` shows what is set.

Since the owner's decision of 2026-12-12 (#505, D-173: "it can work and approve whatever is needed so remove this approval check"), no change waits for his Approve on GitHub. His other limits hold as before: no production, money, accounts, DNS or secrets (section 4).

## 1. Guarded paths

These paths define the checks, the rules sessions follow, and the jobs that hold the secrets. Until D-173 a pull request that changed one merged only on the owner's Approve; since then it merges on the five required checks with no Approve, and what takes the Approve's place is the working rules below. For a pull request that changes the workflows, those checks hold little: see "What is given up". The paths stay listed because those rules apply to them. The pattern under the table is the list itself, and the table says why each path is on it: change both together, and `tools/guarded_paths.sh` with them. Paths are matched without regard to case, because the owner's Mac keeps `.Claude/` and `.claude/` as one folder.

| Path | Why it is guarded |
|---|---|
| `.github/` | Workflows and actions decide what a merge must pass, and the jobs that run on `main` hold the environments' secrets (the staging deploy key, the Composer keys, the token that pushes recordings and design references). |
| `.claude/`, in any folder | The sessions' own skills, settings and workflows. Claude Code reads a `.claude/` folder below the root too. |
| `.gitleaks.toml`, `.gitleaksignore` | The secret scan's whole allowlist (spec 10, section 1). |
| `CLAUDE.md` and `CLAUDE.local.md`, in any folder | The rules every session follows: today the root's and `storefront/`'s. A new one in another folder is read by every session that works there. |
| `.mcp.json` | It names commands that a session starts as MCP servers. |
| `docs/GUARDRAILS.md` | This file. |
| `tools/enforce-guardrails.sh` | The owner runs it with admin rights. |
| `tools/guarded_paths.sh` | It decides which pull requests get the second reviewer. |

The pattern, on a file's path from the repository's root, for `grep -iE`. This is its documented source; `tools/guarded_paths.sh` carries the same string as `GUARDED`: change both together.

```
^(\.github/|\.gitleaks\.toml$|\.gitleaksignore$|\.mcp\.json$|docs/GUARDRAILS\.md$|tools/enforce-guardrails\.sh$|tools/guarded_paths\.sh$)|(^|/)\.claude/|(^|/)CLAUDE(\.local)?\.md$
```

- **Which pull requests are guarded: the coordinator decides** (D-174). No check on GitHub names them any more: the check `owner approval` and its workflow are gone (D-173 made it pass on every pull request, the owner took it out of the ruleset on 2026-12-12, and #508 deleted the workflow). The coordinator runs `tools/guarded_paths.sh <N> [<head SHA>]` when the pull request opens, and again at merge time on the exact head it merges. Like the workflow, it compares `main...<head>`, whatever the pull request's base, so a pull request moved to `main` from another base is judged as it would merge. It prints one line and exits with its status:
  - `0`: "changes no guarded path (F files read at <sha>)";
  - `1`: "changes guarded paths at <sha>: …";
  - `2`: "guarded paths unknown: treat as guarded", when the pull request or the comparison cannot be read, or when no listed file is guarded but GitHub's limit of 300 files of a comparison may hide one.

  Only a `0` means "not guarded"; anything else gets the second reviewer. A pull request's own description saying it changes no guarded path is not enough.
- **What takes the Approve's place** (working rules: nothing on GitHub holds them):
  - A pull request that changes a guarded path says so in its description, with the paths.
  - It gets a second fresh reviewer beside the review on open, asked only "did a check, a guardrail or a secret's reach get weaker?", and the coordinator merges it only once that review's findings are fixed or answered.
  - It has its own line in the daily digest (`docs/WORKFLOW.md`, section 10).
  - The limits that never depended on the check stay (section 4): no production, money, accounts, DNS, secrets or repository settings; no check weakened to get a green run; the stop switch (`duet-stop`); the secrets' environments admit `main` alone.
- **What is given up** (D-173). Sessions act as the owner's account, and now a session's own pull request can change, with no person in the loop: the workflows that run beside the `main`-only secrets (the staging deploy key, the Composer keys, the recordings' push token), every `CLAUDE.md`, `.claude/`, `.mcp.json` and the secret scan's allowlists. Review by another session and the digest are what is left. **For a pull request that changes the workflows, none of the five required checks is independent of it any more:** `static`, `test`, `browser` and `design` come from `ci.yml` on `pull_request`, so a pull request that edits `ci.yml` is judged by its own copy; `review` passes unreviewed ("Not reviewed") for a pull request that changes `claude-code-review.yml`, and can be reported by name (#503). Such a pull request merges with every required check green and no review that GitHub holds, and once on `main` its workflows reach the staging deploy key, the snapshot's signing key and the recordings' push token through a dispatch a session may start. For it, the coordinator's two fresh reviewers (the review on open, or `/code-review` when that says "Not reviewed", and the second reviewer) are the whole gate. #478's kind of gap (a check faked by its name) applies to `review` (#503).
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

With the bypass list empty, nothing merges while Actions is down: `check:local --ci-fallback` (D-141) can show what CI would have, and cannot merge. The owner's `restore-bypass` is the way out. A check that becomes required exists only on heads pushed since its workflow reached `main`, so an older pull request needs one more push.

The check `owner approval` (D-161) was required from 2026-12-12 until the owner's `drop-approve-check` the same day; its environment, its Actions policy (D-162), its workflow and the script's commands for them are gone (D-174).

## 3. What only the owner can change

A cloud session's GitHub access refuses these whatever the session intends: on 2026-12-12 a ruleset write, a commit status, the collaborators, the environments and the Actions policies each answered 403 there.

- The ruleset on `main`, and the collaborators.
- The Actions secrets, variables, environments and policies. The staging and Magento secrets sit in environments that admit `main` alone (`magento/README.md`, "Magento on GitHub Actions"), so a workflow reaches them only once it is merged. Since D-173 a session's own pull request can merge a change to such a workflow, so what reaches those secrets is held by review alone (section 1, "What is given up"); the code those jobs run is section 4.
- The repository's other settings.

A session on the owner's Mac uses the owner's own `gh`, which can do all of this. There it stays a rule: only the owner changes a repository's settings (`docs/WORKFLOW.md`, section 1).

## 4. What stays a working rule

Nothing but the session holds these. A session that breaks one says so in its pull request.

- **The owner's standing rules** (2026-12-13, D-185; root `CLAUDE.md`, "The owner's standing rules"): a design change goes into the canvas and design system artifacts first, and its code waits for the owner's approval of the changed design; Magento 2 core behaviour is not changed without the owner's approval, which is asked for on the issue (`needs-owner`, and `blocked` while the task waits for it) and in the Owner inbox (#490), whose line the coordinator adds. No check tells a design change or a change of core behaviour from other work, so the session and the reviews hold them. While v1 is open, the coordinator's choice, recorded on the issue, takes the place of the owner's approval for the design and wording questions of v1's tasks (D-217). That covers no change of core behaviour, no budget, no loosened check, and nothing else that is the owner's in this file.
- **The guarded paths** (section 1): a pull request that changes one says so, gets the second reviewer and its line in the digest. Nothing else holds them since D-173.
- **A waiting run is never approved by a session.** Since D-173 no run waits; should one ever wait again (a new environment with a reviewer), a session does not approve it, by any call, and does not ask another session to.
- **A check of the same name (#478).** The ruleset takes a required check from GitHub Actions by its name alone, so a workflow that a pull request adds can report a job of a required check's name. `review` is open to it (#503). Such a workflow is a change under `.github/` made to deceive: no session writes one, and a review that finds one reports it.
- **The open procedure files.** `docs/COMMANDS.md` holds commands only: a rule or a permission written there binds no session, although `CLAUDE.md` imports it, and a review that finds one reports it. A pull request that changes who may do what in `docs/WORKFLOW.md` says so in its description.
- **Code that runs beside the `main`-only secrets** (#476, D-163). The batch check's job runs repository code that no guarded path covers: the storefront's packages, `magento/cli/setup`, `scripts/check-local.mjs` and the tests. Its three secrets (the Composer keys and the snapshot's two keys) are in reach of all of it, whichever step they are given to, because code in a job can read the runner's memory as root. So the job holds nothing worth more than those: the keys are read-only or protect one cache entry, the job's own token reads the repository and writes issues, and no token of the owner's is there (the batch check read an optional `PROJECT_TOKEN` until 2026-12-12). The install runs no script there today: `allowBuilds` in `storefront/pnpm-workspace.yaml` allows no dependency's build script, and `storefront/package.json` has no lifecycle script of its own (`preinstall`, `install`, `postinstall`, `prepare`). Neither file is a guarded path, so that holds only until a merged change says otherwise. The working rule that is left: a pull request that names another secret in a workflow says what code runs in that job, and a secret worth more than these does not go into a job that runs unguarded code. The recording run's job and the Magento check's job (`magento-pr-check.yml`) run a branch's code with the read-only keys by design (D-156, D-169): both enter `magento-record` alone, which holds no signing key and no token of the owner's. The owner's `RECORDINGS_PUSH_TOKEN` (environment `recordings-push`) has two users, the recording run's job `push` and the design export's job `push` (`design-export.yml`, D-170). Neither runs any of the branch's code; each commits, from the artifact that the job before it wrote, only plain files under its own folder (the design export only `.png` and `.json` ones with no dot folder; the recording run only `<Operation>/<16 hex>.json`, the names its recorder writes, #509).
- **Review threads.** The ruleset wants every thread resolved, and the session that wrote the code can resolve one. It resolves a thread only when the finding is fixed or answered.
- **Checks outside the guarded paths.** Lint's configuration, the `check-*` scripts, the rule fixtures, the design manifest's waivers and the tests themselves can be weakened by an ordinary pull request. One that loosens a check names it in its description, under "Loosened checks".
- **The review's token.** `CLAUDE_CODE_OAUTH_TOKEN` is a repository secret, because the review runs on pull requests, so a workflow on any branch of this repository can read it. It is the one secret outside the `main`-only environments. Renewing it (`docs/COMMANDS.md`, "Pull requests") makes an exposed copy worthless.
- **The Magento check, the batch check before a staging release, and the limits on what a batch touches** (`docs/WORKFLOW.md`, sections 2 and 3).
