### 2026-12-14 — #546 Toasts: the inventory and the design proposal (step 1)

**What.** `docs/research/20-toasts.md`, for the owner:
- **The inventory:** every message the storefront shows a shopper (27 rows, each with where it appears, what triggers it, how long it stays, what it shifts, the board that draws it and how it is announced), and the editor's 7 messages separately.
- **The owner's case measured:** the cart drawer's "Added to cart" notice moves the lines 46 px when it arrives.
- **The proposal:** one rule for what becomes a toast (13 messages: 11 rows and one message each from two others) and what stays inline. Then the toast's anatomy, variants, placement on phone and desktop, stacking, duration, motion, accessibility and its behaviour over the drawer and dialogs, all from existing tokens. Base UI's toast is chosen over Sonner by measured bytes.
- **For the artifacts and the owner:** the exact additions to the design system artifact, 4 changed and 4 new boards, and 8 decisions.

Nothing is built: no code, board, reference or manifest changed (D-185). Part of #546; step 2 waits for the owner.

Found on the way and filed:
- #583: a refused wishlist heart shows nothing to a sighted shopper. It is announced to screen readers only (`wishlist-button.tsx`, `sr-only` `role="alert"`); the proposal makes it an error toast (row 8).
- #584: the drawer's own shift when Magento's answer brings the rest of the cart.

**How it was verified.**
- **The drawer's shift:** the fixture-origin build (`test:e2e --origin=fixtures --reuse-build`) in this cloud session, with a throwaway Playwright spec, not committed.
  - The board cart `e2e-board-drawer` and the Linen Wrap Dress, at 390 × 844 and 1440 × 900.
  - The add's Server Action was held 0, 300 and 800 ms. One run per width and delay; all six passed.
  - The run used the container's Chromium 1243 headless shell (`launchOptions.executablePath`) in place of Playwright's 1255, with CI's placeholder `SESSION_SEAL_SECRET` and the local kv as `REDIS_URL`.
- **Magento's latency:** six `createGuestCart` + `addProductsToCart` calls against staging Magento from this container, 370–498 ms. This left six one-item guest carts on staging.
- **After the review:** a second run, with the answer held 800 ms, measured the drawer with the notice in the flow and with it taken out of the flow by an injected style, standing in for a toast. Taken out, the cart's own lines arriving still score 0.107 at 390 and 0.018 at 1440 (#584). The second adds in each run recorded no layout-shift entry, unexplained, so they are not used.
- **Base UI's modal** (`modal: true` disables outside pointer interaction and traps focus; an outside press dismisses it) was read from its docs and source (`useDismiss`, `Dialog.Root`). This is why a modal's toasts go inside it.
- **Bytes:** esbuild 0.25.10 (minified ESM, React external, gzip -9) in a scratch folder, Base UI 1.9.0 and Sonner 2.0.8, each over a baseline of the Base UI parts the shop already loads.
- **Base UI's toast behaviour** (live regions, priority, pause, F6, Escape, `aria-live` kept under a modal) was read from its installed docs and source, not run with a screen reader.
- **Everything else in the inventory** was read from the code; its shifts are reasoned, not measured.
- `corepack pnpm check:local --commit`: every step ok, 1776 unit tests passed.
