### 2026-12-14 — #548 Skeletons: the audit of every placeholder and the proposal for one system (steps 1 and 2)

`docs/research/19-skeletons.md`, with 56 held-state screenshots in `docs/research/19-skeletons/` (28 page states at 390 and 1440 px, quantised to 64 colours, 660 KB). It covers:
- every request-time hole and placeholder (header, menu, cart count, footer, category, refine, search, product, cart, every account page in its filled and empty states, contact, CMS blocks), with what each shows, its box against the loaded content's, the shift, and how long it is visible warm, cold and on the mobile profile;
- which placeholders #553's option 1 would retire;
- #554's account pages with the options per page;
- the proposal: eight skeleton primitives from existing tokens, seven rules, the composition for each placeholder, the exact edits for the design system artifact, and a `loading` state on nine base components, with 20 new wrapper boards to compare it.

No code, board, reference or manifest changed (design first, D-185).

**Findings:**
- The owner's "unrounded boxes" and missing text-shaped placeholders are one primitive's look: `Placeholder` paints a `1em` bar with 2 px corners, a block the size of the font in a heading (32 px on phones, 44 px from `md`). The boxes themselves are mostly exact.
- The cart count is `invisible` for 3.55–4.00 s after first paint on the mobile profile.
- Filed as issues:
  - #570: search on a full load, CLS 0.068 and 0.373 at desktop width;
  - #571: the footer's columns, CLS 0.05–0.10 on short pages on the mobile profile;
  - #576: the cart's step from one line to the empty cart, CLS 0.145 (desktop, 1 of 5) and 0.072 (mobile profile);
  - #577: the delivery note, contact details and active filter chips;
  - #578: the editor preview's invisible bars;
  - #579: the cart's reorder notice;
  - #580: step 3, the build, waiting for the owner.
- The empty account pages shift by up to 646 px (the empty wishlist: CLS 0.281 on the mobile profile), as #554 says.

**How it was verified:**
- What ran: the fixture-origin build (`pnpm test:e2e --origin=fixtures --reuse-build`) in this cloud session, with a throwaway Playwright harness (not committed), in the container's Chromium 1243 headless shell. It ran three passes per page:
  1. the document with its scripts removed, React's reveals then performed one at a time while boxes were measured;
  2. a settled normal load, with CLS;
  3. timed normal loads: one cold, three warm unthrottled, and two on Lighthouse's mobile throttling through CDP.
- What it ran against: the fixture origin answers at once, so no Magento read time is in the figures, and dark mode, the editor and the cart drawer were not measured.
- The run itself ended "failed" only because the 404 page and other URLs asked for routes without a recording, which the fixture origin reports at the end. Every page's measurements were written.
- `corepack pnpm check:local --commit` passed (docs only).

The review on open and its later rounds found three wrong proposals and many inconsistencies. They were fixed over several pushes, each answered on its thread:
- **Wrong proposals:**
  - search's minimum height now reaches the first viewport's bottom on every state, built from known parts with `svh`;
  - the account hint reaches only the hole's second step, so the lists get option C in the shell plus the minimum height;
  - the empty cart's one line comes from the shell's fallback, and gets the same minimum height.
- **Sizes:**
  - the heading sizes are 32/44 px fonts on 38/48 px lines;
  - badge 20 px, swatch 12 px, the button heights, the row's thumbnail width;
  - the card skeleton from the card's own parts, with no "tallest" claim.
- **The design-system CSS:** a rule for every primitive, inline-block text lines, and a paragraph's full-width rule kept off a row's lines.
- **Figures:** shifts separated from content heights, the footer categories' shift as one row, wider ranges, and counts with a reorder-notice row added.
- **The proposed rules:** the `bg-muted` check narrowed to placeholder markup and exempting image slots, the editor in scope, and the CMS blocks traced to their boundaries: cached reads that React writes out of place, fixed by rendering them inline. The account hint is bound to the customer.
