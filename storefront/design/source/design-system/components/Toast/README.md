# Toast

The result of an action the shopper just took, drawn over the page, outside every container, so nothing moves: Your details were saved, Thanks. We received your message, Your wishlist could not be changed just now.

- Provide: `title`, optional `description` and `action` (a small outline button; a string is drawn as one; no storefront message uses one yet), `tone` (`success`, `destructive`; `default` and `warning` exist but no storefront message uses them) and `closeLabel`. Toasts sit in a `ToastRegion` (`label`).
- The tone shows as an icon and words; a failure also has a `destructive` border and title. Every toast is announced politely by its region and stays reachable by a screen reader, its Close button included; a failure is never only in a toast when it blocks checkout.
- When: the result of a one-press action, or of a form whose whole result is "done", that the page does not show by itself and that needs no fix. Field errors, form errors, page states, anything inside a dialog or the cart drawer, and anything that arrives with a full page load stay inline, except a message about the shopper's own cart that the page cannot show in place without moving what is painted: "Some items could not be added to your cart." after a reorder, and "An item in your cart is no longer available and was removed." on the cart page are error toasts (CartPage).
- Place: the page's region at the bottom of the window: on phones 8 px from the edge with 16 px gutters, full width; from `md` 32 px from the bottom and right edges.
- Width: up to 380 px. The text wraps and is never truncated.
- Stack: at most three per region, newest nearest the bottom edge, 8 px apart, never collapsed or scaled. A fourth hides the oldest until one above it closes; nothing is lost. The same message replaces itself.
- Time: a success whose result the page shows elsewhere closes after 6 s, paused while hovered, while focus is in the region and while the window is in the background. A success that is the only confirmation, and every failure, stay until closed. Every toast has its close button; on touch a swipe down or sideways dismisses it.
- Focus: a toast never takes focus. F6 moves into the region; leaving it returns focus where it was.
- Toasts never carry the only copy of an error that blocks checkout; that sits inline too.
- The cart drawer has no toasts: the drawer opening with the line in it is the confirmation, and a refusal shows at the line it concerns (CartDrawer).
