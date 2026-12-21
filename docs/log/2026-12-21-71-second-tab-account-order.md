### 2026-12-21 — #71 P6-9: the second tab's confirmation, and an order that belongs to an account

**What was done** (the owner's answers 4A and 6A on #71, 2026-12-21; D-207). The guest's cancellation (8A) is the next pull request.
- **4A, the second tab:** the checkout page carries the cart it was drawn from, sealed (`lib/checkout/tab.ts`), and hands it to `placeCheckoutOrder` and `checkoutPlacementStatus`. When another tab has ordered that cart, the second tab goes to the same confirmation; while the outcome is unknown it waits. Nothing is placed from a page whose cart is no longer the visitor's, so a tab left open no longer places a newer cart it does not show.
- **6A, an order of an account:** "This order belongs to an account. Sign in to see it." in the lookup's red box, "Sign in" leading to the order in the account, only on Magento's own `graphql-authorization`. Core compares last name and e-mail before it answers that (read in its 2.4.9 source on GitHub).
- **Found by the Magento check** (run 50904503635): Magento sends that answer with HTTP 403, whose body `lib/magento/magento.ts` discarded, so the lookup said it could not run. `MagentoForbidden` now carries the errors of a JSON 403 (the coordinator agreed, as #81 works in that file), and the fixture origin answers such an injected error with 403, as Magento does.
- Specs 05 section 3 and 06 section 5.2 updated. No Magento request changed, so no recordings; no board changed.

**How it was verified.**
- Unit tests: `tests/unit/checkout-place-action.test.ts` ("a second tab, once the first has placed the order": pressed or waiting, over a new cart, another customer, an unknown outcome, without Redis; a forged value), `tests/unit/guest-order.test.ts`, `tests/unit/checkout-action.test.ts`, `tests/unit/magento.test.ts` (a 403 with Magento's errors, edge's HTML, an empty and an unreadable body).
- Browser tests against the fixture origin: `checkout.spec.ts` (two tabs, one `placeOrder`), `guest-order.spec.ts` (the account's line and its link).
- Against Magento, in the Magento check the pull request links: `placement.spec.ts` (two tabs at once, and a guest's late tab over a new cart) and `guest-order.spec.ts` (a customer's order with a wrong e-mail, a wrong last name, and all three right).

**Later** (not v1, no issue): none.
