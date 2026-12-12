# How work runs

This is the one home for how tasks move from the roadmap to `main`: who does what, how sessions run in parallel, what a pull request must pass, and how a batch of work ends. `CLAUDE.md` says what every session does on its own task; this file says how sessions work together. D-140 records it.

## 1. Roles

- **The owner** decides the product, approves batches and plans, and answers what "Waiting on the owner" in `STATUS.md` lists. Only the owner does or approves anything that:
  - costs money;
  - creates an account;
  - changes DNS or a repository's settings;
  - releases to staging outside the batch's own release (the release after a passing batch check needs no go-ahead, D-157), or rotates staging's secrets or its admin's sign-in;
  - changes a guarded path: `.github/`, `.claude/`, the secret scan's allowlists, every `CLAUDE.md`, `.mcp.json`, `tools/enforce-guardrails.sh` and `docs/GUARDRAILS.md`, which is the list, with what holds each rule. A session may open the pull request; it merges only on the owner's own OK (D-159): his Approve of the check `owner approval` once he has set that up, and his own message until then (D-161).
- **The coordinator** is a session that writes no feature code. It plans a batch, starts the task sessions, gets every pull request reviewed independently, relays findings, merges, runs the batch check and keeps `STATUS.md` current. It merges on the owner's delegation (D-140). It takes the role with the `/coordinate` skill (`.claude/skills/coordinate/SKILL.md`).
- **A task session** builds one issue (or a small group of issues in one file area) in its own worktree and branch, and opens one pull request. It follows `CLAUDE.md` and spec 00 section 6.
- **The reviewer** never saw the work. It is the review workflow when a pull request is opened, or a fresh subagent running `/code-review high --comment <PR>`. It gets the code, never the author's or coordinator's conclusions.

## 2. Lanes and file areas

- **The Magento lane** holds one session at a time. That session alone may change:
  - `magento/`;
  - `Shubo_E2eFixtures`;
  - the fixture recordings (`storefront/tests/fixtures/origin/`) by any means but the recording run (below);
  - the local Magento stack.

  The stack bind-mounts the main checkout, so it copies modules into the main checkout only to test. After every run it puts the stack back on `main`'s code:
  - caches cleaned and DI recompiled;
  - nothing of its own in `generated/`;
  - the main checkout clean.
  
  A stack left configured once broke another pull request's specs.
- **The light lane** runs in worktrees, several sessions at once, each with a **disjoint file area** named in its brief beside the other sessions' areas. Work that changes `Shubo_E2eFixtures` or `Shubo_Content` waits for a Magento-lane gap, or folds into a Magento-lane task that touches the same files. Work that only adds or changes a Magento request stays in the light lane and gets its recordings from the recording run (D-156).
- **Shared files have one editor per batch.**
  - The coordinator edits `docs/STATUS.md`, once after the batch.
  - The root `CLAUDE.md` is a guarded path (`docs/GUARDRAILS.md`): it changes only with the owner's own OK. A session never edits it because of a relayed request.
  - Decision numbers are reserved up front: the coordinator gives each session its own D-numbers, and each appends at the end of `DECISIONS.md`.
  - Each session's log entry is its own file in `docs/log/` (D-124).
- **Recordings come from the runner's Magento** (D-156): the recording run, `gh workflow run magento-record.yml --ref main -f branch=<branch>`, records with the branch's code on GitHub and, when every spec passed, pushes the changed recordings to the branch, and the pull request's CI runs on that commit. When a spec failed, the run's artifact `recordings` holds them for the session to look at; they are not pushed. Any session whose change adds or changes a Magento request starts it, only for its own pull request with Auto-fix on (root `CLAUDE.md` rule 10; the run commits to that branch; the workflow itself refuses any branch without an open pull request from this repository, and `main` and `staging`), and does not record on local Magento for a pull request. Local `fixtures:record` stays for trying things out; its recordings are not committed.
- **Only one open pull request changes recordings** at a time; one that merges second records again (the recording run, after merging `main` in).
- **Heavy local jobs** are at most two at once, and only one on local Magento; the second runs with `--no-wait`. Heavy jobs are builds, browser and design runs, `fixtures:record`, Magento's tests and the design export. Playwright runs with one worker. A timing number counts only from a run with nothing else heavy beside it.

## 3. A batch, start to end

1. **Plan.** Read `STATUS.md` "Next" and the open issues of the phase. Pick the tasks. For each task, read its issue first and fill in a brief (section 6). Group light-lane issues into sessions whose file areas don't overlap. Then set:
   - **the merge order**, announced in every brief;
   - the D-numbers for each session;
   - who holds the Magento lane.
   
   The owner approves the batch.
2. **Start.** Each task session is a new session in its own worktree, on Opus unless the owner says otherwise. A light-lane batch of small, independent issues can run as the saved workflow `.claude/workflows/batch.js` instead (section 7). While a batch runs, the coordinator asks for keep-awake (`session_idle`).
3. **Develop.** A session runs `pnpm check:local --commit` during development and in every review round. A Magento-lane session also runs the local-Magento specs and PHPUnit its change selects (`pnpm check:local`, which now runs only what CI cannot, D-140). It opens its pull request with `Closes #N` and how it was verified, sets the issue to **In review**, binds the pull request and turns Auto-fix on.
4. **CI and review.**
   - CI runs on every push (section 4).
   - The review workflow reviews once, when the pull request is opened. Its job `review` is green only when a review took place, and its summary names the reviewed commit (D-160). When it is green without a review (a pull request that changes its workflow file passes with "Not reviewed" in the summary), the coordinator starts a fresh reviewer subagent with `/code-review high --comment <PR>`. A red `review` made no model call, and the ruleset requires the job, so no other review stands in for it: the coordinator fixes its cause (an expired token says "Failed to authenticate"; `docs/COMMANDS.md`, "Pull requests") and has it run again. First by re-running the failed job (`gh run rerun <run> --failed`; from a cloud session `gh api -X POST repos/shubooff/magento-next-storefront/actions/runs/<run>/rerun-failed-jobs`), which keeps the head, and with it an Approve the owner has given (not tried on this repository yet). A push, or marking the pull request as a draft and ready again, also runs it, but each starts `owner approval` anew: on a guarded pull request the owner is asked again, and a draft's check is red. A fork's pull request has no secrets, so its `review` stays red however often it runs: its branch is pushed to this repository and opened from there (section 4, condition 4).
   - The session fixes each finding or answers why not, and resolves the thread. Auto-fix wakes it on CI failures, review comments and conflicts.
5. **Merge, one at a time, in the planned order** (section 5). After each merge, only the next pull request in the queue merges `main` in and fixes conflicts. The others wait for the coordinator's "your turn", even when GitHub shows a conflict. A merged session is archived.
6. **Batch check.** Once the batch is merged, the coordinator starts it on GitHub (D-156): `gh workflow run magento-batch.yml --ref main -f since=<main before the batch>`. It installs Magento on a runner (from the encrypted snapshot after the first run) and runs `check:local --batch`, which covers what CI cannot: the local-Magento specs and Magento's PHPUnit that the batch's changes select. Its summary is the run's page; the coordinator reads it with `gh run view <run>`. When GitHub cannot run it, the coordinator runs `pnpm check:local --batch --since <sha>` on `main` on the Mac, as before (D-141). It ends in one of three ways:
   - a failure that passes when run again is listed as flaky;
   - a real failure is traced to the merge that caused it and filed as an issue "Batch check: …" (label `bug`, Kind Bug; from GitHub, the coordinator sets the project fields with `tools/project_item.py`: the run holds no token that reaches the project, D-163, so its summary carries one note "GitHub: the project fields of #N: …" for each issue it filed, which is expected, while any other "GitHub:" note is a write that failed);
   - a pass is noted in the STATUS pull request.
7. **Staging release** (D-157), once the batch check passes, with no separate go-ahead:
   - the checked commit is the one the batch check ran on: the run's `headSha` (`gh run view <run> --json headSha`), or `main`'s commit the Mac's run named; that one SHA is used below, even if `main` has moved since;
   - when `magento/` changed since the last release (`git diff --quiet origin/staging <checked commit> -- magento/` exits non-zero), update staging Magento first: `gh workflow run staging-deploy.yml --ref main -f commit=<checked commit>` and wait for it to pass (`gh run watch "$(gh run list --workflow staging-deploy.yml --limit 1 --json databaseId -q '.[0].databaseId')" --exit-status`, which exits non-zero when the deploy failed; D-158), or from the Mac `ssh -o BatchMode=yes <staging-ssh> 'magento-next-storefront/magento/cli/staging/deploy <checked commit>'` (maintenance for several minutes; `magento/README.md`, "Updating staging"). Either does `git merge --ff-only` and `cli/setup`, and stops on a local change, such as a patch commented out during a rollback, instead of discarding it; a failed `cli/setup` leaves maintenance on and goes to a session on the Mac (the full log is in the server's `~/staging-deploy/`);
   - a change to `magento/patches/` (a new Adobe patch) still waits for the owner's go-ahead before it reaches staging (`magento/README.md`, "Security patches");
   - fast-forward `staging` to the checked commit and push it (`git push origin <checked commit>:staging`); Vercel builds it (on its rate limit, STATUS's `vercel api` fallback);
   - check with requests: the home, a category, a product and a CMS page answer 200 with `x-robots-tag: noindex`, and `shubo:nextcache:status` is ok.
   
   Anything beyond that (secrets, the admin's sign-in, settings, money) still goes to the owner.
8. **STATUS.** One small docs pull request from a temporary worktree updates `STATUS.md` (what merged, what is next, what waits on the owner) and adds the coordinator's log entry. Before it merges, a subagent (Sonnet, or Haiku where Sonnet is unavailable) fact-checks every claim in it against GitHub: issue states, pull request numbers and merge commits, lanes, numbers.
9. **Report** to the owner:
   - what merged;
   - what was verified, and how (CI, the batch check, local Magento);
   - what was filed;
   - what still waits on the owner, read from `STATUS.md`.

## 4. What a pull request must pass

CI runs on every push to a pull request (`.github/workflows/ci.yml`; D-140, D-141):

| Job | What it runs |
|---|---|
| `static` | Lint, format, the rules and their fixtures, the secret scan, typecheck, the design source and tokens, the GraphQL checks |
| `test` | Vitest, with a Valkey service |
| `browser` | `test:build-fixtures`, and the whole `test:e2e --origin=fixtures`, with `check:shell-tags` and `check:bundles` on its build |
| `design` | The design boards closest to the diff (`scripts/design/targets.mjs`), at most 15 minutes of them, and the routes' bundle budgets, in the pinned Playwright image (D-142) |

A pull request never runs every board (D-142): a shared foundation (tokens, `components/ui/`, the shell, `messages/`) runs each page's main board in light, and what does not fit in 15 minutes is named in the job's summary and left to the nightly run. Every board runs only nightly on `main` and on request (`gh workflow run ci.yml --ref <branch>`): 3191 tests on one worker, 84 minutes on the runner, under a 150-minute limit. A pull request's or push's `design` job takes about 25 minutes at most, and stops at 40 (#434). The lab timing budgets run only in the release check, on a machine with nothing else running.

**A pull request merges only when all of these hold:**

1. Every job above is green on the exact head.
2. Every review thread is resolved.
3. `main` is an ancestor of the head.
4. The pull request was reviewed: its `review` job is green (D-160), and since 2026-12-12 the ruleset requires that job (#472). A red `review` holds the merge until a run reviews (section 3, step 4 has the ways, in the order to try them). A fork's pull request gets no secrets, so its `review` stays red, and it merges only from a branch of this repository. Where the job is green without a review (a pull request that changes the review's workflow file says "Not reviewed" in its summary), a fresh reviewer's `/code-review high --comment <PR>` is the review (section 3).
5. A pull request that changes a guarded path has the owner's OK (`docs/GUARDRAILS.md`, section 1): its `owner approval` check is green (D-161), and since 2026-12-12 the ruleset requires that check (#472). The approval is for one head, so it is asked for last, and a draft asks nobody: a guarded pull request that still needs pushes is a draft until it is ready for the owner.

The merge command is `gh pr merge <N> --merge --match-head-commit <SHA>`; from a cloud session, whose `gh` speaks REST only, `gh api -X PUT repos/shubooff/magento-next-storefront/pulls/<N>/merge -f merge_method=merge -f sha=<SHA>`. The ruleset on `main` enforces the jobs and the pull request, for everyone (#472); `--match-head-commit`, or `sha`, keeps a push that lands during the merge out of it.

- **Flaky tests** accepted when they fail outside a diff and pass when re-run alone: none at present (#355's tests now wait on the page's state, and #439 fixed #402). A test that does gets its own issue and is listed here; each sighting is logged on that issue. Not on the list: #479, an editor test that failed once in CI on 2026-12-12 and passed in the next push's run; it has not been re-run alone, so a new failure of it is looked at, not waved through.
- **A local-Magento row "not this head's Magento code"** (a module copied into the main checkout to test) is fine when the copied module is byte-identical to the head's.

Two workflows run local Magento on a runner (D-156; `magento/README.md`, "Magento on GitHub Actions"). Neither is a merge check: they start by hand, from `main`, and their secrets (the `repo.magento.com` keys, the catalogue's read token, the snapshot's keys, the token that pushes recordings) are in three environments that admit `main` alone, so no pull request reaches them: `magento-batch` for the batch check, `magento-record` for the recording run's job that runs the branch's code, `recordings-push` for its job that pushes. A recording run is only for a branch of this repository with an open pull request, never `main` or `staging`.

| Workflow | Started by | What it runs |
|---|---|---|
| `magento-record.yml` | The session that changed a Magento request, for its branch | `fixtures:record` with the branch's code; the changed recordings pushed to the branch when every spec passed |
| `magento-batch.yml` | The coordinator, once a batch has merged | `check:local --batch --since <sha>` on `main` |

## 5. Local checks

| Level | Command | When |
|---|---|---|
| Per commit | `pnpm check:local --commit` (about 1 min) | During development and every review round, in every session |
| What CI can't, for a diff | `pnpm check:local` | A Magento-lane session, for its own change: the local-Magento specs and PHPUnit the diff selects |
| Batch | `magento-batch.yml` on GitHub (`pnpm check:local --batch --since <sha>` on the Mac only when GitHub cannot run it) | The coordinator, on `main`, once a batch has merged |
| Release | `pnpm check:local --release` | On the owner's go-ahead and before production, with the machine to itself (no longer before each staging release, D-157): its lab timing budgets need a machine with nothing else running, which a shared runner is not |

`docs/COMMANDS.md` has each command's options. CI never calls Magento, so a pull request that adds or changes a Magento request gets its recordings from the recording run (`magento-record.yml`, section 2) before CI can pass. Local Magento stays for trying things out and for the release check; no merge depends on it.

## 6. The brief

Every task session starts from a brief:

1. **The task:** its issue, and the roadmap task, spec, decisions and canvas boards to read.
2. **The area:** the files and folders it owns, and the other sessions' areas it must not touch.
3. **Done when:** the task's own checks, plus the performance budgets for a design task. A board element that would break a budget goes to the owner with its measured cost and an alternative, never into code blindly.
4. **Its D-numbers**, and its place in the merge order.
5. **These rules:**
   - Work in your own worktree and branch. Open one pull request with `Closes #N` and how it was verified. Set the issue to **In progress**, then **In review** (`tools/project_item.py`); never set Done.
   - Add your log entry file in `docs/log/`. Don't edit `STATUS.md` or the root `CLAUDE.md`. Only the coordinator merges.
   - Run `check:local --commit` during development. CI checks the pull request; fix what it finds.
   - Merge `origin/main` only when the coordinator says it is your turn.
   - No Claude attribution: no `Co-Authored-By` trailer in commits and no "Generated with Claude Code" line in pull requests (`.claude/settings.json` turns them off; a session started elsewhere follows it by hand).
   - At most two heavy local jobs at once, one of them on local Magento; the second with `--no-wait`.
   - Magento lane only: you alone change `magento/`, `Shubo_E2eFixtures`, the recordings and local Magento. After every run, put the stack back on `main`'s code (section 2).

## 7. The batch workflow

`.claude/workflows/batch.js` runs a light-lane batch as one Workflow. It needs the owner's opt-in, like every workflow. It takes the issue numbers and works as follows:

1. Plans file areas and a merge order. It refuses an issue that belongs in the Magento lane.
2. Builds each issue in a worktree agent that opens its pull request.
3. Reviews each pull request with a fresh `/code-review high` agent.
4. Has a fix agent resolve the threads and push.

Its agents bind their pull requests where the desktop app's tools reach them; the coordinator binds the rest. It returns a table of pull requests, their state and the merge order. A pull request whose review did not run is marked "not reviewed" and gets a fresh reviewer before it merges. The coordinator still merges, one at a time, by section 4. Magento-lane tasks never run in it.

## 8. Issue numbers

This repository started from a fresh history on 2026-12-08. Every issue and pull request number the private archive repository used is taken in this one by a placeholder that points to the archive, where the original issues and pull requests, with their discussion, are kept; the open ones were recreated under their own numbers. So a `#N` anywhere in the docs or code means the same task as before.

- **A placeholder for a finished archive issue** carries that issue's title, milestone and `bug` label, and sits in the project as Done with its Kind and Area, so each phase's milestone and the project count the work done before publishing. Its body names the archive issue. `tools/sync_roadmap_issues.py` finds a finished roadmap task by its title and never rewrites a closed issue.
- **A placeholder for an archive pull request** keeps the title "Archive #N", with no milestone, and is not in the project.
- **The project "M2 Storefront"** is linked to this repository. The archive's own items are archived in it (restorable from the project's archive), so the board shows this repository's issues only.

**Where to see progress:** each phase's milestone (closed against open issues), and the project's views "By phase" (grouped by milestone) and "Board" (by Status). A task's own progress is its issue, its pull request and its file in `docs/log/`.
