### 2026-12-21 — #648 The documents in line with the owner's words of 2026-12-21, STATUS and V1 with GitHub

**What was done.** Documents only; no check, workflow or ruleset changes.

- **D-217** quotes the owner's three messages of 2026-12-21 and amends D-185, D-187 and D-191 while v1 is open: the coordinator decides the design and wording questions of v1's tasks as recommended, there is no fixed number of open pull requests or sessions, and sessions run on `claude-opus-5-6`.
- **Where the old rule stood:** both `CLAUDE.md` files, `docs/GUARDRAILS.md` section 4, `docs/WORKFLOW.md` (sections 1 to 6, 9 and 10), spec 11 (sections 1 and 8), `docs/ROADMAP.md` (P7-8) and the coordinate skill. `docs/WORKFLOW.md` section 7 and `.claude/workflows/batch.js` state none of it.
- **`docs/V1.md`:** the milestone's 53 issues, 30 closed and 23 open; question 2 settled, question 3 asked of the owner; what the merged pull requests left for later.
- **`docs/STATUS.md`:** "Now", "In review", "Next", the critical path, the owner's answers and what waits on him.

**Read more narrowly than the words allow,** so the second reviewer can check it:
- "Budgets" stay the owner's, the performance budgets among them.
- A mask, waiver or `expected-fail` that follows from a choice is still a loosened check.
- The limit of four open pull requests returns after v1, because he gave v1 as the reason.
- If his permission is asked for a write to his canvas, that prompt stays his.
- A pull request that changes `magento/` runs the Magento check also when it is not the Magento lane's; before, only the lane could change `magento/`.

**After the second review** (five points, all taken): question 3 is open again, because what a v1 task must meet is the owner's; P7-8 says which waivers the coordinator decides; the owner's own edits of his artifacts still need his word; "repository settings" is named in each list of what stays his; the coordinate skill's authority names D-217.

**How it was verified:** the milestone, the open issues, the open pull requests, the batch check's log, the staging deploy, Vercel's status and the nightly run were read on GitHub with `gh api` on 2026-12-21, at about 22:30 UTC. The later list was compared with the open issues by a script: 47 later, 23 in v1 and 4 running make all 74. `corepack pnpm check:local --commit` (the static checks and the unit tests) passed in the cloud session.

**Later (no issue, `docs/V1.md` rule 2):**
- `.github/workflows/claude-code-review.yml` names the review's model itself, `claude-opus-5-5`. The owner's words cover future agents, but #648 changes no workflow.
- `docs/ROADMAP.md`'s P7-8 changed, (who decides a waiver), so `tools/sync_roadmap_issues.py` has to update #82's body, from the Mac.
