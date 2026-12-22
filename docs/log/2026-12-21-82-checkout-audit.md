### 2026-12-21 — #82 (P7-8, part 2) Checkout, confirmation and guest orders

Spec 07 section 10's checks 1 to 3 on what part 1 left out, on a fixture-origin build in the cloud container's Chromium.

**Checks 1 and 2.** `templates.spec.ts` gains fourteen states: the checkout's three steps, its state panels, the confirmation with and without the order's cookie, the guest order lookup and the guest order; and, with #656 in, the guest cancellation's four states (the question, no answer, canceled, a link that no longer works). No serious or critical axe issue, no skipped heading level on a page, no sideways scroll, also with longer text. Nothing had to be fixed. The panels' test pages are no page's outline, so their heading order is not asked for.

**Check 3.** `checkout-keyboard.spec.ts` goes from step 1's first field to a placed order with the keyboard alone, on desktop and phone. It found these defects, all fixed:
- **A refused order left the focus on nothing.** The cause is general: a button that is `disabled` while it sends drops the focus. `lib/hooks/use-keep-focus.ts` gives it back when the send ends, unless the shopper has moved on (`tests/unit/use-keep-focus.test.tsx`). It is in `useServerForm` and `useFieldForm`, so in every form built on them, and in the payment and delivery steps, Reorder, the newsletter switch, the address actions and the wishlist's Remove. Tested on Place order and on a refused sign-in; the others share the hook and have no test of their own for it.
  The hook only moves the focus: Place order stays `disabled` while an order is sent or its outcome is unknown, and Enter pressed again then sends nothing (tested in both states; root rule 7).
- **The guest cancellation's button** had the same defect when no answer came; it uses the hook too (`keyboard.spec.ts`).
- **Change on a done step** went away with the focus. It moves to the heading of the step it opens, as Continue does (#68 point 14).

**Review of #657:** the hook took a focus that a press had moved on purpose (Dismiss, to the cart drawer, while a coupon is sent) for one that had fallen, and pulled it back; a press on anything else during the send now counts as moving on. `templates.spec.ts` has an order token and lookup details of its own, so it and `guest-order.spec.ts` never take each other's answers. Later: the hook reads the focus when the send begins, which was run in Chromium only; a browser that drops it sooner would give nothing back, as before.

**Not checked:** the guest order's "cancellation requested" notice. It needs the shop's cancellation reasons, one answer for every guest, which `guest-order.spec.ts` sets and removes while this file runs.

**Verified:** the new and changed specs with the checkout, guest order, order cancellation, wishlist, cart, toast and account form specs beside them; `check:local --commit`. Not run: local Magento, a deployed preview, a screen reader, WebKit. The design boards are CI's.
