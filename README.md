# M2 Next.js storefront

A headless storefront product: Next.js 16 on Vercel in front of Magento Open Source 2.4.9, which it talks to only through GraphQL. Magento is also the CMS, edited visually through a Puck editor. One deployment and one Magento per shop, English first, market-neutral.

This repository is source-available, **not open source**: see [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Where to start

- [docs/PLAN.md](docs/PLAN.md): the overview.
- [docs/STATUS.md](docs/STATUS.md): where things stand and what is next.
- [docs/WORKFLOW.md](docs/WORKFLOW.md): how work runs, from the task to the merge.
- [docs/ROADMAP.md](docs/ROADMAP.md): the tasks, one GitHub issue each.
- [docs/specs/](docs/specs/): the design, one spec per area; [docs/DECISIONS.md](docs/DECISIONS.md): why.
- [CLAUDE.md](CLAUDE.md): the rules every change keeps; [docs/COMMANDS.md](docs/COMMANDS.md): the commands; [docs/GUARDRAILS.md](docs/GUARDRAILS.md): where a session's own authority ends.

`storefront/` is the Next.js app and `magento/` the Magento project with its Docker stack and modules. `magento/README.md` says how to run Magento locally, and `docs/COMMANDS.md` lists the storefront's commands.

## Issue numbers

Issues and pull requests up to the private archive's last number were made before this repository was published. Each number has a closed placeholder here that points to the private archive repository. An issue still open then was recreated under its own number. A `#N` in the documents or code means the same item either way.
