### 2026-12-22 — #660 A category's hover prefetches another category in full

**Cause.** The refine route had one shell for every category, rendered with the category unknown, so its layout was unfinished. The filter links prefetch it, and Next.js 16.4.6's router took that layout for every category's. A hover on another category's link then left the layout out, and the click waited for the server. Shown by blocking only the refine segments' requests in the browser: 5 of 5 held clicks commit, against 0 of 5.

**Changed.** The refine page has the default view's `generateStaticParams` (D-198), so its segments are rendered per category, and a client component `RequestUrl` that keeps its HTML rendered per request. Why both, the numbers and what was rejected: D-219. Spec 02 section 7 and spec 01's note on the refine view say the same. `navigation-pending.spec.ts`'s test of #660 lost its `test.fail()`.

**Found on the way.** Static params alone moved the grid 52 px on a filtered full load; `late-slots.spec.ts` catches it on the phone and the desktop.

**Verified** (fixture origin, `next start`, a cloud session): D-219's table; a category taken out of the list, on three fresh servers; the listing, prefetch, first-paint, static-shell, late-slot, warm-up, leak and template specs; `check:bundles`, `check:shell-tags` and `check:local --commit`.

**Not verified:** Vercel, local Magento, and the design boards and byte budgets, which are CI's.

**Not #658:** its early line did not show in these runs.
