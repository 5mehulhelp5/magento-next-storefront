### 2026-12-19 — #631 The toast region's geometry test reads the settled toast

`tests/e2e/toasts.spec.ts`, "the page's region: phone gutters and bottom edge, desktop bottom right at 380 px", read the toast's box as soon as the toast appeared. A toast enters from 8 px below its place (`data-starting-style:[transform:translateY(8px)]` in `components/ui/toast.tsx`). So one local run measured a bottom edge of 844 instead of 836: the bottom gap's 8 px was exactly that entry offset.

The test now reads the box through `settledBox`. It waits until the toast is visible, until `data-starting-style` has cleared, and until every animation and transition on the toast has finished or been cancelled (`Promise.allSettled` over `getAnimations()`, as `shell-variants.spec.ts` does). Its assertions are unchanged and still exact: the phone's 16 px gutters, 358 px width and 8 px bottom gap, and the desktop's 380 px width, 32 px right edge and 32 px bottom gap. Nothing in the app changed.

**Verified:** against the fixture origin, on a fresh build (`test:e2e --origin=fixtures`, Chromium 1243 headless shell, cloud session).
- The test passed 20 of 20 runs with `--repeat-each 20`.
- The whole `toasts.spec.ts` passed (14 tests).
- `format:check`, `lint` and `typecheck` passed.
