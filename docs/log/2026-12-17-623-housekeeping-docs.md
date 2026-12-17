### 2026-12-17 — #623 Housekeeping: the documents in line with GitHub, v1 in its milestone, and a tool for the project

**What was done.** The coordinator had moved every v1 issue into the milestone "v1" on 2026-12-17 at the owner's request. This pull request brings the documents in line with that:

- **D-200** amends D-191 (and D-028's and D-046's "phases are milestones"): v1's issues are in the milestone "v1". Every other issue keeps its phase's or pack's milestone, and the project's Status follows: Todo for v1, Backlog otherwise.
- **The phase-is-the-milestone wording** changed in the root `CLAUDE.md` (start of session, step 1; "Issues and the project") and `storefront/CLAUDE.md`, spec 00 section 6 item 9, `docs/ROADMAP.md`, `docs/WORKFLOW.md` (sections 6, 8 and 9) and `docs/COMMANDS.md`. The `/coordinate` skill changed too. The command that parsed the milestone's description is replaced by the plain milestone query.
- **`docs/V1.md`** has the milestone as the record and its 49 issues grouped as the description groups them. The first way not taken is marked as taken, with its costs, and the later list gets #552's unanswered proposals and #317's prerender error.
- **`docs/STATUS.md`** "Now" and "Next" are brought to `9faf316`.
- **`tools/project_housekeeping.py`** is new, with its tests in `tools/test_project_housekeeping.py`.

**Read on GitHub on 2026-12-17 (REST, `gh api`), not copied from the brief:**
- Milestone "v1" (12) holds 49 issues: 20 closed, 29 open.
- 16 of the 45 approved issues are closed, not 15 as the brief has it: #537, #544, #545, #547, #549, #550, #552, #553, #555, #568, #570, #576, #577, #584, #585, #592. The 4 issues that joined later (#606, #611, #616, #622) are also closed: 16 + 4 = 20.
- Milestones Phase 0, 1, 2 and 5 are closed. Phase 3 has 1 open issue, Phase 4 has 11, Phase 6 has 2 and Phase 7 has 8, matching the brief.
- There are 80 open issues: 29 in v1, 47 later (exactly the earlier later list's 47, all still open) and 4 running (#433, #490, #491, #623).
- `main` and `origin/staging` are both at `9faf316`.
- The open `needs-owner` v1 issues are #61, #75, #79, #379, #546 and #551. No issue has the label `blocked`.
- #490's top line (2026-12-17 00:30 UTC) says nothing waits on the owner.

**`tools/sync_roadmap_issues.py`, read in the code:** it sets a milestone only in `issue create` (`--milestone t["phase"]`); an existing issue gets `issue edit` with its title and body only. It finds a task's issue by its title, so a moved issue is still found. `current_phase()` takes the lowest "Phase N" milestone with an open issue, which is Phase 3 today (#356, later work). So a new Phase 3 task would get Todo, and `project_housekeeping.py` would set it back to Backlog. Every other new task gets Backlog. No change was made to it.

**How it was verified:**
- `python3 -m unittest discover -s tools -p 'test_*.py'`: 27 tests pass: the decision table, and `main()` with GitHub's reads stubbed (no writing call without `--apply`, none on an unknown or misspelt flag, only the planned ones with it). They cover Status by milestone and open pull request, In progress and In review kept, closed issues missing from the project listed and not added, "Batch check: …" and "Release check: …" issues as v1, follow-up titles not taking their task's fields (the review's findings on #624 and the coordinator's second review), Done never set, closed issues and open Done issues only listed, Kind and Area never overwritten, and filled from the roadmap ID or the `bug` label. One test parses the real `docs/ROADMAP.md`.
- **The tool's GitHub calls were not run.** A cloud session's `gh` refuses GraphQL, and the project needs the `project` scope. Run here, the tool stopped at the project read with its message, and nothing was changed.
- The GraphQL type `ProjectV2ItemFieldMultiSelectValue` and its `options { name }` were checked against GitHub's GraphQL reference, but not run.
- `corepack pnpm check:local --commit`: every step ok (lint, format, rules, secrets, typecheck, the design and GraphQL checks, Vitest 1887 of 1887).

**Later (no issue, `docs/V1.md` rule 2):**
- `sync_roadmap_issues.py`'s `current_phase()` still means "the earliest phase with open issues". With v1 in its own milestone it would make more sense to give Todo only to tasks the owner puts into v1. Left as is, because the housekeeping tool corrects it.
- `storefront/scripts/local-checks/release.mjs` files "Batch check: …" and "Release check: …" issues with no milestone. While v1 is open it could file them into the milestone "v1" itself. Until then the coordinator moves them, and the housekeeping tool already treats them as v1.
