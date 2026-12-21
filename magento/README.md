# Magento (local development, staging and production)

Magento Open Source 2.4.9 behind the storefront, run in Docker. Design: `docs/specs/08-magento-backend.md`.

## First run

1. **Access keys.** Put the `repo.magento.com` keys in Composer's own `auth.json` on the host, mode 600, or in `COMPOSER_AUTH`. They are never kept in this repository; `cli/setup` and `cli/docker/composer` hand them to the container through the environment and never print them.

   ```json
   { "http-basic": { "repo.magento.com": { "username": "<public key>", "password": "<private key>" } } }
   ```

   **GitHub token.** The demo catalogue is a private Composer package (`shubo/module-sample-catalog` from `shubooff/magento2-sample-catalog`, D-047), so Composer also needs a GitHub token that can read that repository. Add it to the same `auth.json` once, from `magento/` (the script reads the token from stdin, writes it with mode 600 and never prints it):

   ```bash
   gh auth token | cli/github-token
   ```

   A fine-grained token with read-only *Contents* on that one repository is narrower than the `gh` token: copy it, then run `pbpaste | cli/github-token`. Without a token, `cli/setup` stops and names this step.

2. **Hostnames.** Add to `/etc/hosts`:

   ```
   127.0.0.1 shop.test api.shop.test admin.shop.test
   ```

3. **Docker.** Any Docker engine with Compose v2 (on this Mac: Rancher Desktop through the exported `DOCKER_HOST`). All images have arm64 builds.

4. Run `cli/setup` from `magento/`. It creates `.env` from `.env.example` with random secrets, builds the PHP image, installs the Composer packages, installs Magento, applies the headless configuration of spec 08 section 2 and the store settings from `.env` (locale, currency, country, and `STORE_NAME`, the shop's name in the header), installs the demo catalogue (`Shubo_SampleCatalog`, below), the demo's CMS content (`Shubo_DemoContent`) and the browser-test fixtures (`Shubo_E2eFixtures`), then starts everything. Run it again at any time: it upgrades instead of installing, and re-applies the configuration. If an install stopped partway (`app/etc/env.php` without an install date), the next run stops and prints the reset: `cli/docker/compose down -v && git clean -xfd -e .env . && cli/setup` from `magento/`. The admin values in `.env` are used only at install.

## What runs

| Service | Host address | Notes |
|---|---|---|
| `edge` | `http://api.shop.test:8180` | The API host. Every path except `/media/`, `/static/` and the resizer's `/img/` needs the `X-Origin-Secret` header (`ORIGIN_SECRET` in `.env`), which it strips before Varnish. |
| `varnish` | internal | Varnish 7.7 with Magento's VCL (`docker/varnish/default.vcl`) |
| `web` | `http://admin.shop.test:8181/<ADMIN_FRONTNAME>` | nginx with Magento's `nginx.conf.sample`. The admin listener bypasses edge and Varnish and refuses `/graphql`, `/rest` and `/soap` (with 403, which Magento's `nginx.conf.sample` shows as its 404 page). |
| `php`, `cron` | internal | PHP 8.5 FPM as the host user; `cron` runs `bin/magento cron:run` every minute. Both reach the host's storefront as `shop.test`. |
| `db` | internal | MariaDB 11.4: `magento`, plus `magento_integration_tests` for `cli/test` |
| `search` | internal | OpenSearch 3, single node |
| `cache` | internal | Valkey 8: Magento's cache and sessions |
| `mail` | `http://127.0.0.1:8125` | Mailpit; Magento sends everything there |
| `img` | internal | imgproxy 4: the image resizer, reading `pub/media` read-only; reached only through `edge` at `/img/<width>/<path under /media/>`, whose responses `edge` caches for 31 days |
| `kv` | `redis://127.0.0.1:6380` | Valkey 8 for the **storefront** (not used by Magento) |

The ports differ from the reference store's (8080, 8025) so both stacks can run at once; change them in `.env`.

Networks: `edge` is on `10.88.11.0/24` with Varnish and `img` (and on staging the TLS front); everything else is on `10.88.10.0/24`. `php`, `web`, `varnish` and `img` have fixed addresses below `.128` (dynamic ones are above), because nginx and Varnish resolve those names once at start: a recreated container keeps its address, so nothing behind it goes stale.

Admin sign-in: user, password and the Google Authenticator secret (`ADMIN_TOTP_SECRET`, base32) are in `.env`. With `ADMIN_TWO_FACTOR=off` in `.env` (local only; `cli/setup` refuses it on staging), `cli/setup` switches the two-factor modules off in the git-ignored `app/etc/env.php`, so the admin signs in with user and password alone (`off`, `false`, `no` or `0`). `setup:upgrade` would copy that override into the committed `config.php`, so `cli/setup` removes it before its upgrade and sets it again afterwards, and puts back a `config.php` that a manual `setup:upgrade` left with the modules off. Run `setup:upgrade` through `cli/setup` while it is off, and never commit a `config.php` with `Magento_TwoFactorAuth` at 0. Back to two-factor: remove the setting and run `cli/setup`. To change the admin path of an installed Magento: `cli/docker/magento setup:config:set --backend-frontname=<path> -n` and the same value as `ADMIN_FRONTNAME` in `.env`.

## Commands

Run from `magento/`:

- `cli/setup` — install or update, as above.
- `cli/patches status` / `cli/patches apply` / `cli/patches remove` — Adobe's security patches (`patches/`, D-125): the patch level and whether `vendor/` has the whole series; apply what it lacks without the rest of setup (local only); put back Composer's code (the staging rollback below). `cli/setup` applies them on every run, after `composer install` and once `cron` has stopped.
- `cli/test [unit|integration] [phpunit arguments]` — PHPUnit for the custom modules (`app/code/Shubo/*/Test/Unit`, `Test/Integration`) and the smoke test in `dev/tests/integration/testsuite/Shubo/`, inside the `php` container. Integration tests use the second database; the first run installs Magento there and takes several minutes.
- `cli/docker/magento <command>` — `bin/magento`.
- `cli/docker/composer <command>` — Composer, with the access keys.
- `cli/docker/compose <arguments>` — `docker compose` with this stack's files; on a server plain `docker compose` misses the overlay.
- `cli/production/check` / `cli/production/rehearse` — production's checks, and its set-up without a server ("Production server", below).
- `cli/docker/shell` — a shell in the `php` container.
- `cli/docker/db` — the MariaDB client on Magento's database.
- `docker compose down` stops the stack; `docker compose down -v` also deletes every volume.
- Reinstall Magento from clean while keeping the storefront's `kv` running (what P1-15 did): `docker compose stop cron edge img varnish web php mail cache search db && docker compose rm -f cron edge img varnish web php mail cache search db && docker volume rm m2next_db m2next_search && rm app/etc/env.php && cli/setup`.
- `cli/docker/magento shubo:sample-catalog:install` / `shubo:sample-catalog:verify` — the demo catalogue (below).
- `cli/docker/magento shubo:demo-content:install [--reset]` — the demo's CMS content (below); `--reset` puts back its own content.
- `cli/docker/magento shubo:nextcache:status` / `shubo:nextcache:send <tag…> | --all` / `shubo:nextcache:drain [--once] [--retry-now] [--max-runtime=<s>]` — the cache bridge (below). Its log is `var/log/shubo_nextcache.log`.
- `cli/docker/magento shubo:e2e-fixtures:install [--reset | --remove]` — the browser-test fixtures (below): install or update and reset price and stock; `--reset` only puts the fixture products' price and stock back and enables them again; `--remove` deletes them all.
- Catalogue-rule prices and the storefront's recordings (#446, D-151): Magento's catalogue rules reach the price index only through the nightly job `catalogrule_apply_all` (01:00 in the store's time zone), which marks the rule index invalid for the every-minute `indexer_reindex_all_invalid` to rebuild. A local stack that was stopped at that hour keeps the dates it last indexed, and once they run out a product shows no rule price. So `pnpm fixtures:record` (in `storefront/`) first calls `POST /rest/V1/shubo-e2e/catalog-rule-prices`, which marks the rule index invalid as the nightly job does, and waits (up to 5 minutes, about one in practice) until `cron` has rebuilt it and the price and search indexes that depend on it; a recording can no longer lose a rule price, and it stops if `cron` is not running. The rebuild is left to `cron` on purpose: in a web API request Magento lacks the `crontab`/`adminhtml` plugin that adds a configurable product's children to a rule, and their rule prices would be lost. By hand: `cli/docker/magento indexer:reindex catalogrule_rule catalogrule_product catalog_product_price` (the CLI runs in the `adminhtml` area, so it keeps them). Staging's cron runs every minute, so its rule job runs nightly (checked 2026-12-10: its index held yesterday to tomorrow).
- `gh auth token | cli/github-token` — once per machine: the GitHub token Composer needs for the private catalogue package (First run, step 1).
- On GitHub: the batch check, the recording runs and the Magento check of a pull request (below, "Magento on GitHub Actions").

## Varnish

`docker/varnish/default.vcl` was generated by Magento and is committed:

```
cli/docker/magento varnish:vcl:generate --export-version=7 --backend-host=web --backend-port=8080 \
  --access-list=php --grace-period=300 --output-file=var/default.vcl
```

It is no longer the plain generated file. Two changes are ours, and a regenerated file (after a Magento upgrade) needs both again:

- The purge ACL is replaced with the internal network's subnet (`"10.88.10.0"/24`, fixed in `compose.yaml`), because hostnames in an ACL are resolved once when Varnish starts and go stale when containers get new addresses. `edge` sits on its own network (`10.88.11.0/24`), so nothing arriving through the API host can purge.
- In `vcl_backend_response`, `if (bereq.is_bgfetch && beresp.status >= 500) { return (abandon); }` goes just before the "cache only successfully responses" block (#116). Without it, a background fetch during maintenance stores the error as an uncacheable object that hides the stale copy, so grace covers one request instead of 300 s.

Its health probe (`/health_check.php`) is used unchanged. Varnish reads the file through a single-file bind mount: an editor that replaces the file (a new inode) leaves the container on the old one, so after editing it run `docker compose restart varnish`, which also empties the cache.

## Custom modules

The project's own modules (spec 08 section 3) go in `app/code/Shubo/`. One is a Composer package instead:

| Module | Where | What it does |
|---|---|---|
| `Shubo_NextCache` | `app/code/Shubo/NextCache` | The cache-tag bridge (spec 08 section 4, D-054): collects Magento's cache tags into an outbox and a cron worker sends them, signed, to the storefront's `/api/revalidate`. `cli/setup` enables it and points its first target at `${STOREFRONT_URL}api/revalidate`, signed with `REVALIDATE_HMAC_SECRET` from `.env`; copy that value to `REVALIDATE_HMAC_SECRET` in `storefront/.env.local`. While no storefront runs on port 3000 the target fails and backs off (up to 30 minutes, suspended after 24 hours); `shubo:nextcache:drain --once --retry-now` sends at once once it is up. Details in its `README.md`. |
| `Shubo_HeadlessGraphQl` | `app/code/Shubo/HeadlessGraphQl` | GraphQL the storefront needs that core lacks (spec 08 section 5). Phase 1: a hop limit for `route` (a rewrite loop answers `graphql-no-such-entity` instead of holding a PHP worker), and `route` answers `null` for the store's 404 CMS page and a redirect to the root for the home page's own path. Since #149, a depth limit on related, upsell and cross-sell products (at most 2 nested levels, in every mode). Enabled by `setup:upgrade` from `app/etc/config.php`. Details in its `README.md`. |
| `Shubo_Downloads` | `app/code/Shubo/Downloads` | A customer's purchased downloadable links (#441, D-177): `POST /shubo-downloads/link/download` with `id=<link_hash>` and the customer's token, which serves only that customer's own link, with Magento's rules for its status and downloads left, counts the download as Magento's own controller does and streams the file; and `title`, `link_title`, `link_hash` on `customerDownloadableProducts`. The storefront's `/account/downloads/file/<key>` is its only caller. Enabled by `setup:upgrade` from `app/etc/config.php`. Details in its `README.md`. |
| `Shubo_E2eFixtures` | `app/code/Shubo/E2eFixtures` | Browser-test data and test-only control routes (spec 10 sections 1 and 2, D-057): products with `E2E-` SKUs of every type, the `e2e` categories, custom rewrites (two redirects to a product, an alias, and broken ones on purpose: a loop and rewrites to a path without an entity), CMS pages and blocks for the CMS tests, cart fixtures (customers, a coupon, the boards' carts), an account's order, and REST routes under `/rest/V1/shubo-e2e/` that need the `X-E2E-Token` header. `cli/setup` writes the token from `E2E_CONTROL_TOKEN` in `.env` and runs `shubo:e2e-fixtures:install` after the catalogue, whose attributes it reuses. Never enabled in production (`cli/setup` disables it there, "Production server"). Details in its `README.md`. |
| `Shubo_Content` | `app/code/Shubo/Content` | Block trees for CMS pages and blocks (spec 04 sections 3.1, 3.3 and 3.4, D-081; task P3-1): the document, revision and editor-session tables, the document service (draft, publish, discard, revisions, restore, with a lock version), its permissions under core's CMS resources, a daily revision prune, delete observers, the editor's REST routes under `/rest/V1/shubo-content/`, which need the storefront's signature (`shubo_content/editor/hmac_secret`, which `cli/setup` sets from `EDITOR_HMAC_SECRET` in `.env`; copy that value to `EDITOR_HMAC_SECRET` in `storefront/.env.local`) and an editor session, and the admin hand-off (task P3-3, D-085): "Edit visually" on saved page and block forms, the launch controller, the one-time entry code and its exchange, and the hidden content field; the image upload (P3-7), the visual-first admin (P3-12) and the Shop areas page with the slot blocks' protection (P3-13). Details in its `README.md`. |
| `Shubo_ContentGraphQl` | `app/code/Shubo/ContentGraphQl` | The published block trees in GraphQL (spec 04 section 3.2, D-083; task P3-2): `page_id`, `block_id`, `blocks_json`, `blocks_version`, `blocks_revision` and `updated_at` on `CmsPage` and `CmsBlock` through `cmsPage`, `cmsBlocks` and `route`, never a draft; the product attribute `content_block` (a data patch) and `ProductInterface.content_block`, with the block's cache tags; `cmsBlocks` answers with the store view's own block first (D-119). Enabled by `setup:upgrade`. Details in its `README.md`. |
| `Shubo_DemoContent` | `app/code/Shubo/DemoContent` | The demo shop's CMS content (P3-9, D-096): the home page's block tree, the `storefront-*` slot blocks, a terms page and the trees of the demo's text pages. Demo only: `cli/setup` runs `shubo:demo-content:install` right after the catalogue, and a shop's own setup never does. Details in its `README.md`. |
| `Shubo_SampleCatalog` | `vendor/shubo/module-sample-catalog`, from the private repository `shubooff/magento2-sample-catalog` (D-047), required at `^0.3.1` | The demo shop's fashion and apparel catalogue and content (spec 08 section 7, D-044). Details in that repository's `README.md`. `cli/setup` runs `shubo:sample-catalog:install` on every run; the demo customers' password is `SAMPLE_CUSTOMER_PASSWORD` in `.env`. A new catalogue version: tag it there, then `cli/docker/composer update shubo/module-sample-catalog` here. `cli/test` runs its unit and integration tests from `vendor/`. |

After changing a module's `di.xml`, clean both `config` and `compiled_config` (`cli/docker/magento cache:clean config compiled_config`): plugin lists are cached under `compiled_config`, so `cache:clean config` alone leaves php-fpm on the old plugin list while `bin/magento` (which may build a fresh one) already shows the new plugin (found in #149).

Magento's sample data is not installed (D-044). The owner's modules from the reference store are copied only by the unscheduled packs (analytics: D-037; Georgia: D-036), which record their commits here.

## What is committed

`composer.json`, `composer.lock`, `compose.yaml`, `compose.staging.yaml` and `compose.production.yaml`, `app/etc/config.php`, `app/code/`, Adobe's security patches (`patches/`, below), the Docker and CLI files, and the integration-test files in `dev/tests/integration/`. Everything Composer deploys (`vendor/`, `bin/`, `pub/`, `lib/`, `setup/`, the rest of `app/etc/` and `dev/`) and everything generated (`.env`, `app/etc/env.php`, `generated/`, `var/`, `pub/media/`, `pub/static/`) is git-ignored (`magento/.gitignore`).

## Magento on GitHub Actions

The batch check, the recording runs and the Magento check install this same stack on a GitHub-hosted runner (D-156, #454): `.github/actions/magento-stack` runs `cli/setup` as on the Mac, then writes `storefront/.env.local` from `.env`. Three workflows use it, all started by hand from `main` and never by a pull request:

- `.github/workflows/magento-batch.yml`, the batch check (`check:local --batch`; `docs/WORKFLOW.md` section 3): `gh workflow run magento-batch.yml --ref main -f since=<main before the batch>`. `-f file=false` keeps the results off GitHub (`--no-github`); `-f dry-run=true` prints the plan without Magento.
- `.github/workflows/magento-record.yml`, the recordings (`fixtures:record`; `docs/WORKFLOW.md` section 2): `gh workflow run magento-record.yml --ref main -f branch=<branch>`. It records with the branch's code and, when every spec passed, pushes the changed recordings to the branch as one commit, so its pull request's CI runs on them. `-f prune=true` adds `--prune`; with `-f push=false`, or when a spec failed, the recordings are only in the run's artifact `recordings` (`gh run download <run> -n recordings`, then `git apply --index recordings.diff`); `-f dry-run=true` checks the branch only.
- `.github/workflows/magento-pr-check.yml`, the Magento check of a pull request (`check:local` for a branch; `docs/WORKFLOW.md` section 2, D-169): `gh workflow run magento-pr-check.yml --ref main -f branch=<branch>`. It runs `check:local --base origin/main` with the branch's code: the static checks, the unit tests, and the local-Magento specs and Magento's PHPUnit the branch's diff selects, within `-f budget=<minutes>` (default 10). Its summary carries `check:local`'s table, and the artifact `magento-check` the step logs. It pushes nothing and files nothing; `-f dry-run=true` prints the plan without Magento. The same refusals as the recording run's.

**The snapshot.** A cold install takes most of an hour, nearly all of it the demo catalogue, so the batch check saves the installed stack in the Actions cache and later runs start from it (`cli/setup` then upgrades and installs the fixtures, as a second local run does). A cache saved on `main` can be restored by any run in the repository, a fork's pull request included, so the snapshot is encrypted with `STACK_SNAPSHOT_KEY`: it holds the private catalogue package, its data and the run's generated secrets. Any job of a run on `main` can also write to `main`'s cache, a recording run or a Magento check whose branch code has run included, so a snapshot is used only when it is signed by `STACK_SNAPSHOT_SIGNING_KEY`, which only the batch check has; anything else is refused and the run installs cold. Recording runs and Magento checks only restore it. It is keyed by a fingerprint of the two keys and by `composer.lock`, `patches/`, `compose.yaml` and `docker/`; a change to one of those files starts from the newest older snapshot, and a rotated key starts a new series (the first batch check after it installs cold).

**Trust.** The workflows have no trigger but `workflow_dispatch`, which only the repository's collaborators can use. Each job enters its own environment, each admitting `main` alone, so a job that runs a branch's code holds no secret it does not need, even if that code reads the runner's memory as root (the runner's user has `sudo`):

- `magento-batch`: the batch check, which runs `main`'s code alone, with `COMPOSER_AUTH`, `STACK_SNAPSHOT_KEY`, `STACK_SNAPSHOT_SIGNING_KEY`, the variable `STACK_SNAPSHOT_PUBLIC_KEY`, and no token of the owner's (D-163). It restores no cache but the signed snapshot, and installs the storefront's packages without the pnpm store's cache: any job of a run on `main` can write to `main`'s cache.
- `magento-record`: a recording run's job `record`, and the Magento check's job `magento check`, which run the named branch's code. It holds `COMPOSER_AUTH`, `STACK_SNAPSHOT_KEY` and the public key. `COMPOSER_AUTH`'s keys are read-only (the `repo.magento.com` keys and the catalogue's read-only token); the check of the stack action's first step and `cli/setup` see it, and in those jobs that is the branch's own `cli/setup`, so the branch's code could read them, and `STACK_SNAPSHOT_KEY` too, though the stack action uses it in a step that runs none of the branch's code (the branch's `compose.yaml` runs only after, without it). Neither job saves a snapshot or saves or restores the pnpm store, and the Magento check's job has no token but its own, which reads the repository and its pull requests. Each is only for a branch of this repository (not `main` or `staging`, not a commit, a tag or a fork's head) with an open pull request from this repository.
- `recordings-push`: the recording run's job `push`, which runs none of the branch's code: a fresh checkout of the commit recorded, the recordings' diff applied (refused unless it holds only plain files named as the recorder names them, `storefront/tests/fixtures/origin/<Operation>/<16 hex>.json`, so never a `CLAUDE.md` or a `.claude/` folder; #509), git's hooks off, and `RECORDINGS_PUSH_TOKEN`. It pushes only onto the commit recorded (`--force-with-lease`). The design export's job `push` (`.github/workflows/design-export.yml`, D-170) enters it too, built the same way for the files under `storefront/design/reference/`, so rotating or narrowing `RECORDINGS_PUSH_TOKEN` affects both.

Each key inside `COMPOSER_AUTH` is masked in the logs. The runner's own secrets (`.env`, made by `cli/setup`) guard a Magento that listens only on that runner's `127.0.0.1`.

**What `main`'s code can reach there (#476, D-163).** Since sessions merge unattended, "`main`'s code" is whatever a session merged, and most of what the batch check runs is no guarded path: `magento/cli/setup`, `storefront/scripts/check-local.mjs`, the tests and the storefront's packages. GitHub passes a job the secrets its workflow names, and code in the job can read them from the runner's memory as root, whichever step they were given to. So the batch check's three secrets are in reach of that code, and the job is given nothing worth more than they are:

- `COMPOSER_AUTH` holds read-only keys.
- The snapshot's two keys protect one cache entry: what it holds (the private catalogue package and a runner's generated secrets), and that later runs trust it. With a leaked signing key, a job on `main` could plant a snapshot that later runs install, which reaches those same keys and the recordings a run makes, and nothing else.
- The job's own token reads the repository and writes issues, and ends with the job.
- No token of the owner's. Until 2026-12-12 the batch check read an optional `PROJECT_TOKEN`, a classic token that could write as the owner to every public repository of his.

If a merged change is ever found to have read the keys, replace them: steps 2 and 3 below again, with new `repo.magento.com` keys from the Adobe account and a new catalogue token.

### The owner's set-up (once)

Done since 2026-12-11 (a recording run passed that day, the batch check on 2026-12-12). Without these the workflows fail at their first step, naming the missing secret. Run from the Mac, in iTerm (the desktop app's `!` prompt masks pasted values); nothing is printed.

1. **The three environments**, each admitting `main` only (no reviewers, so the batch check runs unattended): `magento-batch`, `magento-record` and `recordings-push`. Before any run: a run creates a missing environment itself, without this rule.

   ```bash
   for e in magento-batch magento-record recordings-push; do gh api -X PUT "repos/shubooff/magento-next-storefront/environments/$e" --input - <<< '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}' >/dev/null && gh api -X POST "repos/shubooff/magento-next-storefront/environments/$e/deployment-branch-policies" -f name=main -f type=branch >/dev/null && echo "$e: main only"; done
   ```

2. **A read-only token for the catalogue**: a fine-grained personal access token (GitHub → Settings → Developer settings → Fine-grained tokens), resource owner `shubooff`, only the repository `magento2-sample-catalog`, permission *Contents: Read-only*, expiry one year. Not the `gh` token in `~/.composer/auth.json`, which can do far more. Copy it, then build `COMPOSER_AUTH` from it and the Mac's `repo.magento.com` keys, into both Magento environments:

   ```bash
   a="$(pbpaste | python3 -c 'import json, os, sys; a = json.load(open(os.path.expanduser("~/.composer/auth.json"))); print(json.dumps({"http-basic": {"repo.magento.com": a["http-basic"]["repo.magento.com"]}, "github-oauth": {"github.com": sys.stdin.read().strip()}}))')" && for e in magento-batch magento-record; do printf '%s' "$a" | gh secret set COMPOSER_AUTH --env "$e" --repo shubooff/magento-next-storefront; done; unset a
   ```

3. **The snapshot's keys**, which nobody needs to know: the passphrase that encrypts it (both Magento environments), and the key pair that signs it: the private key in `magento-batch` alone, the public key a variable in both. Replacing them later only makes the next batch check install cold; replace the passphrase in both environments at once, and the pair with this same command.

   ```bash
   k="$(openssl rand -hex 32)" && for e in magento-batch magento-record; do printf '%s' "$k" | gh secret set STACK_SNAPSHOT_KEY --env "$e" --repo shubooff/magento-next-storefront; done; unset k
   ```

   ```bash
   (umask 077 && d="$(mktemp -d)" && openssl genpkey -algorithm ed25519 -out "$d/k.pem" && gh secret set STACK_SNAPSHOT_SIGNING_KEY --env magento-batch --repo shubooff/magento-next-storefront < "$d/k.pem" && openssl pkey -in "$d/k.pem" -pubout -out "$d/p.pem" && for e in magento-batch magento-record; do gh variable set STACK_SNAPSHOT_PUBLIC_KEY --env "$e" --repo shubooff/magento-next-storefront < "$d/p.pem"; done; rm -rf "$d")
   ```

4. **The token that pushes recordings** (and the design export's references, D-170). A push made with the workflow's own `GITHUB_TOKEN` starts no workflow, so the pull request's CI would never run on the recordings. A fine-grained token, resource owner `shubooff`, only `magento-next-storefront`, *Contents: Read and write*, expiry one year; its pushes show as the owner's. Copy it, then:

   ```bash
   pbpaste | gh secret set RECORDINGS_PUSH_TOKEN --env recordings-push --repo shubooff/magento-next-storefront
   ```

5. **No token of yours for the project fields.** The batch check files its issues with `GITHUB_TOKEN`, which cannot reach the user-owned project, so their Status, Kind and Area are left for the coordinator (`tools/project_item.py`). Until 2026-12-12 an optional `PROJECT_TOKEN` in `magento-batch` set them in the run. The workflow no longer reads it (D-163, #476), and GitHub passes a job only the secrets its workflow names, so one left there reaches no runner. If you ever saved one, delete it all the same, `gh secret delete PROJECT_TOKEN --env magento-batch --repo shubooff/magento-next-storefront` (an HTTP 404 means there was none), and revoke the token itself in GitHub's settings (Developer settings > Personal access tokens > Tokens (classic)).

Then, to check it: `gh workflow run magento-batch.yml --ref main -f since=<a recent commit on main> -f file=false`. The first run installs cold and saves the snapshot; the second starts from it. When a token expires, make a new one and run its step again.

## Security patches

Adobe ships 2.4.9's security fixes as isolated patch files, never as a Composer version, so `composer install` alone leaves the May 2026 code with every hole found since. Adobe's files are in `patches/`, with each one's bulletin, source and checksum in `patches/README.md`; `cli/setup` applies them after `composer install` (once `cron` has stopped), in the order of `patches/series`, and prints Adobe's patch level (`2.4.9-2026-oct` plus the hotfix for CVE-2026-75650, as of 2026-11-27). The design and what was rejected: D-125.

- **Every month:** Adobe's Commerce bulletins come out on the second Tuesday (Adobe's [bulletin list](https://www.adobe.com/trust/security/bulletins-and-advisories.html)); a hotfix can come any day. A new 2.4.9 patch is added as `patches/README.md` says, run locally (`cli/setup`, `cli/test`, the pull request check), then on staging with the owner's go-ahead.
- **After applying:** `cli/setup` regenerates code when patches changed and reloads `web`'s nginx (the July patch changed `nginx.conf.sample`). `cli/patches status` shows the level any time.
- **Local Magento** is not on the internet (its ports are the Mac's), so the credential rotation below is for staging only.

## Staging server

Staging Magento (P1-14; spec 09 sections 3 and 5, spec 08 sections 2.1 and 2.4) is this same stack on an Ubuntu 24.04 or 26.04 server, with `STACK=staging` in `.env`. That adds `compose.staging.yaml`: a TLS front (Caddy, Let's Encrypt certificates obtained and renewed by itself) on the public ports 80 and 443, in front of `edge` for the API host and of `web`'s admin listener for the admin host (`api-staging.<domain>` and `admin-staging.<domain>` with a domain, or `api-staging.<dashed IPv4>.sslip.io` and `admin-staging.<dashed IPv4>.sslip.io` without one, D-069). `edge` still rejects API requests without `X-Origin-Secret` (current or previous value) and strips it before Varnish, so a cached URL is refused too; it takes the caller's address and the scheme only from the TLS front's fixed address. Magento runs in production mode, links point at the staging storefront (`STOREFRONT_URL`, such as `https://<project>.vercel.app/`), and the cache bridge sends to the staging target (`target_secondary`, D-054). `Shubo_E2eFixtures` and Mailpit are installed as locally; Mailpit and the other published ports are bound to the server's 127.0.0.1, so reach them through an SSH tunnel (`ssh -L 8125:127.0.0.1:8125 deploy@<server>`).

The server needs 2 vCPU, 4 GB and 40 GB at the least (a small ARM cloud server; the images are multi-architecture and the PHP image is built on the server). `compose.staging.yaml` sizes the stack for that: OpenSearch's heap 512 MB, InnoDB's buffer pool 256 MB, Varnish's store 128 MB, and four PHP-FPM workers capped at 756 MB each (`docker/php/fpm-pool.staging.conf`). OPcache keeps its 512 MB, which takes memory only as scripts fill it. The bootstrap adds 4 GB of swap with a low swappiness for the peaks, mainly `setup:di:compile`, so `cli/setup` is slower there than on 8 GB but does not run out of memory. Check memory with `docker stats --no-stream` and `free -h` after a setup. While the browser tests run against staging, `compose logs php | grep max_children` shows whether four workers were too few ("server reached pm.max_children"); if it does, run Playwright with fewer workers against staging before adding workers.

**Access.** The server's address, provider and the owner's SSH set-up are kept out of the repository, in the owner's local notes (`CLAUDE.local.md`, git-ignored). The bootstrap's user is `deploy`, in the docker group and with sudo without a password. Sessions reach the server non-interactively as `ssh -o BatchMode=yes <staging-ssh> '<command>'`, where `<staging-ssh>` is a `Host` entry in the owner's `~/.ssh/config` whose key's passphrase is in the keychain, so no one is needed at the keyboard; the stack is in `~/magento-next-storefront/magento`. If that fails with `Permission denied (publickey)`, ask the owner to add the key to the agent again. Never print the server's `magento/.env` or `~/.composer/auth.json`; read single values only to pipe them on, as `cli/staging/vercel-env` does. In the steps below, `deploy@<server>` is `<staging-ssh>`.

From a fresh server with the owner's SSH key for root (or for the provider's first user, such as `ubuntu` on OVHcloud), and DNS A records for `api-staging` and `admin-staging` pointing at it:

1. **Bootstrap, once, from the Mac** (Docker, a 4 GB swap file, `vm.max_map_count` for OpenSearch, ufw allowing 22, 80 and 443, a `deploy` user with root's keys; root login and passwords off):

   ```bash
   ssh root@<server> 'bash -s' < magento/cli/staging/bootstrap
   ```

   With the provider's first user instead of root: `ssh ubuntu@<server> 'sudo bash -s' < magento/cli/staging/bootstrap`. Run it again later as `ssh deploy@<server> 'sudo bash -s' < magento/cli/staging/bootstrap` (root login is off after the first run).

2. **Repository access:** the repository is public (D-140), so the server clones it over HTTPS with no key. (Before 2026-12-10 the server pulled the private repository, now the archive, with a read-only deploy key; that checkout was switched to this repository's HTTPS address, #385.)

   ```bash
   ssh deploy@<server> 'git clone https://github.com/shubooff/magento-next-storefront.git'
   ```

3. **Composer credentials** (#146): the `repo.magento.com` keys and a read-only token for `shubooff/magento2-sample-catalog`, in the server's `~/.composer/auth.json` with mode 600, copied without passing through the terminal. Copying the Mac's file:

   ```bash
   ssh deploy@<server> 'install -d -m 700 ~/.composer' && scp -p ~/.composer/auth.json deploy@<server>:.composer/auth.json && ssh deploy@<server> 'chmod 600 ~/.composer/auth.json'
   ```

   To rotate the GitHub token alone: copy the new fine-grained token, then `pbpaste | ssh deploy@<server> 'magento-next-storefront/magento/cli/github-token'`. To rotate the Magento keys: copy the file again (or edit it on the server). Neither is ever committed or printed.

4. **`.env` and setup, on the server** (in `~/magento-next-storefront/magento`; `cli/setup` fills every secret and checks that the staging hosts are set):

   The hosts: with a domain, `api-staging.<domain>` and `admin-staging.<domain>` (A records to the server) and `staging.<domain>` (on Vercel). Without one (D-069, the current staging): `api-staging.<dashed IPv4>.sslip.io` and `admin-staging.<dashed IPv4>.sslip.io`, which resolve to the server with no DNS set-up, and the `*.vercel.app` name assigned to the `staging` branch (`<project>.vercel.app`). After changing a host, run `cli/setup` again and then `cli/staging/vercel-env`.

   ```bash
   cp .env.example .env && chmod 600 .env
   sed -i -e 's/^STACK=.*/STACK=staging/' -e 's/^API_HOST=.*/API_HOST=<api host>/' \
       -e 's/^ADMIN_HOST=.*/ADMIN_HOST=<admin host>/' -e 's|^STOREFRONT_URL=.*|STOREFRONT_URL=https://<storefront host>/|' .env
   cli/setup
   ```

5. **Vercel's Preview variables, from the Mac** (the owner has run `vercel login`): `cli/staging/vercel-env <staging-ssh> <vercel project>` reads the hosts (`API_HOST`, `STOREFRONT_URL`) from the server's `.env` and pipes `ORIGIN_SECRET`, `REVALIDATE_HMAC_SECRET`, `EDITOR_HMAC_SECRET` and `STORE_CURRENCY` from it and generated secrets from `openssl` into `vercel env add`, and keeps the generated `OPS_TOKEN` on the server in `~/staging-storefront.env` (mode 600); nothing is printed (details in the script).

**Security patches on staging (#385). Done on 2026-12-10** (session log, `docs/log/2026-12-10-385-staging-release.md`): the check found nothing, the patches are applied and every secret below was rotated. The steps stay as the procedure for the next such bulletin. Until then, staging had run 2.4.9 without Adobe's fixes since it was set up, including the hotfix for CVE-2026-75650 (APSB26-146: CVSS 10.0, no login, exploited in the wild since 2026-09-04) and its bypass CVE-2026-103849 (APSB26-153). The published attack chain (Sansec's [StyleSmuggler](https://sansec.io/research/stylesmuggler-0day) write-up) writes a file through `POST /paypal/transparent/response/`, then runs it through `POST /graphql` with `styles[…]` query parameters. On staging's API host both need the origin secret (`edge`), and the admin host refuses `/graphql`, so that chain was not reachable as published; but the admin host passes every path except the APIs to Magento, `/paypal/transparent/response/` included, other variants exist, and none of this was tested. So check first, then patch, then rotate, in that order, before the next staging release:

1. **Compromise check (read only, on the server).** Sansec's indicators: `crontab -l` for every user and the cron spool files themselves (`sudo ls -la /var/spool/cron/crontabs/`), the files `~/.local/share/.gvfsd/`, `~/.cache/fontconfig/fc-cache`, `/tmp/.kw_*`, `/tmp/.cache_*`, `/tmp/.gvfsd-*`, `/tmp/.fc-*/fc-cache`, `/tmp/fc-cache`, `/tmp/.chrony-*/chronyd`, processes named `kworker`, `fc-cache` or `chronyd` started by a user, reports and PHP files under Magento's folders:

   ```bash
   ssh -o BatchMode=yes <staging-ssh> 'sudo ls -la /var/spool/cron/crontabs/; sudo cat /var/spool/cron/crontabs/* 2>/dev/null'
   ssh -o BatchMode=yes <staging-ssh> 'ls -la ~/.local/share/.gvfsd/ ~/.cache/fontconfig/fc-cache /tmp/.kw_* /tmp/.cache_* /tmp/.gvfsd-* /tmp/.fc-*/fc-cache /tmp/fc-cache /tmp/.chrony-*/chronyd 2>/dev/null; ps -eo pid,user,args | grep -iE "kworker|fc-cache|chronyd" | grep -v grep'
   ssh -o BatchMode=yes <staging-ssh> 'cd ~/magento-next-storefront/magento && grep -ril x_trace_ var/report/ | head; find -L pub/media -type f -name "*.php"; docker compose exec -T php sh -c "ls -la /tmp /home/app; crontab -l 2>&1"'
   ```

   Anything found: stop, keep the server as it is for inspection, and rebuild staging from a fresh server (the bootstrap and First-run steps above) with every secret new.
2. **Patch:** `ssh -o BatchMode=yes <staging-ssh> 'cd ~/magento-next-storefront && git pull && cd magento && cli/setup && cli/patches status'` (always `cli/setup` on staging, never `cli/patches apply` alone: it stops cron and puts the store in maintenance, but runs no `setup:upgrade`, compile or static deploy and leaves maintenance on until `cli/setup` ends it) (maintenance mode for several minutes; the summary's "Security patches" line and `cli/patches status` must name every file of `patches/series` with "none missing", Adobe's level `2.4.9-2026-oct` being `249-2026-10-001-CE`: `2.4.9 with 249-2026-07-001-CE, 249-2026-08-001-CE, 249-2026-09-001-CE, 249-2026-10-001-CE, 249-VULN-39341-CE; none missing` as of 2026-12-10). The browser-test fixtures rebuild the stock and price indexes before their carts (#458), so a run no longer stops there with "Product that you are trying to add is not available." because indexes updated by schedule were behind. A run that stops elsewhere leaves `cron` stopped and, after a patch change, `web`'s nginx not reloaded (`docker compose exec -T web nginx -s reload`), which the next run does not redo.
3. **Rotate**, as Adobe's APSB26-146 notes ask ("rotate your encryption keys" and every credential encrypted or exposed with them). On staging that is the encryption key and what it protects or what `php` could read: the secrets in `magento/.env` (the folder is mounted into the `php` container) and the admin's sign-in. Composer's keys are on the host only and never in a container. (So was the server's old deploy key for the archive repository, from before the HTTPS clone: deleted from the server on 2026-12-10; its removal from the archive's settings is #462.)
   - Encryption key (Adobe's [procedure](https://experienceleague.adobe.com/en/docs/commerce-admin/systems/security/encryption-key); the admin page was removed in 2.4.8): `cd ~/magento-next-storefront/magento && cli/docker/magento maintenance:enable && docker compose -f compose.yaml -f compose.staging.yaml --env-file .env stop cron && cli/docker/magento encryption:key:change && cli/docker/magento cache:flush`. It adds a new key to `app/etc/env.php` and keeps the old one for reading old values; new values use the new key. Admin and customer sessions end.
   - The origin secret, in two steps so the storefront keeps working in between (the rotation under **Updating staging** below): move the value to `ORIGIN_SECRET_PREVIOUS` and empty `ORIGIN_SECRET`, without printing either. Run it once: it refuses when `ORIGIN_SECRET` is already empty (a second run would empty `ORIGIN_SECRET_PREVIOUS`, the value the deployed storefront still sends, and staging would answer 403 until a redeploy):

     ```bash
     if grep -q '^ORIGIN_SECRET=.' .env; then (umask 077 && awk -F= '$1=="ORIGIN_SECRET"{v=substr($0,15)} $1=="ORIGIN_SECRET_PREVIOUS"{next} {print} END{print "ORIGIN_SECRET_PREVIOUS=" v}' .env | sed 's/^ORIGIN_SECRET=.*/ORIGIN_SECRET=/' > .env.new) && mv .env.new .env; else echo "ORIGIN_SECRET is already empty: run cli/setup before rotating again"; fi
     ```

     `edge` then accepts the old value and the new one until the last step here.
   - The other generated secrets: empty `REVALIDATE_HMAC_SECRET`, `EDITOR_HMAC_SECRET`, `E2E_CONTROL_TOKEN`, `SAMPLE_CUSTOMER_PASSWORD` and `ADMIN_TOTP_SECRET` in the server's `.env` (`sed -i -e 's/^REVALIDATE_HMAC_SECRET=.*/REVALIDATE_HMAC_SECRET=/' … .env`, never printing them), then `cli/setup`: it fills each empty one, `ORIGIN_SECRET` included, with a new random value, writes the encrypted ones again with the new key, restarts `edge` with both origin secrets, ends maintenance and starts `cron`. Then, from the Mac, `magento/cli/staging/vercel-env <staging-ssh> <vercel project> --rotate-generated` and redeploy the staging branch: a push to `staging` does it when there is a new commit to release; without one (a rotation with no release), `npx --yes vercel@65.16.0 redeploy <the staging deployment's URL>` or the `vercel api` fallback in `docs/STATUS.md`. A deployment takes the variables as they are when it is created, so one made before `vercel-env` keeps the old values; a new `SESSION_SEAL_SECRET` signs everyone out. Between this `cli/setup` and the new deployment the cache bridge gets 401 (`signature invalid`) and backs off for up to 30 minutes (`Shubo_NextCache`'s `MAX_DELAY`); after the deployment, `cli/docker/magento shubo:nextcache:drain --once --retry-now` sends the queue at once. Previews built before the rotation keep the old origin secret and fail once it is retired; make a new preview of the branch where one is wanted (a preview is made on request, D-179: the Vercel dashboard's Deployments, Create Deployment, with the branch's name). Put the new origin secret in the cloud environment's network secret too (below, "Cloud sessions"). Once the staging storefront answers with the new values, empty `ORIGIN_SECRET_PREVIOUS` and run `cli/setup` once more. Scan the new `ADMIN_TOTP_SECRET` into the authenticator again.
   - The admin's password: change it in the admin (*System > Permissions > All Users*), then put the new value in `ADMIN_PASSWORD` in `.env` (used only at install, kept there as the record).
   - The database passwords are reachable only inside the Docker network; rotate them only if step 1 found anything (with a rebuild).
   - Staging has no payment-provider keys and none of our own integrations or OAuth clients; check *System > Extensions > Integrations* holds only Magento's own **Magento Analytics user** (`Magento_Analytics`, made at install, no endpoint; whether to keep it is #459).
4. **Rollback**, if a patch breaks staging. Rolling back reopens a hole, so it is for a few hours at most, while the broken patch is fixed in a pull request. Prefer dropping the one broken patch over going back in history:

   - **The way to prefer:** a pull request that removes the broken file's line from `patches/series`, merged and released as usual (`git pull`, `cli/setup`). `cli/setup` sees a patch removed, reinstalls Composer's code in every package the series or its record touches, and applies the rest of the series; the commit stays the one the storefront was released with.
   - **Before that pull request can merge**, the same on the server, as a local change: comment the file out in `magento/patches/series` (a `#` before its name), then `cli/setup`. `git -C .. status --short` then shows that one file, so the next `git pull` stops until it is undone. **Back:** `git -C .. checkout -- magento/patches/series` (or the pull of the fix) and `cli/setup`.
   - **Back to code with no patches at all** is not possible within this repository: its history (since 2026-12-08, D-140) starts with the patches already in. The only older code on the server is the archive's commit kept as the tag `archive-staging-71d0c87` (#306's `main`, 2026-11-24), whose `Shubo_*` modules and catalogue are older than what the deployed storefront asks for. So it would need the storefront rolled back with it, and the Vercel project no longer builds the archive: in practice, don't. If it is ever needed, with the patched commit still checked out:

     ```bash
     cli/patches remove                    # cron stopped, maintenance on; Composer's code back in every patched package; record dropped
     git -C .. status --short              # must print nothing (`.env` is git-ignored)
     git -C .. reset --hard archive-staging-71d0c87   # the branch moves back, no detached HEAD
     cli/setup                             # that commit has no patch step: vendor/ stays Composer's; maintenance ends
     ```

     `cli/patches remove` must run first: an older commit's `cli/setup` does not know the patches and would leave them in. **Back:** `git -C .. fetch origin && git -C .. reset --hard <the released commit>` (the histories are unrelated, so `git pull` cannot fast-forward), then `cli/setup`, which applies the series to Composer's code.

   A rotated key or secret is not rolled back: the new values work with the code before and after.

**Updating staging** (after every batch whose batch check passed, D-157; `docs/WORKFLOW.md` section 3, step 7): `git fetch origin && git merge --ff-only <the checked commit>` in `~/magento-next-storefront` (it stops on a local change such as a rollback's, as `git pull` does), then `cli/setup` in `magento/` (it upgrades, recompiles and re-applies the configuration). `cli/staging/deploy <the checked commit's full SHA>` does exactly that, refusing a commit that is not on `origin/main` or is behind the checkout and any local change; it is what GitHub runs, so a session with no SSH access to the server (a cloud session) starts it there: `gh workflow run staging-deploy.yml --ref main -f commit=<the checked commit's full SHA>` (below, "Staging deploys from GitHub"). From the Mac either works: `ssh -o BatchMode=yes <staging-ssh> 'magento-next-storefront/magento/cli/staging/deploy <sha>'`. While it upgrades, compiles and deploys static files (several minutes), Magento is in maintenance mode and answers 503 to what Varnish does not hold; a failed run leaves maintenance on until the next successful one. **Rotating the origin secret:** move the value to `ORIGIN_SECRET_PREVIOUS`, empty `ORIGIN_SECRET`, run `cli/setup` (it generates a new one and restarts `edge` with both), run `cli/staging/vercel-env` again and redeploy the previews, put the new value in the cloud environment's network secret (below, "Cloud sessions"), then empty `ORIGIN_SECRET_PREVIOUS` and run `cli/setup` once more. Every rotation needs that network secret updated, or cloud sessions get 403 from staging once the old value is retired.

### Staging deploys from GitHub (D-158, #464)

`.github/workflows/staging-deploy.yml`, started by hand from `main` only (`gh workflow run staging-deploy.yml --ref main -f commit=<full SHA>`), SSHes to the server as `deploy` and runs `cli/staging/deploy <sha>`. It updates staging Magento only; the storefront is released by pushing the same commit to `staging`, as before. The job checks out no code. Its key is in the environment `staging-deploy`, which admits `main` alone, and on the server the key may run that one script and nothing else (`restrict,command=…` in `authorized_keys`): a leaked key can update staging to a commit of `main`, not open a shell as `deploy`, who has sudo. The repository is public, so the run's log is public: the server's address is a secret (masked), and the script replaces the API and admin hosts, the storefront's host, the server's address and the admin path with placeholders such as `<admin_host>` before printing. It refuses to start when it cannot read one of those values, and always hides the server's own addresses. The full output stays on the server in `~/staging-deploy/<time>-<sha>.log` (mode 600), and a dropped connection (a cancelled run, the job's timeout) does not stop `cli/setup` there; the lock is held until it ends. A run that fails in `cli/setup` leaves maintenance on, as by hand; read that log over SSH and fix it from the Mac.

**The owner's set-up (once).** From the Mac, in iTerm; nothing is printed. Until it is done, the workflow fails at its first step, naming the missing secret.

1. **The environment** `staging-deploy`, admitting `main` only. No required reviewers, so the coordinator can release after a passing batch check (D-157); adding yourself as a reviewer makes each release wait for your approval in the run's page.

   ```bash
   gh api -X PUT repos/shubooff/magento-next-storefront/environments/staging-deploy --input - <<< '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}' >/dev/null && gh api -X POST repos/shubooff/magento-next-storefront/environments/staging-deploy/deployment-branch-policies -f name=main -f type=branch >/dev/null && echo "staging-deploy: main only"
   ```

2. **The script on the server.** The key below can only run `cli/staging/deploy`, so the server's checkout needs a commit that has it: the first release after this change is merged goes the old way, by hand (**Updating staging** above).

3. **The key**, made for this alone, with no passphrase: the private half into the environment, the public half into the server's `authorized_keys` with the forced command.

   ```bash
   (umask 077 && d="$(mktemp -d)" && ssh-keygen -q -t ed25519 -N '' -C github-staging-deploy -f "$d/k" && gh secret set STAGING_SSH_KEY --env staging-deploy --repo shubooff/magento-next-storefront < "$d/k" && printf 'restrict,command="/home/deploy/magento-next-storefront/magento/cli/staging/deploy" %s\n' "$(cat "$d/k.pub")" | ssh -o BatchMode=yes <staging-ssh> 'cat >> ~/.ssh/authorized_keys' && echo "key set"; rm -rf "$d")
   ```

4. **The server's address and host key.** The address is the server's IP itself, not a name, so ssh's own messages in the log ("Connection closed by …") show only the masked secret. The host key comes from the Mac's `known_hosts` (checked when you first connected), not a fresh scan:

   ```bash
   printf '%s' '<server address>' | gh secret set STAGING_SSH_HOST --env staging-deploy --repo shubooff/magento-next-storefront
   ssh-keygen -F '<server address>' | grep -v '^#' | gh secret set STAGING_SSH_KNOWN_HOSTS --env staging-deploy --repo shubooff/magento-next-storefront
   ```

5. **Check it** with the commit staging already runs (`cli/setup` runs again: a few minutes of maintenance, nothing new): `gh workflow run staging-deploy.yml --ref main -f commit="$(ssh -o BatchMode=yes <staging-ssh> 'git -C magento-next-storefront rev-parse HEAD')"`, then `gh run watch "$(gh run list --workflow staging-deploy.yml --limit 1 --json databaseId -q '.[0].databaseId')" --exit-status`. The log should show placeholders, never a real host.

To revoke it: delete the `github-staging-deploy` line from the server's `~/.ssh/authorized_keys` and the secret `STAGING_SSH_KEY`. A rebuilt server needs steps 3 and 4 again (a new host key).

### Cloud sessions (claude.ai/code)

Cloud sessions run without the owner's Mac, so they reach staging Magento through their environment's settings in claude.ai/code (the environment selector, then its settings), set once by the owner:

- **Network access** Limited, with the API host and the admin host under **Allowed domains** (**Allow package managers** stays on).
- **Network secrets:** one secret for the API host, header `X-Origin-Secret`, no prefix, the value of `ORIGIN_SECRET` from the server's `.env`. The environment's proxy adds the header outside the session's machine, so sessions never hold the value; they call the API without it. To copy the value without printing it: `ssh -o BatchMode=yes <staging-ssh> "sed -n 's/^ORIGIN_SECRET=//p' magento-next-storefront/magento/.env" | tr -d '\r\n' | pbcopy`, paste it, then `pbcopy < /dev/null`.
- **Environment variables:** `MAGENTO_STAGING_API=https://<api host>`, so sessions find the host without `CLAUDE.local.md`.

**Every rotation of the origin secret** (above, and "Security patches on staging") needs this network secret updated with the new value, between the first `cli/setup` and emptying `ORIGIN_SECRET_PREVIOUS`; a saved secret cannot be read back, so replace it. Changes reach a session only when it starts or its machine is rebuilt. Cloud sessions have no SSH to the server: they update staging Magento with the workflow above and leave the admin's sign-in, the server's `.env` and anything else on the server to the Mac.

## Production server

Production Magento (P7-1; D-215; spec 08 sections 1 and 2, spec 09 section 3) is staging's stack with `STACK=production`: the same TLS front, `edge` with the secret check (current and previous value) in front of Varnish, `cron`, the admin host that refuses `/graphql`, `/rest` and `/soap`, and the `img` resizer behind `/img/` with `edge`'s 31-day cache (#161). No production server exists yet; what was run, and where, is in the session log of P7-1. What differs from staging:

| | Staging | Production |
|---|---|---|
| Overlay | `compose.staging.yaml` (4 GB) | `compose.production.yaml` (8 GB, container logs that rotate; its TLS front is staging's own) |
| Browser-test fixtures (`Shubo_E2eFixtures`) | installed | **always disabled**, with no control token; `cli/setup` refuses one in `.env` |
| Demo catalogue and content | installed | only with `SHOP_CONTENT=demo`; otherwise both modules are disabled and the shop starts empty |
| Mail | Mailpit | the SMTP provider in `.env`, locked in `env.php`; no Mailpit container |
| Cache bridge | `target_secondary` | `target_primary` |
| GraphQL introspection | on (the schema is pulled from it) | off, in `env.php` |
| `kv` | runs, unused | not started (the storefront's Redis is hosted) |

`app/etc/config.php` is committed with every module on, so the disabled ones are switched off in the git-ignored `env.php`, which Magento merges over it, before their tables and data are created. `cli/setup` puts `config.php` back after the installer or `setup:upgrade` has written the merged list into it. For the same reason, always upgrade through `cli/setup`.

**`SHOP_CONTENT` is chosen before the first `cli/setup`:** `none` (production's default) is a real shop; `demo` is the demo's own production, which shows the demo catalogue (D-042). **v1's production is the demo's: set `SHOP_CONTENT=demo` there.** The browser-test fixtures are left out of both. A shop installed as `demo` cannot become `none` later: `cli/setup` refuses, because the demo's attributes and data would stay behind their disabled modules.

### What the owner supplies

By name only; no value ever goes into the repository, an issue or a chat.

- **The server:** Ubuntu 24.04 or 26.04, 8 GB of memory, 4 vCPU and 80 GB of disk or more, x86 or ARM, in or near Frankfurt (the storefront's functions run in `fra1`), with the owner's SSH key. A size is a recommendation: it has not been measured under load.
- **Backups:** the provider's daily backup or snapshots of that server. Nothing in this stack backs up the database.
- **The domain,** with DNS records for the storefront (`www`, on Vercel) and two A records to the server: `api.<domain>` and `admin.<domain>`.
- **The SMTP provider:** its host, port, user and password (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USER`, `SMTP_PASSWORD`), and the sender's address (`STORE_EMAIL`). The provider's SPF, DKIM and DMARC records in the domain's DNS, and the provider showing the domain as verified.
- **The shop:** `STORE_NAME`, `ADMIN_EMAIL`, `STORE_LOCALE`, `STORE_CURRENCY`, `STORE_TIMEZONE`, `STORE_COUNTRY`, `STORE_WEIGHT_UNIT`, and `SHOP_CONTENT`. The example values are the demo's (US dollars, Chicago); a currency is hard to change once there are orders.
- **Composer's credentials** on the server, as for staging: the `repo.magento.com` keys and the catalogue's read-only token. Composer needs the token for a shop without the demo too, because the package stays in `composer.lock` with its module disabled.

Every other secret (`ORIGIN_SECRET`, `REVALIDATE_HMAC_SECRET`, `EDITOR_HMAC_SECRET`, the database's, the admin's) is generated on the server by `cli/setup`. Never copy staging's `.env`.

### Setting it up

Everything here is the owner's (production is his; `docs/WORKFLOW.md`, section 1), from the Mac. `<production-ssh>` is the server's entry in `~/.ssh/config`.

1. **DNS** first: both A records must point at the server before step 4, or Caddy cannot get its certificates (it keeps trying).
2. **Bootstrap:** staging's script prepares this server too: `ssh root@<server> 'bash -s' < magento/cli/staging/bootstrap`.
3. **The repository and Composer's credentials:** steps 2 and 3 of "Staging server" above.
4. **`.env` and setup,** on the server, in `~/magento-next-storefront/magento`: `cp .env.example .env && chmod 600 .env`, then edit it there (`nano .env`): `STACK=production`, `SHOP_CONTENT`, `API_HOST`, `ADMIN_HOST`, `STOREFRONT_URL=https://www.<domain>/`, and the mail and shop values above. Leave the secrets empty. Then `cli/setup`. It stops before it starts anything when one of these is missing or still an example value.
5. **Check:** `cli/production/check` (read-only; any time). It covers the disabled modules, the secret check with a cached answer (spec 08 check 5), introspection, the resizer (#161), the admin host, the bridge's target, the sender addresses and the public ports.
6. **By hand,** what that check cannot see: spec 08 check 2 with a hidden test product; a password-reset e-mail to an outside mailbox, its headers showing SPF, DKIM and DMARC as `pass`; and, once the production storefront exists (P7-2, #76), `cli/docker/magento shubo:nextcache:status` with a delivery that succeeded.
7. **The admin:** scan `ADMIN_TOTP_SECRET` into the authenticator and store the sign-in in the password manager.

**Updating:** as staging, by hand: `git fetch origin && git merge --ff-only <the released commit>`, `cli/setup`, `cli/production/check`. Maintenance is on for several minutes. The staging workflow and its key do not reach this server.

**Running it** (caches, the bridge, maintenance, rollback, rotating secrets; staging too): [`docs/RUNBOOK.md`](../docs/RUNBOOK.md).

On a server, `docker compose` alone misses the overlay: use `cli/docker/compose <arguments>`.

### Rehearsing it without a server

`cli/production/rehearse` (an empty shop; `--demo` for the demo's production, which takes most of an hour longer) installs this checkout with `STACK=production` in a temporary copy and a Compose project of its own, runs `cli/setup` again as an update does, runs `cli/production/check` after each, and removes it all. Its hosts are `*.localhost`, for which Caddy signs its own certificates. Run it after a change to `cli/setup`, the compose files or `docker/`. It needs ports 80 and 443, the Composer credentials, and this checkout's own stack down first (`cli/docker/compose down`; its data stays). On the Mac, set `TMPDIR` to a folder that Docker's virtual machine shares, such as one under the home folder. What it cannot show: real DNS and certificates, a delivered e-mail, a delivered webhook, and how the sizes hold under load.
