### 2026-12-21 — #648 The documents in line with the owner's words of 2026-12-21, STATUS and V1 with GitHub

**What was done.** Documents only; no check, workflow or ruleset changes.

- **D-217** quotes the owner's three messages of 2026-12-21 and amends D-185, D-187 and D-191 while v1 is open: the coordinator decides the design and wording questions of v1's tasks as recommended, there is no fixed number of open pull requests or sessions, and sessions run on `claude-opus-5-6`.
- **Where the old rule stood:** both `CLAUDE.md` files, `docs/GUARDRAILS.md` section 4, `docs/WORKFLOW.md` (sections 1 to 6, 9 and 10), spec 11 (sections 1 and 8), `docs/ROADMAP.md` (P6-12, P7-8) and the coordinate skill. `docs/WORKFLOW.md` section 7 and `.claude/workflows/batch.js` state none of it.
- **`docs/V1.md`:** the milestone's 57 issues, 38 closed and 19 open; questions 1 to 4 settled, question 5 open; what the merged pull requests left for later.
- **`docs/STATUS.md`:** "Now", "In review", "Next", the critical path, the owner's answers and what waits on him.

**Read more narrowly than the words allow,** so the second reviewer can check it:
- "Budgets" stay the owner's, the performance budgets among them.
- A mask, waiver or `expected-fail` that follows from a choice is still a loosened check.
- The limit of four open pull requests returns after v1, because he gave v1 as the reason.
- If his permission is asked for a write to his canvas, that prompt stays his.
- A pull request that changes `magento/` runs the Magento check also when it is not the Magento lane's; before, only the lane could change `magento/`.

**After the second review** (five points; the one that let the coordinator decide some of P7-8's waivers was undone again after the next review): question 3 is open again, because what a v1 task must meet is the owner's; the owner's own edits of his artifacts still need his word; "repository settings" is named in each list of what stays his; the coordinate skill's authority names D-217.

**After the review workflow's findings:** the Magento lane's change is named as the coordinator's reading; one open pull request at a time changes the recordings, in the lane or not; code waits for the published and pulled board.

**The owner's answer on v1's edge** came the same day, relayed by the coordinator (its comment on #82): "i dont know u decide and u r main focus is closing and resolving all current sessions. I am going to sleep so work without me ok?" Questions 1, 3 and 4 and P7-8's waivers are written down as left to the coordinator by him, not as his own choice.

**How it was verified:** the milestone, the open issues, the open pull requests, the batch check's log, the staging deploy, Vercel's status and the nightly run were read on GitHub with `gh api` on 2026-12-21, and again on 2026-12-22 after the night's merges. The later list was compared with the open issues by a script: 47 later, 19 in v1 and 4 running make all 70. `corepack pnpm check:local --commit` (the static checks and the unit tests) passed in the cloud session.

**Later (no issue, `docs/V1.md` rule 2):**
- `docs/ROADMAP.md`'s P6-12 and P7-8 changed, so `tools/sync_roadmap_issues.py` has to update the bodies of #74 and #82, from the Mac.
- `.github/workflows/claude-code-review.yml` names the review's model itself, `claude-opus-5-5`. The owner's words cover future agents, but #648 changes no workflow.
