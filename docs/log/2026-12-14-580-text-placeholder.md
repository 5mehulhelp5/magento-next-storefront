### 2026-12-14 — #580 The approved text placeholder and the cart count's pill (part 1 of #580's step 3)

The owner approved the placeholder look from the preview of real pages (#580, 2026-12-14 15:37 UTC, https://claude.ai/artifact/6qwVT24D3geTf1UCKPLsTq) and left the product card as it was. This is the first of two pull requests for #580's step 3: the shared primitive, the header's menu and the cart count. D-192 records it.

- `Placeholder` paints a `0.6em` bar with round ends in its unchanged `1lh` box; `block` keeps the earlier `1em` bar with `radius-sm` corners, used only by `ProductCardPlaceholder`.
- `placeholderWidth(index)`: 9, 7, 11, 6, 8 characters in turn, for the desktop menu's five entries and the footer's category column (before, five times 7 and five times 10 characters).
- `CartBadge` with `count` null is a `muted` pill in the count's box with the delayed pulse, instead of `invisible`.
- Spec 07 section 4.1 and D-192. The design system's matching edits are prepared on a copy for the owner (#545's procedure); the pinned design system is unchanged here.

**How it was verified:** unit tests (`tests/unit/ui-primitives.test.tsx`: the bar's classes, the `block` bar and the width sequence; `tests/unit/header.test.tsx`: the count's placeholder is the `muted` pill, no longer `invisible`); `check:local --commit` in this cloud session. The look on real pages was checked in the preview's screenshots: fixture-origin builds of `origin/main` (c52288b) and of this code, documents served with their scripts removed (as research 19 held them), the container's Chromium 1243. The browser and design suites run in CI; no board compares a loading state yet.
