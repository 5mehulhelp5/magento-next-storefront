# Runbook

What to do when the live shop needs a hand: flush a cache, read the cache bridge, close the checkout or the whole shop, roll back, rotate a secret. P7-11 (#85). Each procedure says who can run it, where, and how to see that it worked.

**Not executed yet.** P7-11 is done when each procedure has been run once on staging by following this file; the table at the end records that. Until then a procedure is written from the code and the specs, not from a run.

## Before you start

- **Staging:** the owner, or a session on his Mac, over SSH (`<staging-ssh>`; `CLAUDE.local.md`). A cloud session has no SSH: it can release a commit to staging and read staging's GraphQL, and nothing else here.
- **Production:** the owner alone, or a session he tells to, step by step (`docs/WORKFLOW.md`, section 1). `<production-ssh>` is that server's SSH name.
- **On a server,** commands run in the stack's folder, and `docker compose` is `cli/docker/compose`, which adds the server's overlay:

  ```bash
  ssh <staging-ssh>        # or <production-ssh>
  cd ~/magento-next-storefront/magento
  ```

- **Secrets are never printed.** Every command below passes them through a pipe or a file. Don't `cat` a `.env`.
- **The first look, whatever is wrong:** `cli/docker/compose ps` (every service `running` or `healthy`), `cli/docker/magento maintenance:status`, `cli/docker/magento shubo:nextcache:status`, and on production `cli/production/check`.

| Something is wrong | Go to |
|---|---|
| A price, product or page is old on the storefront, right in the admin | 2, then 1 |
| The bridge fails, or queues and never sends | 2 |
| Magento is about to be updated or repaired | 3 |
| A release broke something | 4 |
| A secret leaked, or someone with access left | 5 |

## 1. Flush caches

A change made in the admin reaches the storefront by itself, within seconds. Flush only what is still old after the bridge (section 2) is healthy, starting with the smallest step. **Who:** staging, a session on the Mac; production, the owner.

1. **One product, category or page, in the storefront:** queue its tag on the Magento server. The bridge also purges Varnish for it. IDs are the admin's.

   ```bash
   cli/docker/magento shubo:nextcache:send cat_p_123          # a product; cat_c_12 a category, cms_p_4 a page, cms_b_7 a block
   cli/docker/magento shubo:nextcache:status                  # Queued back to 0 within about a minute
   ```

   The first visit after it may still get the old page while the new one is made; load it twice.
2. **The whole storefront:** `cli/docker/magento shubo:nextcache:send --all`. At most one full flush goes out every five minutes. Every page is then read from Magento again as it is visited, so avoid it at a busy hour.
3. **When the bridge itself is down,** straight to the storefront, with its ops token. On staging the token is in `~/staging-storefront.env` on the server. **Production has no such file** until P7-2 (#76) decides its place: there, put the token's own file in the command, or it answers 401.

   ```bash
   site="$(sed -n 's/^STOREFRONT_URL=//p' .env)"
   sed -n 's/^OPS_TOKEN=\(.*\)/header = "Authorization: Bearer \1"/p' ~/staging-storefront.env |
     curl -sS -w '\nHTTP %{http_code}\n' -K - -H 'content-type: application/json' --data '{"all":true}' "${site}api/revalidate/manual"
   ```

   It answers `{"ok":true,…}`. `{"tags":["cat_p_123"],"expire":true}` instead makes the very next visit wait for the new version (single tags only, at most 20). 404 means the storefront has no `OPS_TOKEN`; 401, another one; 429 or 503, try again in a minute.
4. **Magento's own caches,** when a setting saved in the admin is not taken: `cli/docker/magento cache:clean config` leaves every page in place. **`cache:clean` with no type or with `full_page`, and `cache:flush`, are full flushes:** they empty Varnish and, through the bridge, the whole storefront, as step 2 does, so the same caution holds. Varnish may answer 503 for some seconds after repeated flushes (#175).
5. **Resized images** are kept 31 days by `edge`, under a URL that changes with the file. Only a file overwritten in place stays old: `cli/docker/compose exec -T edge sh -c 'rm -rf /var/cache/nginx/img/*'`, and the visitor's browser may keep its copy.

## 2. The cache bridge

`Shubo_NextCache` sends Magento's changes to the storefront (spec 08, section 4). **Who:** as section 1. **Where:** the Magento server; the same status is in the admin under Stores > Configuration > Advanced > Storefront Cache Bridge.

```bash
cli/docker/magento shubo:nextcache:status
tail -n 20 var/log/shubo_nextcache.log
```

Healthy: `Bridge enabled`, one target with 0 or few queued, 0 failures and a recent last success. On staging the target is `target_secondary`, in production `target_primary`.

| What it shows | Meaning | Do |
|---|---|---|
| Tags pending, nothing sent | `cron` is not running | `cli/docker/compose up -d cron`; then `cli/docker/compose logs --tail 50 cron` and `tail var/log/cron.log` |
| 401 | The two sides hold different secrets, or the server's clock is more than 5 minutes off | `date -u`; then section 5, "The bridge's secret" |
| 404 | The storefront has no `REVALIDATE_HMAC_SECRET` | Set it in Vercel and redeploy |
| 429 | Too many changes at once (an import) | Nothing: it retries |
| 503, a timeout, or no connection | The storefront is down, or cannot purge | Look at the deployment in Vercel |
| Suspended | It failed for 24 hours; it retries hourly with one full flush | Fix the cause, then the command below |

After fixing the cause, send what is queued at once instead of waiting up to 30 minutes: `cli/docker/magento shubo:nextcache:drain --once --retry-now`. Nothing is lost while the bridge is down: the queue is in the database.

## 3. Maintenance

Two switches, for two situations.

**Close the checkout only** (the storefront's flag, D-210; browsing goes on, and the cart and checkout refuse changes with the notice they show when Magento is down). Turn it on **before** planned work on Magento, not together with it: an order already being placed is finished first. **Who:** the owner, or a session on his Mac.

On staging, on the Magento server, whose `~/staging-storefront.env` holds the ops token:

```bash
site="$(sed -n 's/^STOREFRONT_URL=//p' .env)"
sed -n 's/^OPS_TOKEN=\(.*\)/header = "Authorization: Bearer \1"/p' ~/staging-storefront.env |
  curl -sS -w '\nHTTP %{http_code}\n' -K - -H 'content-type: application/json' --data '{"mode":"checkout"}' "${site}api/ops/maintenance"
```

It answers `{"ok":true,"mode":"checkout"}`, and every page follows within 15 seconds. Check it by adding a product to a cart: it is refused. **It stays on until someone turns it off**, with `{"mode":"off"}`.

**On production** that file does not exist until P7-2 (#76) decides the token's place, and the command above would answer 401 and leave the checkout open. Use `corepack pnpm ops:maintenance <off|checkout> --origin <https://shop>` in `storefront/`, on the machine that holds production's `OPS_TOKEN` (`docs/COMMANDS.md`).

When it is refused: 404 means the storefront has no `OPS_TOKEN`, or a release older than #81; 401, another token; 503, its Redis is down and nothing was switched.

**Stop Magento** (its own maintenance mode; the API and the admin answer 503). `cli/setup` turns it on and off by itself during an update: close the checkout first, wait 15 seconds, update, check, and open it again. By hand, for a repair:

```bash
cli/docker/magento maintenance:enable
cli/docker/compose stop cron           # when code or data is about to change
# … the work …
cli/docker/compose up -d cron
cli/docker/magento maintenance:disable
cli/docker/magento maintenance:status
```

Meanwhile the storefront keeps showing the pages it holds; Varnish answers what it holds for up to 24 hours plus 5 minutes; carts, sign-in and checkout do not work. **A `cli/setup` that failed leaves maintenance on.** Read its error, fix it and run `cli/setup` again: it ends maintenance itself. Turning maintenance off by hand after a failed run can serve half-updated code.

## 4. Roll back

Which half broke? Page layout, scripts or the storefront's errors: the storefront. The admin, prices or GraphQL errors: Magento. When both were released together, roll the storefront back first: Magento's changes are additive, so the older storefront still works with the newer Magento (spec 09, section 7).

### The storefront

- **Production** (the owner; seconds, no build): Vercel dashboard, the project, **Deployments**, the previous production deployment, **Instant Rollback**. On the Hobby plan only the deployment just before the current one can be restored. New releases then no longer go live by themselves: once the fix is deployed, promote it there (**Promote to Production**).
- **Staging** (any session, by a normal release): revert the merge on `main` in a pull request, then release that commit to staging as `docs/WORKFLOW.md` section 3, step 7 says. Vercel's Instant Rollback is for production only.
- A deployment keeps the variables it was built with. One made before a secret was rotated has the old secret, so after a rotation roll forward instead.
- Then flush nothing: each deployment has its own pages. Check the home page, a category, a product and the cart.

### Magento

**There is no automatic way back.** `cli/setup` upgrades the database, and older code does not undo that; `cli/staging/deploy` refuses an older commit.

1. **Prefer a fix forward:** revert the change on `main` in a pull request, and release it as an update: staging with the *Staging deploy* workflow or by hand, production by hand (`git fetch origin && git merge --ff-only <commit>`, `cli/setup`, `cli/production/check`). A module's new tables and columns stay, unused, unless the revert says otherwise.
2. **A broken Adobe patch:** `magento/README.md`, "Security patches on staging", step 4. It reopens a security hole, so for hours only.
3. **Data is damaged:** restore the provider's snapshot of the server. **Orders, customers and admin changes made since it are lost,** so this is the owner's decision, after `maintenance:enable`, with the current state saved first:

   ```bash
   dump=~/before-rollback-$(date -u +%Y%m%dT%H%MZ).sql.gz
   (set -o pipefail; umask 077; cli/docker/compose exec -T db sh -c 'exec mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" --single-transaction "$MARIADB_DATABASE"' | gzip > "$dump") &&
     gzip -t "$dump" && zcat "$dump" | tail -n 1 | grep '^-- Dump completed' || echo "THE DUMP FAILED: do not restore"
   ```

   **Go on only when it prints `-- Dump completed`.** The dump is then the only copy of what the restore loses, and the restore replaces the server's disk, so copy it off first, from the Mac: `scp <production-ssh>:before-rollback-*.sql.gz .`

   It holds customers' data: delete both copies once they are no longer needed. After a restore, run section 1's step 2, because the storefront may hold pages newer than the database.

## 5. Rotate a secret

**Who:** the owner, or a session on his Mac that he has told to (`docs/WORKFLOW.md`, section 1): staging's secrets too. Rotate at once after a leak; otherwise when someone with access leaves.

| Secret | Held by | While it rotates |
|---|---|---|
| `ORIGIN_SECRET` | `edge`, Vercel, cloud sessions (staging's) | Nothing breaks: `edge` accepts the previous one too |
| `REVALIDATE_HMAC_SECRET` | Magento, Vercel | The bridge waits and catches up |
| `EDITOR_HMAC_SECRET` | Magento, Vercel | The visual editor does not work until the redeploy |
| `SESSION_SEAL_SECRET` | Vercel | Everyone is signed out and guests lose their carts, unless the old value is kept as previous |
| `OPS_TOKEN` | Vercel, and the file it is kept in | Nothing |
| The admin's password and two-factor secret | The owner, `.env` | Nothing |
| The encryption key | `app/etc/env.php` | Admins and customers are signed out |
| The SMTP password | The provider, `.env` | Mail fails between the two steps |

**The commands for Vercel** below are staging's. `cli/staging/vercel-env` writes staging's variables only; production's are set as P7-2 (#76) sets them, by the owner in the project's settings. After any change in Vercel the storefront must be **redeployed**: a deployment keeps the values it was made with. For staging: `npx --yes vercel@65.16.0 redeploy <the staging deployment's URL>`.

### The origin secret

1. On the server, move the value to `ORIGIN_SECRET_PREVIOUS`. It refuses a second run, which would lose the value the storefront still sends:

   ```bash
   if grep -q '^ORIGIN_SECRET=.' .env; then (umask 077 && awk -F= '$1=="ORIGIN_SECRET"{v=substr($0,15)} $1=="ORIGIN_SECRET_PREVIOUS"{next} {print} END{print "ORIGIN_SECRET_PREVIOUS=" v}' .env | sed 's/^ORIGIN_SECRET=.*/ORIGIN_SECRET=/' > .env.new) && mv .env.new .env; else echo "ORIGIN_SECRET is already empty: run cli/setup before rotating again"; fi
   ```

2. `cli/setup`: it makes a new value and restarts `edge` with both.
3. From the Mac, `magento/cli/staging/vercel-env <staging-ssh> <vercel project>`, and redeploy. For staging also replace the cloud environment's network secret (`magento/README.md`, "Cloud sessions").
4. Check that the storefront works: a product page, and adding to the cart.
5. Retire the old value: `sed -i 's/^ORIGIN_SECRET_PREVIOUS=.*/ORIGIN_SECRET_PREVIOUS=/' .env && cli/setup`. Previews and deployments made before step 3 stop working. **After a leak, only this step ends the old secret's use.**

### The bridge's and the editor's secrets

1. On the server: `sed -i -e 's/^REVALIDATE_HMAC_SECRET=.*/REVALIDATE_HMAC_SECRET=/' -e 's/^EDITOR_HMAC_SECRET=.*/EDITOR_HMAC_SECRET=/' .env && cli/setup`.
2. `vercel-env` as above, and redeploy.
3. On the server: `cli/docker/magento shubo:nextcache:drain --once --retry-now`, then `shubo:nextcache:status`: 0 failures and a new last success. Between steps 1 and 2 it shows 401, as expected.

### The session secret and the ops token

`magento/cli/staging/vercel-env <staging-ssh> <vercel project> --rotate-generated` replaces both, and redeploy. Everyone is signed out. To avoid that, the old value has to be put into `SESSION_SEAL_SECRET_PREVIOUS` for 30 days, and Vercel does not show a sensitive value again: it works only where the owner kept it. After a leak, don't keep it: signing everyone out is the point.

### The admin's sign-in

- Password: in the admin, *System > Permissions > All Users*; then put it in `ADMIN_PASSWORD` in `.env` as the record.
- Two-factor: `sed -i 's/^ADMIN_TOTP_SECRET=.*/ADMIN_TOTP_SECRET=/' .env && cli/setup`, then scan the new secret into the authenticator.

### Magento's encryption key

```bash
cli/docker/magento maintenance:enable
cli/docker/compose stop cron
cli/docker/magento encryption:key:change
cli/docker/magento cache:flush
cli/setup                               # writes the encrypted settings again, starts cron, ends maintenance
```

The old key stays in `env.php` to read old values. Save the new `env.php` wherever the server's backup is kept: without its key the database's encrypted values are lost.

### The SMTP password (production)

Make a second password or key at the provider, put it in `SMTP_PASSWORD` in the server's `.env` with an editor, run `cli/setup`, request a password-reset e-mail and see it arrive, then delete the old one at the provider.

### Everything else

- Composer's keys and the GitHub token on a server: `magento/README.md`, "Staging server", step 3.
- GitHub Actions' secrets (the snapshot's keys, the recordings' token, the staging deploy key): `magento/README.md`, "The owner's set-up".
- The review workflow's token: `docs/COMMANDS.md`, "Pull requests".
- The database's passwords are reachable only inside the server's Docker network. Rotate them by building a new server.
- After a break-in, rotating is not enough: check first, as `magento/README.md`, "Security patches on staging", step 1, says.

## Executed on staging

Fill in a row when the procedure has been run by following this file. Fix the file where it was wrong. The steps that need SSH are the owner's, or a session's on his Mac; those marked *rotation* and *repair* need his go-ahead (`docs/WORKFLOW.md`, section 1).

| Procedure | How to try it on staging | Date | Result |
|---|---|---|---|
| 1.1 One tag | Send one product's tag, see it leave the queue | | |
| 1.2, 1.3 The whole storefront | Through the bridge, then with the ops token | | |
| 1.4 Magento's caches | `cache:flush`, then a product page | | |
| 1.5 Resized images | Empty the cache; an image answers `X-Cache-Status: MISS`, then `HIT` | | |
| 2 The bridge | Read the status; stop `cron`, save a product, see it queue; start `cron` | | |
| 3 The checkout's switch | On, a refused add to cart, off, an accepted one (once a release with #81 is on staging) | | |
| 3 Magento's maintenance (*repair*) | On and off, with the storefront's home page open meanwhile | | |
| 4 The storefront | A revert released to staging. Instant Rollback cannot be tried on staging: try it on production before launch | | |
| 4 Magento | A revert released with the *Staging deploy* workflow; the database dump taken and deleted | | |
| 5 The origin secret (*rotation*) | All five steps | | |
| 5 The bridge's and editor's secrets (*rotation*) | With the origin secret's, in one `cli/setup` | | |
| 5 The session secret and ops token (*rotation*) | `--rotate-generated` | | |
| 5 The admin's sign-in, the encryption key (*rotation*) | | | |
