### 2026-12-13 — #504 The product page's price test: a hidden copy of the price, not a late price

`stub-templates.spec.ts`, "the product page shows its SKU and Magento's price", failed three times since #495 at its `toContainText(en.product.priceFrom)` on `/linen-wrap-dress`. The cause is the test, not the page: it failed at once on Playwright's strict mode, because at the moment of its check the page held two `[data-slot="product-price"]` elements, the shown price and a hidden copy React had streamed but not yet revealed. The test now reads the shown price (`:visible`, as `product-configurable.spec.ts` and `product-types.spec.ts` already do) and asserts there is exactly one.

What the page does: React 19.3 (Next.js 16.4.6's) writes a Suspense boundary that completes after its fallback was sent as a hidden `<div hidden id="S:n">` plus `$RC`, and reveals it on the first animation frame, or, once the page has painted, no sooner than 300 ms after the previous reveal (`$RV`, `$RT + 300`; D-112 describes the same mechanism). On a configurable product the price's selection boundary (`VariantPrice`, around `SelectedPrice`, which reads the URL) streams its content, the same "From $129.00" range as its fallback (288 B, read from the page's HTML), as such a segment. Between its arrival and its reveal the page holds the visible range and the hidden copy. Nothing changes for a shopper: the copy is hidden and identical.

Why the logs read as an absent price: Playwright's strict-mode failure has a call log of only `waiting for locator(...)`, which is also what an absent element gives (checked locally on Playwright 1.65.1 with both pages); the `strict mode violation` line sits above where `check:local` starts its 30-line excerpt of the step log.

Measured on the runner's Magento (the Magento check, `magento-pr-check.yml`, of this branch), with temporary probes now removed, each load in a fresh browser context:

- Run 49072930006 (30 loads, timeline per load): 3 failed. In each, the first reveal came on the first frame (85, 99, 139 ms), the second price arrived at about 150 ms and stayed hidden until 387, 399 and 439 ms: first reveal plus 300 ms, after `load` (214–230 ms).
- Run 49073817541 (40 loads, where each copy sits): 2 failed. The hidden copy is segment `S:3` (315 B with its wrapper); the product's content, `S:7` (39,763 B), carries the visible one. In passing loads both segments waited for the throttled reveal together (the price showed its placeholder until about 380 ms).
- Run 49074773079 (40 loads, the product page without the wishlist heart and its provider, an A/B): 17 failed. #495 did not cause it; the heart changes only the page's timing, and the failures became more frequent without it.
- Run 49076230469 (60 loads, old and new assertions on the same loads): the old, unscoped locator found more than one price at the moment of the check in 20 of 60 loads; the new assertions (`:visible`, count 1, "From" and an amount) failed in 0 of 60.

The heart's Server Action seen in the timelines at about 300 ms is not the heart's alone (it stayed in the A/B without the heart: the cart summary's `loadCartSummary`, D-112) and is not involved.

How it was verified: the Magento check on the runner as above, and on the final head (the description of #523 has its run). No local Magento in a cloud session.
