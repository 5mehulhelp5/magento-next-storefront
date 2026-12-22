### 2026-12-22 — #660 A category's hover prefetches another category in full

**Cause.** The refine route had one shell for every category, rendered with the category unknown, so its layout was unfinished. The filter links prefetch it, and Next.js 16.4.6's router took that layout for every category's. A hover on another category's link then left the layout out, and the click waited for the server. Shown by blocking only the refine segments' requests in the browser: 5 of 5 held clicks commit, against 0 of 5.

**Changed.** The refine page has a `generateStaticParams` with the placeholder alone, so its segments are rendered per category, and a client component `RequestUrl` that keeps its HTML rendered per request. Why both, what was measured and what was rejected: D-219. Spec 02 section 7 and spec 01's note on the refine view say the same. `navigation-pending.spec.ts`'s test of #660 lost its `test.fail()`.

**Found on the way.** Static params alone moved the grid 52 px on a filtered full load.

**Verified** (fixture origin, `next start`, a cloud session). #660's test and the prefetched click beside it: 10 of 10. The listing, prefetch, first-paint, static-shell, late-slot, warm-up, leak and template specs: 162 passed; after the last change (the placeholder written as the default view writes it, so it asks Magento for nothing), the late-slot, refine, warm-up, static-shell and first-paint specs again. With `RequestUrl` taken out, `late-slots.spec.ts` fails on the filter chips, on the phone and the desktop, so it guards that part. `check:bundles` and `check:local --commit` pass.

**Not verified:** Vercel, local Magento, and the design boards and byte budgets, which are CI's.

**Not #658:** its early line did not show in these runs.
