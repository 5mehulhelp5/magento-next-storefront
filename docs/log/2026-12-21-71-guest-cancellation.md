### 2026-12-21 — #71 P6-9: a guest cancels an order, from a page whose button cancels

**What was done** (the owner's answer 8A; D-208).
- **The boards first:** eight new boards (`Account-cancel`, `-failed`, `-done`, `-invalid`, each on desktop and phone) in `AccountPages.dc.html`, on a copy of the canvas (https://claude.ai/artifact/KSjFpRbK4qYLv5hFD6kAL9). Approved on 2026-12-21, recorded on #71; the coordinator put them on the owner's canvas (version `1797890056-9395`). The ten changed files were read back from it and equal the approved ones by sha256, then pinned (`design:source --record`).
- **"Request cancellation"** on a guest's order, only where Magento offers it: the account's dialog, `requestGuestCancellation`, and "Check your email: we sent a link to confirm the cancellation." above the order.
- **The link's page** (`/sales/guest/cancel`, through the proxy): asks, cancels only on its button (`confirmGuestCancellation`), and says canceled, no longer works, or could not confirm just now.
- Spec 05 section 3 brought in line; spec 00's and `CLAUDE.md`'s list of GET links is unchanged. No change under `magento/`; no recorded request changed.
- **Never two at once** (the review of #656): Magento takes no lock while it cancels, and refunds a paid order within the call. A confirmation is noted in Redis before it is sent; after a lost answer, presses only read the order for up to 30 minutes. The signed-in customer's `cancelOrder` (#401, D-182) had the same gap and is under the same note.
- **The footer waits** for the page's answer (D-209, merged meanwhile): without it a link that no longer works moved it by 67 px on a phone (`footer-waits.spec.ts`).
- **Three departures the design job found,** fixed in code: the destructive button's tint was see-through where the design system mixes it into the page (`button-variants.ts`, as the badge's already was), and lucide 1.77 draws a larger tick in `circle-check` than the design system (`components/ui/circle-check-icon.tsx`, used by the account's notices); and the notices' icon stood 2 px lower than every board draws it, which was within the tolerance on the wider boards.
- **With customers' cancellation off** (Magento's default, and the demo): a guest's order offers no cancellation, and an old link says it no longer works.

**How it was verified.** See the pull request for the runs.
- Unit tests: `tests/unit/guest-order.test.ts` (opening only reads; the button's action; a broken link, another order's ID, a refused key, a lost answer and no second send after it, Redis down), `tests/unit/proxy.test.ts`.
- Browser tests against the fixture origin: `guest-order.spec.ts`, `static-shell.spec.ts`, the placeholder pair, the leak routes.
- Against Magento, in the Magento check, with the cancellation switched on for that test alone: `guest-order.spec.ts` (the e-mail's link opened, the order unchanged, a forged key refused, the button cancels).
- The eight boards: the design job, with references from the export run.

**Later** (not v1, no issue):
- Badges, toasts and the confirmation still draw lucide's `circle-check`; their boards pass within the tolerance.
- The account's "Request cancellation" (#401) says the reasons changed when the store's reasons could not be read; the guest's now says to try again later.
