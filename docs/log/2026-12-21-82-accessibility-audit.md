### 2026-12-21 — #82 (P7-8, part 1) Accessibility and template audit, everything outside checkout

**What was run.** Spec 07 section 10's checks 1 to 3 on a fixture-origin build (`next build && next start`, the committed recordings, the cloud container's Chromium). First a throwaway audit of 90 states: the active boards outside checkout, confirmation and guest orders, and the templates without a board. axe ran on the whole page in light and dark, at 360, 768 and 1280 px where the state has no opened overlay, else at its board's kind of width. Then the permanent tests below, 40 templates. The recordings hold no images, so no picture was checked. Not run: local Magento, a deployed preview, a screen reader, WebKit.

**Result.**
- Check 1: one page scrolled sideways with its own text, the orders page on a phone (200 px). With longer text one more does, the wishlist at 1280 px.
- Check 2: no serious or critical axe issue. The audit's dark contrast reports were colours still in transition after the scheme was switched; they are gone with transitions off, which the permanent test does. Moderate: a skipped heading level on category pages (below `lg`) and the wishlist.
- Check 3: failed. Escape in the cart drawer left the focus on nothing.

**Fixed, each with a test.**
- The orders table's visually hidden "Actions" heading was positioned against the page, not its scroller, so the page grew sideways. The scroller is now `relative`; the downloads table has the same change.
- Add to cart turned `disabled` while the add was on its way, which drops the focus, so the drawer had nothing to give it back to. It is `aria-disabled` now, with the press guarded; the wishlist's Add to cart too.
- Cancel and Save in a cart line's editor lost the focus with the editor. Cancel gives it back to Edit; Save gives it to the changed line's Edit, since Magento answers a change with a new line (the review of #645 found that the first version missed this). Save and Cancel are `aria-disabled`, not `disabled`, while the change is on its way, so the focus stays on them.
- Remove on a cart line left the focus on nothing; it goes to the list of lines. The cart's last line leaves no list, so there the focus still falls to the page.
- A visually hidden heading "Products" above the category's and the wishlist's cards.

**Tests.** `templates.spec.ts` (checks 1 and 2) and `keyboard.spec.ts` (check 3). The fixture origin's injections can name a customer token, so the account states' answers are not taken by specs running beside them.

The design tests' pointer checks skip a control with `pointer-events: none`: hovering the `aria-disabled` Save and Cancel timed out in CI.

**Verified:** both new specs, and `cart`, `wishlist` and `account-cache` beside them, on the fixture-origin build; `check:local --commit`. The design boards are CI's.

**Proposed, not built here (seen by the shopper; the coordinator decided on #82 the same day to build them in a second pull request):** the wishlist card's two buttons wrap where the card is too narrow (at 1024 px Remove runs up to 36 px past its card in English today), and a "Skip to content" link. The wishlist's longer-text check at 1280 px is off until that answer.

**Later:** the announcement bar and the mega menu's panel sit outside every landmark (axe `region`, moderate); on search, the cards' headings fall under the "Filters" heading.
