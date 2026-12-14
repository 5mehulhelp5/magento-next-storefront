### 2026-12-13 — #551 Audit of our Magento additions

Wrote `docs/research/18-magento-additions.md`: every addition of ours to Magento 2.4.9, grouped as changes core behaviour (A1–A10), beside core (B1–B5) and test or demo only (C1–C4), with a summary table at the top. For each item it gives what stock does, what ours does (class::method, before/after/around, or the event), why (decision or issue), where it runs, the upgrade risk and whether it could be dropped. The summary table was posted on #551 and the issue labelled `needs-owner`. Nothing in `magento/` or the storefront changed.

Read in full: every `etc/**/*.xml`, `schema.graphqls`, `webapi.xml` and `db_schema.xml` of the seven modules in `magento/app/code/Shubo/`, their plugins, observers, cron classes and the one data patch, the admin UI component XML, each module's README, `magento/patches/` with `series` and `README.md`, `magento/composer.json` (no Composer patches plugin), `app/etc/config.php`'s module list and `magento/cli/setup`'s `config:set`, `setup:install` and `setup:config:set` calls. Not read: `shubo/module-sample-catalog` and stock 2.4.9's own code, because a cloud checkout has no `vendor/`. The document says so, and it marks stock defaults as not verified.

Found and filed: #557. The test and demo modules are enabled in the committed `config.php` and installed by `cli/setup` on every stack, and the production step that would disable them is named nowhere in P7-1.

Revised on #559 after the Claude review (12 findings) and the coordinator's fact-check: C0 added (what the control token unlocks beyond fixtures), A10 completed (the bridge and editor settings, the TOTP secret, `ADMIN_TWO_FACTOR=off`; default-scope overwrites), the missing admin sections and ACL, the replaced row-actions column, the note that no preference is on core, `magento/docker/` listed as not read, and stock-Magento claims marked as not verified. #557 got the specifics of C0.

**Verified:** read only. Every file:line in the document was read in this checkout at `76ca9b03`. No Magento, no tests and no browser were run.
