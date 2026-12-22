# M2 Next.js — project instructions

A market-neutral ecommerce storefront product: **Next.js 16.4 on Vercel** in front of **Magento Open Source 2.4.9** (GraphQL only), sold to shops anywhere, one deployment and one Magento per shop (D-036). Magento is also the CMS. Checkout uses Magento's built-in methods behind payment and shipping adapters, plus one global payment provider; English first. Georgia-specific work (Flitt, Quickshipper, the Georgian address form and locale) is a unscheduled pack, not scheduled.

The work spans many sessions, possibly on different models. **The documents in `docs/` are the source of truth between sessions** for what to build and how; **GitHub issues** in `shubooff/magento-next-storefront` are the source of truth for which tasks are done. Do not rely on memory of earlier sessions, and do not re-decide what `docs/DECISIONS.md` already settles.

## Start of every session

1. Read `docs/STATUS.md` (where things stand, what is next, what is waiting on the owner; the session log is one file per entry in `docs/log/`, read only the entries a task cites; `docs/STATUS-LOG.md` holds the entries up to 2026-11-27), and list the open issues of the milestone being worked: while v1 is open, that is the milestone "v1" (`gh issue list --state open --milestone v1`; from a cloud session `gh api "repos/shubooff/magento-next-storefront/issues?milestone=12&state=open&per_page=100"`, skipping entries with a `pull_request` key). While v1 is open, also read `docs/V1.md`: only its issues are worked on, besides a broken `main` or staging and security (levels 1 and 2 of `docs/WORKFLOW.md` section 9; D-191, D-200).
2. Read the next task in `docs/ROADMAP.md` whose issue is open, or the group of tasks `STATUS.md` says can be worked in any order (the roadmap has no checkboxes, D-028). Then read the spec it names in `docs/specs/` and the decisions listed in that spec's header (`docs/DECISIONS.md`). A task that builds a screen also names its pages of the wireframe canvas ("*Canvas:*"; spec 07 section 9.1): read those boards. The boards are the target, matched by tests (D-092, spec 11); a design change follows spec 11 section 8's checklist.
3. Read `docs/specs/00-conventions.md` before writing code. `docs/PLAN.md` is the overview if you need orientation. A session that coordinates others reads `docs/WORKFLOW.md` and uses the `/coordinate` skill.

## End of every session

1. Each task goes through a pull request from its own branch, with `Closes #<number>` and how it was verified in the description (spec 00, section 6; D-031). Watch the pull request: in the desktop app, bind it and turn Auto-fix on; in a cloud session, subscribe to its activity (`docs/WORKFLOW.md`, section 3). The Claude review workflow comments on it, and the session fixes what it finds. The coordinator merges, one at a time (`docs/WORKFLOW.md`, D-140). Open a new issue for any bug or gap found that is not fixed in this session, and add it to the project ("Issues and the project" below). While v1 is open (D-191, `docs/V1.md`), that applies only to a real bug inside v1. Write anything else under "Later" in the pull request and the log entry, and open no issue for it. A security problem, or a broken `main` or staging, is always filed and told to the coordinator at once (`docs/WORKFLOW.md` section 9, levels 1 and 2), whatever v1 says.
2. Add the session log entry as a new file, `docs/log/YYYY-MM-DD-<slug>.md` (format in `docs/log/README.md`), saying what was done and **how it was verified** (unit test, browser test against local Magento, deployed preview, or not verified). Never edit another entry's file, and never add entries to `docs/STATUS-LOG.md` (D-124). Update `docs/STATUS.md` only when the plan changes: what is next, the order, or what waits on the owner. A task's own progress lives in its issue, its pull request and its log file, so two pull requests don't both edit `STATUS.md`. After merging `main` into a branch that added its entry to `STATUS-LOG.md`, move that entry into its own file in `docs/log/`.
3. If the design changed, update the spec in the same change, and add an entry to `docs/DECISIONS.md` for anything architectural. A decision is changed by a new entry that supersedes the old one.

## Issues and the project

Every issue is in the user-owned GitHub Project **M2 Storefront**, <https://github.com/users/shubooff/projects/3> (D-046). Its fields: **Status** (Backlog, Todo, In progress, In review, Done), **Kind** (Task, Proof, Bug, Owner, Chore), **Area** (Storefront, Magento, Design, Docs, CI, Hosting; several allowed). The milestone is the issue's phase or unscheduled pack, except that every v1 issue is in the milestone "v1" (D-200); a v1 issue's phase is read from its roadmap ID (P6-…, P7-…) or its Area. The only labels in use are `needs-owner` and `bug`, and Duet's `blocked`, `duet-stop` and `research` (`docs/WORKFLOW.md`, sections 9 and 10). `python3 tools/project_item.py <issue> --status … [--kind …] [--area a,b]` adds an issue to the project and sets its fields (`gh` needs the `project` scope).

- Starting a task: set its issue to **In progress**.
- Opening its pull request: set it to **In review**. **Done** is set by the project's workflows when the issue closes or the pull request merges; never set Done by hand, because the project's auto-close workflow then closes the issue.
- A new bug or gap (while v1 is open, only a real bug inside v1, and anything else goes under "Later" in the pull request and the log entry; `docs/V1.md`, D-191; a security problem, or a broken `main` or staging, is always filed and told to the coordinator at once, whatever v1 says): open the issue (the `bug` label only for something that is wrong; the milestone "v1" for a real bug inside v1, otherwise its phase's or pack's milestone if it belongs to one), then add it with Kind **Bug** (or **Task** for a follow-up check), its Area, and Status **Todo** if it is in the milestone "v1", otherwise **Backlog** (D-200).
- New roadmap tasks: `tools/sync_roadmap_issues.py` adds them with their fields, in their phase's milestone. One the owner puts into v1 is moved into the milestone "v1" by the coordinator (D-200).
- Drift between the issues and the project: `python3 tools/project_housekeeping.py` lists it, and with `--apply` corrects it. The owner runs it, on his Mac, since it needs the `project` scope; it is no session's step (`docs/COMMANDS.md`).

## Rules that are never broken

1. **Customer-specific data never enters a cached function** (`'use cache…'`), as an argument or otherwise.
2. `cookies()` and `headers()` are read only in `storefront/lib/session/`.
3. Every cached read is `'use cache: remote'` with an explicit `cacheLife` profile and at least one tag helper from `lib/cache/tags.ts` (spec 00 rule 4). Functions named `get*` are cached; functions named `fetch*` call Magento.
4. The browser never calls Magento. Mutations from the browser are Server Actions, or one of the route handlers the specs name (`/editor/enter`, `/editor/api/upload`, `/account/downloads/file/<key>`, `/api/revalidate`); every one validates its input with a strict Zod schema and re-reads the session or verifies its signature, and the ones the browser posts to (`/editor/api/upload`, `/account/downloads/file/<key>`) check `Origin`. The e-mail links that act on a GET are the account confirmation `/customer/account/confirm` and the newsletter's `/newsletter/subscriber/confirm/…` and `/newsletter/subscriber/unsubscribe/…`: each has a strict Zod schema on what the link carries and Magento's key or code as its signature. (D-054, D-085, D-089, D-097, D-116, D-136, D-177.)
5. The storefront never computes prices, totals, stock or tax. Magento does.
6. Magento's URL space (its redirects and unknown URLs) is resolved in `proxy.ts`, so status codes are real.
7. `placeOrder` is never retried automatically and never sent while an earlier attempt's outcome is unknown.
8. No `loading.tsx`. No importing `next/link` outside the Link wrapper. No `process.env` outside `lib/config/env.ts` and tool config files.
9. **A local reference store, if `CLAUDE.local.md` names one, is read-only.** Reading its source, docs and `README.md` is allowed. Never modify it, never run its containers or any command inside it, never read its `.env`, `auth.json` or `app/etc/env.php`.
10. Never commit secrets. Commit only when the owner asks, or on a pull request the session watches (Auto-fix on, or a cloud session subscribed to it). Never commit directly to `main`.

The full rule list, with what enforces each rule, is in `docs/specs/00-conventions.md`, section 4. `storefront/CLAUDE.md` repeats it with the same numbers for sessions and reviews working in `storefront/`; change both together.

## The owner's standing rules

Set by the owner on 2026-12-13 (D-185). They bind every session, and the coordinator puts them into every brief. They are not numbered, so they are not read as rules of the list above, which is spec 00's.

- **Design first, then code.** A design change goes into the design first: the canvas and design system artifacts (spec 11 section 8). Code follows only after the owner has approved the changed design. A design change is anything a shopper or an editor would see or use differently from the approved boards: layout, type, colour, copy, states, motion, actions, and any page, element or state that no board draws, unless spec 11 section 1 item 6 names the design system's rule that produces it; when in doubt, it is a design change and is asked for. A fix that makes the code match an approved board is not a design change, as long as the board, its reference, the manifest and its waivers stay as they are: changing any of those to make the code match is a design change. The editor's own workspace (Puck's interface, spec 04) has no board: a change to what it shows is proposed in words, and the owner says whether it is drawn first.
- **Magento 2 core behaviour is not changed without the owner's approval.** Propose it; do not make it. Core behaviour is what stock Magento does for a real shop; a plugin, preference, observer, patch or configuration value that changes it is a change of core behaviour. A configuration value counts when it turns a stock feature off or makes it behave otherwise; a shop's ordinary set-up (its stores, locale, currency, URL format, and turning on Magento's own built-in methods and features) does not. When in doubt, it is asked for. An addition beside core that leaves stock behaviour as it was (a new GraphQL field, REST route, table or module of our own) is not. Test fixtures and demo content are not either, but only where their code cannot run for a real shop: the module is not installed there, or the path is behind the test token and does nothing without it. A plugin, preference or patch that is active wherever its module is enabled is core behaviour, whatever the module is called. The audit document of #551 names our existing additions; this rule, not the audit, decides which is which. An Adobe security patch (`magento/patches/`) is the one change of core behaviour built before approval: it is made and merged as `docs/WORKFLOW.md` section 3, step 7 has it, and waits for the owner's go-ahead before it reaches staging.

**How approval is asked for:** the session writes the proposal on the task's issue (for a design change, with the link of the artifact that shows it, or the change in words) and labels the issue `needs-owner`, and `blocked` while the task cannot be finished without the answer; it tells the coordinator, who adds a line to the Owner inbox (#490) that points to it (a session working without a coordinator adds the line itself). The session does not make the change meanwhile, and carries on with the work that does not depend on the answer.

**While v1 is open, the coordinator decides the design and wording questions of v1's tasks, as recommended (D-217).** The owner's words of 2026-12-21: "for v1 version I want to choose stuff like that as recommended. dont ask me or show me examples. u choose recommended approaches". For those questions the coordinator's recorded choice takes the place of the owner's approval in the first rule above, and nothing else changes:

- The session posts the question and its recommendation on the task's issue and tells the coordinator, with no `needs-owner` label, no inbox line and no picture page. The coordinator records the choice on the issue, checks it, and publishes the approved files to the owner's artifacts (the canvas, the design system; spec 11 section 8.1). Design still comes before code: the session builds nothing that depends on the question before the choice is recorded and, where a board changes, the changed board is published and pulled (spec 11 section 8), and the boards stay the target.
- A choice loosens no check by itself: a mask, a waiver, an `expected-fail` or a changed test that follows from it is still named under "Loosened checks" and reviewed as one.
- Still the owner's, and asked for as above: a change of Magento 2 core behaviour (the second rule), budgets (performance budgets too), money, accounts, secrets, repository settings, DNS, production, moving an item into or out of v1, and what a v1 task must meet (its "done when").
- After v1, the two rules hold as written, unless he says otherwise.

## Next.js 16.4 is newer than your training data

Before using `ensureStatic`, `'use cache: remote'`, `cacheLife`, `cacheTag`, `revalidateTag(tag, profile)`, `updateTag`, `refresh`, `next/root-params`, `proxy.ts`, `partialPrefetching` or `unstable_rethrow`, read the installed documentation in `storefront/node_modules/next/dist/docs/`. Do not write these APIs from memory. That folder exists only after task P0-1 has installed Next.js; P0-1 itself scaffolds first, then reads it. The same applies to Puck (`@puckeditor/core`): read its installed README and docs first. Puck is pinned exactly in `storefront/package.json`, and its dependency `@puckeditor/cli` (which core asks for as `latest`, a canary tag) through `overrides` in `storefront/pnpm-workspace.yaml`; upgrade one minor at a time, with the editor browser tests (spec 04 section 6).

## Honesty about verification

- Never say something works unless it was run. Say what a check ran against: mocks, local Magento, or a deployed preview.
- Never claim a measured improvement from reading code.
- Everything in `docs/specs/` is design until the issue of the roadmap task that builds it is closed.

## Layout

```
docs/          PLAN, ROADMAP, STATUS, V1 (the finish line and the later list), WORKFLOW (how sessions work together), GUARDRAILS (where a session's own authority ends), COMMANDS, log/ (the session log, one file per entry), STATUS-LOG (the log up to 2026-11-27), DECISIONS, specs/, research/
tools/         sync_roadmap_issues.py (roadmap → GitHub issues), enforce-guardrails.sh (the owner's GitHub settings), cloud-setup.sh (a cloud session's set-up)
storefront/    the Next.js app (its own CLAUDE.md: the full rule list)
package.json   names only the pnpm version, for Vercel's Corepack (spec 09, section 6)
magento/       the Magento project, Docker stack and custom modules
```

## Environment notes

Machine-specific notes (the owner's paths, tools and accounts) are in `CLAUDE.local.md`, which is git-ignored. The project's own set-up:

- macOS on Apple Silicon. Docker is Rancher Desktop (`DOCKER_HOST` is exported in the shell); do not assume Docker Desktop's socket.
- Node 24 through nvm; pnpm through Corepack with the version pinned in `storefront/package.json`. The root `package.json` names the same version for Vercel's Corepack (spec 09, section 6); change both together.
- A cloud session (claude.ai/code) starts with Node 22, one commit of history and no `.env.local`: run `tools/cloud-setup.sh` once, at the start (#471). It installs Node 24, fetches the history, starts the kv on port 6380, writes `storefront/.env.local` with CI's variables (no Magento behind them) and installs the dependencies; `corepack pnpm check:local --commit` then passes there. The browser and design tests stay CI's: a cloud session gets neither Playwright's browsers nor the Docker images.
- Local hostnames (add to `/etc/hosts` → `127.0.0.1`): `shop.test` (storefront), `api.shop.test` (Magento through Varnish), `admin.shop.test`. Payment providers' embedded forms often refuse `localhost`, so a real hostname is used.
- The project path contains a space (`M2 Next.js`): always quote paths.
- Staging's server, its address and how sessions reach it are in `CLAUDE.local.md` (git-ignored, on the owner's machine only; the repository never names real infrastructure). The commands (`docs/COMMANDS.md`) write the SSH host as `<staging-ssh>`. Never print the server's `magento/.env` or `~/.composer/auth.json`.

## Commands

The commands, with their options, are in [`docs/COMMANDS.md`](docs/COMMANDS.md), imported here so that every session has them: @docs/COMMANDS.md

They are in their own file so that a new command needs no guarded path's second review: this file is a guarded path (`docs/GUARDRAILS.md`, D-159, D-173). Add the real commands there as they come into existence, and keep that file current. It holds commands only: a rule or a permission goes in this file, and one written there binds no session.
