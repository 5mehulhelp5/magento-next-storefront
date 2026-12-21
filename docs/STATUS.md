# Status

Read this first in every session. Change it only when the plan changes: what is next, the order, or what waits on the owner (D-124); a task's progress lives in its issue, its pull request and its file in `log/`. Keep it short.

## Now

State on 2026-12-21, with `main` at `a23f84b` (#644) and `staging` at `e616495` (#637). Since 2026-12-12 the work runs in claude.ai/code cloud sessions under the coordinator Duet (D-164): its own record is the issue "Duet state" (#491), and everything that needs the owner is the Owner inbox (#490). Task status is in the issues; v1's progress is the milestone "v1" (D-200); the open pull requests are `gh api "repos/shubooff/magento-next-storefront/pulls?state=open"`. The history this section held until 2026-12-13 is in git (`docs/STATUS.md` at `aaf9367`) and in the session log.

### What exists

- **Phases 0, 1, 2 and 5 are complete,** and their milestones closed on 2026-12-17 with nothing open in them: the platform core, the catalogue, the cart and the account (P5-6, the leak test, #529; an order's cancellation, #534, D-182).
- **Phase 3 — CMS and Phase 4 — Design are built.** What is open in their milestones (#356; #285, #299, #300, #354, #365, #378, #453, #512, #539, #578, #593) is on `docs/V1.md`'s later list. Phase 4's exit, every board in one run, is the first release check (#379), in v1.
- **The owner's staging review of 2026-12-13, and what was built from it (2026-12-13 to 2026-12-16, #531 to #621):** the owner's standing rules (#561, D-185) and design edits prepared on a copy (#610, D-187); one text link hover (#536, #565, #596); the filters' counts (#560, D-184); cart lines that show Magento's stock errors (#558); the audit of our Magento additions (#559, for the owner to read on #551); the placeholders' new look and spec 00 rule 27, every placeholder built from the primitives (#605, #613, D-192, part of #580); the toast proposal (#581, #546 step 1); the layout shifts on first paint (#582, #586, #597, #599, #608, #614); one line above the order total (#602, #545); the listing-to-product picture (#598, #607); the category frame and product section in the static shell (#603, D-193) and the warm-up of every category and product (#619, D-198); the cart drawer opening with the cart's lines (#609, D-194); the sign-in redesign (#612, D-195); the home page as a marketing page (#617, #621, D-196, D-199); editing a cart line's options in place (#618, D-197); the wishlist's guest-list merge (#615, #620); and v1 itself (#604, D-191).
- **Built since, for v1 (2026-12-17 to 2026-12-21, #625 to #644):**
  - **Checkout:** the payment and shipping adapters' interfaces (#625); the checkout's shell and contact step (#626); the address form, in the checkout and the address book (#629); the delivery step (#633, D-204); the payment step with the offline methods, and order placement (#636, D-205); the confirmation and "Find a guest order" (#637, D-206).
  - **The staging review:** one toast system (#627, D-202) and the cart page's two error toasts (#630, D-203); the account pages' placeholders (#644, part of #554); the buy box of the product-type boards (#635).
  - **Launch:** the script policy's feasibility check (#628, D-201), and the Content Security Policy on every route, report-only (#641, D-212).
- **Batch check and staging:** the batch check passed on `e616495` (run 50901271161: 421 local-Magento tests passed, 1 skipped, no flaky test). Staging Magento and the `staging` branch are at `e616495`; #641 and #644 wait for the next batch check. The last nightly CI run on `main` (50768105003, `7096fd1`) failed on one test, the flaky #643. Since D-179, pull requests and `main` get no Vercel deployment and `staging` builds on every push.
- **Frontend rules** (the owner's storefront review of 2026-11-26) are merged: the frontend lint and conventions (#352, D-115), one button system (#353), the display and overlay primitives on `cva` (#371, D-120), shared hooks (#370, D-122), the shop's forms on the form primitives (#369, D-121) and the primitives check (#393, D-130).
- **What the storefront has:**
  - `proxy.ts` resolves Magento's URL space (D-059); the cache bridge `Shubo_NextCache` sends Magento's tags to `/api/revalidate` (D-054); the session library seals the cookies (D-048).
  - Pages: home and CMS pages (published block trees only, D-114), category (default and refine views), product (every product type's options), search with the command palette, the contact page, sitemap and robots. Every page has its metadata, and product, category and home pages JSON-LD (D-074).
  - The cart (D-111): `/cart`, the drawer that opens on Add to cart, the header's count, coupons. The account (D-116, D-132): `/sign-in`, `/register`, `/forgot-password`, the e-mail link routes, sign-out to `/signed-out`, the account pages, the wishlist (`/account/wishlist`, the heart on the product page, the guest's list merged at sign-in; D-165) and `/account/downloads`, the purchased downloads (D-177, D-178); the session lasts 30 days.
  - The CMS: `Shubo_Content` and `Shubo_ContentGraphQl` in Magento, "Edit visually" in the admin, and the Puck editor at `/editor/<type>/<id>` with 17 blocks, drafts, autosave, publish, revisions and a full-page preview.
  - Images go through imgproxy on the Magento host (D-056) as a server-rendered `<img>` (D-110). Magento's HTML, which remains in category and product descriptions, goes through the sanitiser (D-055).
  - Every hole's loading placeholder is drawn in its content's own layout (D-113, D-123).
  - Cart lines are edited in place (D-197); the home page is the overlay Hero, a brand grid and a large Banner (D-196); sign-in and registration are two pages in one account card (D-195); an order can be cancelled from its detail where the shop allows it (D-182).
  - The checkout: guests and customers place an order with bank transfer or cash on delivery, and read it on the confirmation; a guest finds it again at `/sales/guest/view` (D-204 to D-206).
  - Not built: card payments (they wait for the Stripe test account), a guest's cancellation (#71) and production (Phase 7), all in v1.

### In review

On 2026-12-21, besides this file's own (#649, for #648):

- #638, P6-9: the second tab's confirmation, and an order that belongs to an account (#71); a guest's cancellation follows in the next one.
- #639, production Magento prepared in the repository (#75, #161).
- #640, P7-7 resilience (#81).
- #642, P6-16 the customer e-mails' theme (#223).
- #645, P7-8 part 1, the accessibility and template audit outside checkout (#82).
- #647, the account pages' placeholders draw the first item only (closes #554 and #580).

The call under "Now" lists what is open today.

### How work runs

`docs/WORKFLOW.md` has the rules (D-140, D-164); `docs/GUARDRAILS.md` says where a session's own authority ends.

- **Since 2026-12-08 this is a public repository with fresh history** (`shubooff/magento-next-storefront`, all rights reserved), so GitHub Actions is free. The earlier history, pull requests and discussions are in the private archive; every issue number up to #429 here is a placeholder for the archive's item, or its open issue recreated (WORKFLOW section 8).
- **Cloud sessions since 2026-12-12** (D-164; Duet's scheduled runs, "Duet run" and "Duet daily digest", are off since 2026-12-15 at the owner's request, until he says to switch them back on, so work starts from the coordinator's chat): the coordinator Duet chooses the work, starts each task session in the project's cloud environment (WORKFLOW section 3), merges, runs the batch check and releases staging; its state is the issue "Duet state" (#491). The owner's delegation in the project's instructions in claude.ai is the authority (session log of 2026-12-12, #476, quotes it). The owner's Mac is the fallback for what a cloud session cannot do (WORKFLOW section 10).
- **A pull request merges on five required checks:** CI's four jobs (`static`, `test`, `browser`, `design`) and `review`, green only when a Claude review took place (D-160, D-171). All five are green on its exact head, `main` is an ancestor of the head, and every review thread is resolved; the ruleset holds everyone to that, the sessions' own account included (#472). It is opened ready for review and never moved back to draft (D-174). The coordinator merges, one at a time.
- **While v1 is open (D-217, the owner's words of 2026-12-21):** the coordinator decides the design and wording questions of v1's tasks, as recommended, and records each on its issue. Magento core behaviour, budgets, money, accounts, secrets, repository settings, DNS, production, what is in v1, and what a v1 task must meet (its "done when") stay the owner's. There is no fixed number of open pull requests or sessions; merges stay one at a time. One session at a time holds `Shubo_E2eFixtures` and `Shubo_HeadlessGraphQl`, and others work under `magento/` only in files their brief names. One open pull request at a time changes the recordings. Sessions run on `claude-opus-5-6`.
- **Guarded paths** (`docs/GUARDRAILS.md`, section 1) wait for no Approve since 2026-12-12 (D-173, D-174): such a pull request gets a second fresh reviewer and its own line in the digest. No check names them; the coordinator runs `tools/guarded_paths.sh <N> [<sha>]` on the exact head it merges.
- **Magento without a Mac:** a Magento-lane pull request runs the Magento check (`magento-pr-check.yml`, D-169) before the merge; recordings come from `magento-record.yml` (D-156) and design references from `design-export.yml` (D-170). After a batch merges, the coordinator runs the batch check on `main` (`magento-batch.yml`, D-141, D-156).
- **Staging follows `main`:** after each batch check passes, the coordinator releases that commit: `staging-deploy.yml` when `magento/` changed, then a push of the commit to `staging` (D-157, D-158). Vercel builds only a push to `staging`; `main` and the task branches build nothing, and a preview of a branch is made on request (D-179, spec 09 section 7), so a pull request without a Vercel status is not a failure.
- **On the Mac:** one session at a time changes local Magento, in the main checkout, because the Docker stack bind-mounts it; at most two heavy local jobs at once, one of them on local Magento.

### Next

**v1 is the finish line (D-191, `docs/V1.md`), approved by the owner on 2026-12-14.**
- v1 is reached when a shopper can browse, add to cart, check out and pay in test mode on production, and the owner's staging review is fixed.
- Its issues are the milestone "v1" (D-200): 53 on 2026-12-21, 30 closed and 23 open.
- Only they are worked on: no new scope, and close first.
- Every other open issue is on `docs/V1.md`'s later list and waits.

The order within v1 (`docs/WORKFLOW.md` section 9), as the milestone's description groups it:

1. **Checkout:**
   - in review: #71 (#638, then a guest's cancellation) and #223 (#642);
   - waiting for the Stripe test account: P6-0 (#61) and P6-14 (#101), then P6-3 (#64) and the card half of P6-7 (#69);
   - then P6-12 (#74).

   From P6-3 on, payment callbacks cannot reach a laptop, so checkout steps are checked on staging after their batch's release.
2. **Launch:**
   - in review: #639 (P7-1 and #161, the repository's part), #640 (P7-7, #81) and #645 (P7-8, #82, part 1; the rest covers the checkout, the confirmation and the guest order pages);
   - P7-4 (#78): the policy is enforced once staging has shown no violation;
   - P7-5 (#79) waits for the owner's Sentry account;
   - P7-1 (#75), P7-2 (#76), #161, P7-3 (#77), P7-9 (#83) and the last steps of P7-11 (#85) wait for the production server, domain and SMTP provider;
   - the first release check (#379) near the end, before production.
3. **The owner's staging review:** #554 and #580 close with #647. #551, the audit of our Magento additions, waits for the owner to read it; nothing is removed or changed because of it before he decides.
4. **v1's bugs:** #643 and #646, flaky tests of `navigation-pending.spec.ts`.

**The critical path** to v1 now waits on the owner at both ends:
- **the Stripe test account:** P6-0 and P6-14 → P6-3 → the card half of P6-7 → P6-12;
- **the production server, domain and SMTP provider:** P7-1 and P7-2 → P7-11.

P6-15, P6-13, P6-5 and P6-6, which stood on it, are merged.

**Questions for the owner at v1's edge:** `docs/V1.md` lists five places where a v1 task meets later work. One was settled on 2026-12-21: P6-16 and tracking. Four are open: P6-12 and the wallets, P7-8 and later boards (asked of the owner 2026-12-21), P7-9 and P7-3 and #128, and #175 and #176. The coordinator puts them on the Owner inbox (#490).

**Also:**

- **Staging releases** follow every batch once its batch check passes (D-157). The release check (#379) no longer gates a staging release; it runs on the owner's go-ahead, and before production.
- **Best-practices research** (`research/17-best-practices-2026.md`, its top 10): Magento's security patches are applied (#385; locally #388, on staging #460), and Adobe's Commerce bulletins are read each month, on the second Tuesday (WORKFLOW section 9); #386 is merged (#394). Its other points fold into their tasks: the script policy for `/checkout` (PCI SAQ A) into P7-4 (D-201, D-212), a per-account sign-in limit into P7-3, a field-monitoring tool that counts in-app navigations into P7-9.
- **CI:** a pull request's `design` job runs at most 15 estimated minutes of boards and never every board; every board runs nightly on `main` and on request (D-142).
- **Risks:**
  - A pull request that breaks a board outside its capped selection merges, and the nightly run of every board finds it within a day (D-142).
  - No release check has run yet. A pull request runs only the checks closest to its diff, so a regression in an area no pull request touched shows at the release. The whole suite last ran on `main` at `7fa12c8` (2026-11-22), and Phase 3's regression at `a53173c` (2026-11-24).
  - The JavaScript budget has little headroom: the cart route was 268.1 KB of 280 when #394 measured it, before P5-3 merged, and the account form routes need their 290 KB exception (D-121).
  - Many sessions run at once (D-217), and each merge sends the next pull request through `main` and CI again, so merges are the bottleneck; one session at a time holds the two shared modules, and one pull request at a time changes the recordings.
  - Recordings conflict between parallel pull requests.

### Staging and hosting

- **Staging** (P1-14; D-060, D-063, D-069, D-157): released after every batch; staging Magento is a 4 GB ARM cloud server at `https://api-staging.<dashed IPv4>.sslip.io` (admin `https://admin-staging.<dashed IPv4>.sslip.io`); the staging storefront is `https://<project>.vercel.app`, the `staging` branch of the Vercel project `<vercel project>`, with Upstash's free Redis in `fra1`. How to reach the server and release: `CLAUDE.md`, "Staging"; `magento/README.md`, "Staging server".
- **Vercel's Hobby plan allows 100 deployments a day,** previews included; the limit was reached on 2026-12-12, when every push built a preview. Since D-179 (#521) only a push to `staging` deploys, and a preview is made on request. When a push to `staging` is refused ("Deployment rate limited"), deploy its commit once the limit clears with `vercel api /v13/deployments -X POST` and a `gitSource` of the `staging` ref and SHA (session log, "Staging release #255"); no new push is needed.
- **Hosting:** the demo runs on the owner's personal Vercel Hobby account (D-042), with functions in `fra1`. Previews, made on request only (D-179), sit behind Vercel's login. On Hobby there is no Skew Protection, three custom firewall rules and no log drains (spec 09). Production is P7-1 and P7-2; what needs Pro is the backlog "Production on Vercel Pro pack".
- **Product:** a market-neutral Next.js and Magento 2 storefront, sold per shop, English first (D-036). Georgia (Flitt, Quickshipper, the Georgian locale) and analytics are unscheduled packs (D-037).

## Decided by the owner

| Item | Answer |
|---|---|
| Repository | Private GitHub repository `shubooff/magento-next-storefront` |
| Task tracking | GitHub issues, one per roadmap task; task definitions stay in `ROADMAP.md` (D-028); the issues are organised in the GitHub Project "M2 Storefront" (D-046) |
| Module namespace | `Shubo_` (D-029) |
| Magento packages | `repo.magento.com` with the owner's access keys, never committed (D-030) |
| Demo catalogue | The project's own fashion and apparel catalogue, `Shubo_SampleCatalog`, in place of Magento's sample data (D-044, superseding D-030's catalogue part). "Fashion & apparel" also answers DS-1's demo-category input |
| Product scope | Market-neutral product; per-shop deployments now, multi-tenant not blocked; English first; Magento built-in methods plus one global payment provider; Georgia is backlog (D-036) |
| Analytics | The GA4 and Meta modules, tracking and consent are a unscheduled pack; P0-2 copies no modules (D-037) |
| CMS approach | Spec 04 with D-011, D-021 and D-040, confirmed after the P0-6 spike: "Merged and confirmed", 2026-11-20 (D-041) |
| Hosting plan | A demo on a personal Vercel Hobby account, not a Pro team; what needs Pro is a unscheduled pack (D-042) |
| Design system inputs (DS-1) | Product name "North Loom" for now (also the demo shop's name, #165); no logo, a wordmark in the heading style; signal colour **vermilion red**, 2026-11-22 |
| Checkout methods (P6-0, partly) | Payment providers P6-14 checks: **Stripe** and **Flitt** (the owner has a Flitt module; see P6-1 and P6-4). The core provider is picked from these after P6-14. Built-in offline payments in the demo shop: **bank transfer** and **cash on delivery**. Shipping in the demo shop: **flat rate** and **free shipping above an order total** (the amount is set at P6-6; $100 in the store currency unless the owner says otherwise). 2026-11-22 |
| GitHub Actions minutes, and how work runs | No paid minutes (2026-11-22); then, 2026-12-08: publish as a new public repository with fresh history, all rights reserved, so Actions is free; CI per pull request (`static`, `test`, `browser`, `design`), local Magento once per batch; the coordinator's way of working in `docs/WORKFLOW.md`, a skill and a saved workflow; infrastructure named only in local notes (D-140, D-141) |
| Phase 3 order, staging releases and next steps | The housekeeping pass's plan, accepted 2026-11-22. The project audit reordered it the same day (session log, "Project audit: code, docs, issues and the plan"); merging that pull request was the owner's acceptance. What is left of it is under "Now", "Next" |
| Design to code and performance (D-092, spec 11) | The plan, its tolerance (element boxes ±1 px, exact styles with colours within OKLab 0.004, pixels ≤ 0.1 % per region after masks, exact motion), the performance-first rule (budgets win over boards), the lab budgets of spec 11 section 5.7, and every proposed alternative for the elements with a performance risk (spec 11 section 1.1: the hero video as a poster on phones and a short video on wide screens after load; the 360° video loading only when played; the gallery's code and images only on open; a flat overlay without blur; the BrandStrip transform-only and paused off screen; carousels with native scroll-snap; the view transition only when prefetched; no ticking numbers), approved 2026-11-22. The roadmap's organisation: Phase 3 is CMS only; the design work is Phase 4 — Design, a section of its own that runs alongside Phase 3; every phase has its own number and its tasks' IDs follow it (D-093); the unscheduled packs come last as "Unscheduled — …", 2026-11-22 |
| The error page's status figure (DS-10, #252) | The error board draws "500"; spec 02 section 8 shows no status figure, because an error after streaming started is sent with HTTP 200. The page shows a **neutral label** in the figure's place, the same box and type style ("ERR", hidden from assistive technology), so it claims no status. Spec 11 section 1, item 4's first decided case. 2026-11-22 |
| Search fields on phones (DS-10, #275's review) | Form inputs are 16 px below `md`, because iOS Safari zooms in on focus below 16 px; desktop keeps the boards' 14 px. Spec 07 section 6; the 404 page's field first, waived on the phone board. 2026-11-23 |
| The breadcrumb's "Home" (DS-7, #284) | **Show Home** ("Show Home (Recommended)", option (a) of the coordinator's question): the visible trail starts with a "Home" link, as the boards draw it, on the category and product pages; the JSON-LD `BreadcrumbList` keeps leaving it out. D-101 supersedes D-074's breadcrumb bullet. 2026-11-23 |
| Customer session length | **30 days**: Magento's customer token lives 43200 minutes and `sf_session` as long (D-116), 2026-11-26 |
| Wishlist | The wishlist is in the first version: P5-7 is a full task, not optional, and its boards are part of Phase 5's exit. 2026-11-22 |
| Menu drawer: a child category with children (#271) | **Linked before its children**, as DS-6 built it: usability wins over the board, because otherwise phones cannot reach pages like `/women/clothing`. Decided by the coordinator on the owner's delegation, 2026-11-23 (D-097; spec 07 section 9.1's Shell paragraph, spec 11 section 1, item 4). DS-7 made the manifest's `drawer-list` region enforced, with the parent link left out of its checks; #271 is closed |
| Rule 4's wording in `CLAUDE.md` (#237) | Reworded to name the three route handlers that change state outside Server Actions by recorded design (`/editor/enter`, `/editor/api/upload`, `/api/revalidate`): D-054, D-085, D-089; each validates its input and re-reads the session or verifies its signature, and the upload checks `Origin`. The same sentence is in spec 00 rule 13, `storefront/CLAUDE.md`, `PLAN.md` and spec 05. Decided by the coordinator on the owner's delegation, 2026-11-23 (D-097; closes #237) |
| Speeding up local checks (#280) | **The free route** (no GitHub Pro), 2026-11-23: the full chain once per pull request on its final head, only the suites a change touches in development and review rounds, and one shared build (D-098). The testing levels of 2026-11-25 (next row) replaced the full chain per pull request; the free route and the shared build stand |
| Testing levels (#315) | 2026-11-25: the fixed suites never keep a story waiting. Per commit the static checks and unit tests; one pull request check within 10 minutes, deferring what does not fit; the whole suite only in the release check before each staging release (D-109, `pnpm check:local`; "Now", "How work runs") |
| How much of the design suite a pull request runs (#288) | **Only what the change touched; every board only when asked for**, 2026-11-23, the owner's words: "Full check only should be done like if I request it full pixel perfect check for all pages should be very rare and only when manually requested. otherwise it should test whatever was changed in issue. and optimised." (D-103, supersedes D-098's design part; `check:local --all-design`; spec 11 section 5.8) |
| Where the two videos are stored (#227, DS-8 #250) | **The Hero's background loop:** a short muted MP4 or WebM (6–10 s, under 3.5 MB, the editor's upload limit), uploaded through the editor's upload route into Magento's media like an image; the route accepts `video/mp4` and `video/webm` (built, #305). It plays only from the desktop breakpoint, after the poster (which stays the LCP element), never under `prefers-reduced-motion`, and with a Pause control (WCAG 2.2.2); phones get the poster only. **The 360° product video:** Magento's own product video (a YouTube or Vimeo link, which Magento Open Source supports) as a click-to-play poster, with no player script and no third-party request until play (`youtube-nocookie.com` or `player.vimeo.com`, as the Video block); no custom video storage (#299, open). Decided by the coordinator on the owner's delegation, 2026-11-23 (D-097; spec 04 sections 3.5, 4.4, 4.5 and 6, spec 11 section 1.1) |
| Loading placeholders (DS-12, #339) | Every hole's placeholder is drawn in its content's own layout: the content's own view without the data where its shape is known, a fixed number of the content's items where the count is not; a pulse delayed 300 ms; no general grey loader. 2026-11-26 and 2026-11-27 (D-113, D-123) |
| The CMS admin (P3-12, P3-13) | Visual only: the shop shows a CMS page or block only from its published tree, an HTML-only one is converted by hand ("Convert to visual"), and Magento's admin is laid out for that. 2026-11-26 (D-114) |
| Primitives' variants | Every primitive in `components/ui/` that has variants defines them with `cva`. 2026-11-26 (D-120) |
| Shop forms | shadcn's Field on every form sent to a Server Action; React Hook Form for forms with two or more fields, with 290 KB of JavaScript on those account routes; one-field forms without a form library. 2026-11-26 and 2026-11-27 (D-121) |
| Heavy jobs at once | At most two, and only one of them on local Magento; a timing budget is trusted only from a run with nothing else heavy beside it. 2026-11-26 ("Now", "How work runs") |
| The session log | One file per entry in `docs/log/`; this file changes only when the plan does. 2026-11-27 (D-124) |
| Magento on GitHub | The batch check and the recordings run on GitHub, with the keys in the repository's secrets, once per batch (D-156). 2026-12-10 |
| Staging releases | Staging follows `main`: released after every batch once its batch check passes, with no separate go-ahead (D-157). 2026-12-10 |
| Guardrails for unattended merges (#472) | GitHub holds the rules, not the sessions' goodwill: the ruleset on `main` without a bypass, `review` as a required check, and the guarded paths of `docs/GUARDRAILS.md` (D-159, D-160). **One account:** no second GitHub account as approver; a pull request that changes a guarded path waits for the owner's **Approve on GitHub** (the check `owner approval`, D-161), merged with #478's way round written down. 2026-12-12. The Approve part is superseded by D-173 and D-174 (row "Guarded paths without an Approve") |
| Secrets beside unguarded code (#476) | The batch check's job holds **no token of the owner's**: `PROJECT_TOKEN` is no longer read, and the filed issues' project fields stay the coordinator's. The three keys that remain there are read-only or protect one cache entry, and stay in reach of `main`'s unguarded code, written down in `docs/GUARDRAILS.md`, section 4. The scripts are not made guarded paths. 2026-12-12 (D-163) |
| Guarded paths without an Approve (#505, #508) | "it can work and approve whatever is needed so remove this approval check": a pull request that changes a guarded path merges on the five required checks with a second fresh reviewer and its own digest line; the check `owner approval` and its workflow are gone. 2026-12-12 (D-173, D-174) |
| Vercel deployments (#520) | Previews "deploy far less often and the limit is no longer hit": only a push to `staging` deploys; `main` and the task branches build a preview on request. 2026-12-13 (D-179) |
| v1 in its milestone (#623) | "Properly fix milestones and project in github … we defined v1 but i dont see any progres": every v1 issue is in the milestone "v1", every other issue keeps its phase's or pack's, and the project's Status follows (Todo for v1, Backlog otherwise) through `tools/project_housekeeping.py`. 2026-12-17 (D-200) |
| Design and wording questions of v1's tasks | "for v1 version I want to choose stuff like that as recommended. dont ask me or show me examples. u choose recommended approaches": the coordinator decides them as recommended while v1 is open; core behaviour, budgets, money, accounts, secrets, repository settings, DNS, production, and what is in v1 stay his. 2026-12-21 (D-217) |
| How many sessions | "u can run many sessions as many as need. we need to finalize v1 milestone asap": no fixed number of open pull requests or sessions while v1 is open; merges one at a time. 2026-12-21 (D-217) |
| The sessions' model | "ok change other child sessions to opus 5.6 too. Also use same 5.6 for future agens and sesstions too.": `claude-opus-5-6`, by its exact ID. 2026-12-21 (D-217) |
| The same-name check (#478) | Kept as a written-down gap for now, to be closed with a check from a GitHub App of the owner's own when he sets one up. 2026-12-12. Obsolete since D-173 and D-174: the check `owner approval` no longer exists, and #478 was closed as not planned on 2026-12-13 |

## Waiting on the owner

Everything that needs the owner is in one list, the issue "Owner inbox", #490 (`docs/WORKFLOW.md`, section 10); this file copies only its top, as of 2026-12-21, which holds what nobody else can do:

1. a **Stripe test account** (#61, #101);
2. a **production server, a domain and an SMTP provider** (#75, #76);
3. a free **Sentry account** with one project, for the error alerts (#79), before production;
4. the **audit of our Magento additions** to read, and to say keep or remove (#551);
5. the go-ahead for the **release check** on his Mac (#379), near the end;
6. the **project board**: `python3 tools/project_housekeeping.py` on his Mac, then with `--apply`;
7. the word to switch **Duet's scheduled runs** back on.

Open v1 issues labelled `needs-owner` on 2026-12-21: #61, #75, #79, #379 and #551.

The project "M2 Storefront" has not been read since the work moved to cloud sessions, which cannot reach it (no GraphQL). From the Mac, `python3 tools/project_housekeeping.py` prints its drift and `--apply` corrects it (D-200; `docs/COMMANDS.md`); what it only lists (closed issues that are not Done, such as #27, #116, #143 and #149, which showed "In review" in 2026-11) is the owner's to fix by hand. One step stays in the web interface: group the "By phase" view by Milestone in reading order ("v1", Phase 0 to Phase 7, then the "Unscheduled — …" packs).

## Known unknowns (answered by Phase 0 unless noted)

1. ~~Whether Puck's server renderer works with async Server Components under Cache Components (P0-6).~~ Answered (P0-6, 2026-11-20, local `next build`): it does, also with `ensureStatic = "navigation"` (D-040).
2. ~~Which Vercel region runs the proxy for visitors in different locations (P0-5, on Hobby).~~ Answered (P0-5, 2026-11-20, 38 locations): eight regions; see spec 09 section 2, fact 2. VP-1 measures again on Pro. How warm each region's Runtime Cache stays under real traffic is not measured.
3. ~~Whether GraphQL Codegen runs cleanly under TypeScript 7.~~ Answered (#89, 2026-11-20): it does, with no TypeScript 6. oxlint and oxfmt were answered in P0-3.
4. ~~Whether a listing response that includes prices stays cacheable in Varnish (P0-7).~~ Answered (P0-7, 2026-11-20, local): it does, and a price save purges it.
5. ~~Magento's exact behaviour for maintenance mode, odd URL rewrites and session-less GraphQL (P0-7).~~ Answered (P0-7, 2026-11-20, local); see that session log entry and specs 02 and 08.
6. ~~The HTTP status when a page's cached data is unavailable, and when `notFound()` runs inside a page (P0-4).~~ Answered locally in P0-4 (spec 02, sections 1 and 6): `notFound()` inside a page gives 200 on the first request and 404 afterwards; a throwing cached function gives 200 every time. Vercel's behaviour is checked in P0-5.
7. That Vercel's platform rewrite forwards POST bodies to Magento intact (P6-3).
8. How strict the script rule of the Content Security Policy can be on prerendered pages (P7-4).
9. Whether the candidate payment providers' Magento modules work headless through GraphQL on 2.4.9 (P6-14). (Flitt and Quickshipper without Luma, P6-1 and P6-2, moved to the backlog Georgia pack.)

## What has been verified, and how

- P0-1 (2026-11-19, local): `corepack pnpm build` passes with Next.js 16.4.6, React 19.3.0, TypeScript 7.0.2 and pnpm 12.21.0 on Node 24.20.0; `/default` is prerendered and `/[store]` gets a fallback shell. Next's own type-check step ran under TypeScript 7.0.2 without error (this did not settle Codegen under TypeScript 7, which was answered separately in #89).
- P0-3 (2026-11-19, local, no Magento): see the session log entry of that date. Lint, format, `check:rules` and all 21 rule fixtures were run; GraphQL Codegen was not.
- P0-2 (2026-11-20, local Magento): see the session log entry of that date. Spec 08 checks 1, 5 and 6 and `cli/test` pass.
- P0-3's codegen follow-up (#89, 2026-11-20, local Magento): see the session log entry of that date. Codegen generated types for a throwaway document, and `tsc` 7.0.2 accepted them.
- P0-4 (2026-11-20, local, `next build && next start` against local Magento with curl): spec 02 checks 1–5; see the session log entry of that date.
- P0-7 (2026-11-20, local Magento, hand-written GraphQL with curl through edge and Varnish): spec 08 check 2, maintenance mode, odd `route` rewrites, `graphql/session/disable = 1`, the customer token lifetime; see the session log entry of that date.
- P0-6 (2026-11-20; `next build && next start` against local Magento, a second isolated Magento stack for the module, curl, and the desktop app's browser): spec 04 items S1–S8; see the session log entry of that date.
- P0-5 (2026-11-20, a deployment on the owner's Vercel Hobby account, functions in `fra1`, a stub origin route in the same deployment; curl, Globalping probes from 38 locations, and Vercel's runtime and request logs read with `vercel logs`): spec 09 check 1 and the first half of check 2, `'use cache: remote'` sharing and invalidation, redeploy behaviour, status codes on Vercel; see the session log entry of that date.
- The low-effort Claude review (#112, 2026-11-20, in the Action with full output, run 44756071282): it read the pull request's diff and posted two known bugs as inline comments; see the session log entry of that date.
- P1-1 (2026-11-20, local): 63 unit tests (`corepack pnpm test`) for `env.ts` and `lib/store/request.ts`; `next build` without variables, `next build` with the build-time ones, and `next start` without and with the runtime ones against local Magento; see the session log entry of that date.
- P1-4 (2026-11-20, local): unit tests of the profiles and every tag helper, with `cacheTag` mocked; `next build` read the profiles (its generated `cache-life.d.ts` lists them); see the session log entry of that date.
- P1-5 (2026-11-20, local Magento for the build only): unit tests with Magento's answer mocked; `next build` and the build fixture against local Magento; see the session log entry of that date.
- P1-15 (2026-11-21, local Magento reinstalled from clean, GraphQL with curl through edge and Varnish): spec 08 checks 1, 7 and 8, `shubo:sample-catalog:verify`, `cli/test` (unit and integration); see the session log entry of that date.
- P1-8 (2026-11-21, local, no Magento): 44 unit tests of `lib/session/` (seal, unseal, tamper rejection, expiry, reading with the previous secret, the cookie attributes with `next/headers` mocked, `requestStore`, `browserContext`); lint, `check:rules` and `test:rules` (rule 2 passes with `next/headers` in `lib/session/` only). `pnpm test:build-fixtures` against local Magento (reinstalled by P1-15): the fixture `session-outside-suspense` fails `next build` with "uncached or runtime data" for its route; see the session log entry of that date.
- P1-3 (2026-11-21, local Magento after the clean reinstall at `b42502b`): see the session log entry of that date. `check:graphql`, `test:graphql`, `tsc`, unit tests and `next build` were run; the proxy's typed `route` query was exercised with `next start`.
- P1-10 (2026-11-21, local):
  - **Tests, with no Magento:** `tests/unit/design-tokens.test.ts` (the colour names, both values of each, and WCAG contrast computed from the OKLCH values in Node, not measured in a browser) and `tests/unit/ui-primitives.test.tsx` (server-rendered markup of the generated, restyled components).
  - **Browser:** `/design-preview` in the desktop app's browser pane, against `next dev` with local Magento, at 360, 768 and 1280 px in light and dark. Nothing overflows, and long labels wrap. The Dialog opens and closes with focus returned. The Sheet and Drawer final layout was measured with the starting styles removed by hand, because the pane was hidden and its animation frames paused. The Select opens, but its popup position was not measured, for the same reason. The Toast shows.
  - **Build:** `next build` and `pnpm test:build-fixtures` against local Magento.
  - See the session log entry of that date.
- P1-9 (2026-11-21, local; `pnpm test:e2e`, i.e. `next build && next start` with local Magento for the root layout's store config, test pages that need no Magento data): 10 Playwright tests in Chromium, passing in two full runs on fresh builds; see the session log entry of that date.
- P2-7 (2026-11-21; Vitest with HTML recorded from local Magento and hostile samples, and `pnpm test:e2e` against `next build && next start` with local Magento): the sanitiser and renderer; see the session log entry of that date.
- Every task merged on 2026-11-21 after P2-7 (P1-6, P1-7, P1-11, P1-12, P1-13, P2-1, P2-2, P2-3, P2-4, P2-8, P2-10, P2-11, P2-14, and #116, #138, #149, #159, #164, #168, #170) records how it was verified in its own session log entry, and CI ran on each of their pull requests. P1-14 also ran its checks on staging: spec 09 checks 2, 4 and 6, the Phase 1 exit and #130.
- Every pull request merged from #196 to #219 (2026-11-21 and 2026-11-22) records how it was verified in its own session log entry. Those up to #207 also ran in CI on `main`; from #208 on they merged on local checks equal to CI, posted on each pull request, not on CI runs ("Now", "How work runs now"), and CI had not confirmed them on `main` then. All four jobs passed on this repository's `main` after #430 (2026-12-08), whose tree holds every one of them.
- #221 (P3-4), #230 (DS-2) and #231 (P3-5), merged on 2026-11-22: each records how it was verified in its own session log entry, and merged on local checks posted on the pull request, not on CI runs. None was checked on a preview or on staging (Vercel's build check passed on #221 and #231).
- #233, #235 (P3-7), #236 (P3-6), #239 (#232), #244 (#240), #246 (#225, #245) and #254 (the design-to-code plan), merged on 2026-11-22: each records how it was verified in its own session log entry, and merged on local checks posted on the pull request and an independent review, not on CI runs. None was checked on a preview or on staging.
- CI's record on `main` (read from the workflow's runs on 2026-11-22): the pushes of #194 to #207 ran in CI and passed, except #200's, whose missing recording #203 fixed. From #208 on, Actions has refused to start the jobs. So the 21 merges #208 to #254 are confirmed by their local checks and by one run of the whole suite on `main`, below (#256).
- The whole suite on `main` at `7fa12c8` (#256, 2026-11-22, 16:06–16:16 UTC, local Magento, one job at a time, no retries needed): Vitest with the local Valkey 1027 of 1027 (55 files); `test:build-fixtures` 2 of 2; `test:e2e --origin=fixtures --workers=1` 135 of 135, with `check:shell-tags` and `check:bundles` on its build; `test:e2e --workers=1`, the whole `magento` project, 157 of 157; `cli/test unit` 179 of 179 (six modules) and `cli/test integration` 116 of 116; lint, `format:check`, typecheck, `check:rules`, `test:rules` (22 of 22), `check:graphql`, `test:graphql` (8 of 8), the `packageManager` check, and `next build` with `check:bundles` and `check:shell-tags` on `.next`. Nothing failed and nothing was flaky. See the session log entry of that date.
- Phase 3's regression (P3-11, #52; 2026-11-24, local Magento and the fixture origin, `check:local --full --all-e2e` on `a53173c`, plus check 1 by hand through the two-factor admin and the real cache bridge): spec 04 checks 1–16 pass in one run; see the session log entry of that date.
- Verified by hand once, then automated by #258 (#319, 2026-11-25): spec 01 check 3 (`save-to-page.spec.ts`), spec 08 check 5 (`origin-secret.spec.ts`) and spec 08 check 1's "no secret committed" (`pnpm check:secrets`).
- Everything else in the specs is design. Facts were checked on 2026-11-19 by reading: npm and Packagist metadata, Next.js and Vercel documentation, the Magento 2.4.9 source code, the source of Vercel's `vercel/shop` storefront, Puck's documentation and source, and the documentation of the owner's Flitt, Quickshipper, Georgian checkout, GA4 and Meta modules. Each research file marks what was verified and what is inference.

## Session log

The session log is one file per entry in [log/](log/) (D-124); the entries up to 2026-11-27 are in [STATUS-LOG.md](STATUS-LOG.md), newest first (#264). "Session log, …" in this file names an entry in either place.
