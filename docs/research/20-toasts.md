# Toasts: an inventory of every message the storefront shows, and one toast system for them

Issue #546, step 1: the inventory and the design proposal, for the owner. Nothing here is built. No code, board, reference or manifest was changed (the owner's standing rule, design first: D-185, spec 11 section 8). Step 2 is the primitive, the moved callers and a CLS assertion in the cart drawer test. It waits for the owner's answers in section 9, and for the changes listed in section 7, which are made in the two artifacts.

Read with: D-087 (the drawer opens on Add to cart, Magento's answer replaces the optimistic line), D-111 (the cart and its attention notice), D-121 (form errors on the field or as the form's error), D-185 (design first), research `19-skeletons.md` (the same method, and #579, the cart's reorder notice).

## 1. Short answer

- **The owner's case, measured.** The drawer opens about 315 ms after the press, with the line being added. The "Added to cart: …" notice comes only with Magento's answer, and it is drawn in the flow above the lines. A 34 px box with a 12 px top margin then pushes every line down **46 px**, on phones and on desktop alike (section 4).
  - Staging's add-to-cart mutation took **370–498 ms** (median 395 ms, 6 runs from this cloud container). So on staging the notice arrives at least 400 ms after the drawer is painted.
  - With an 800 ms answer, the layout-shift entry scores **0.286 on a phone and 0.048 on desktop**. The budget is 0.01.
  - With a 300 ms answer, the shift lands within 500 ms of the press. The browser then marks it "recent input" and leaves it out of CLS, which is why no test caught it. The shopper sees the same jump either way.
- **27 rows of messages a shopper can see**, and 7 in the editor (section 3). Of the 27:
  - 12 are drawn by a board. One of them is the drawer's in-flow announcement. The other 11 are field, form, line and page states, and 9 of those stay inline.
  - 15 are drawn by no board.
  - **One is invisible:** a refused wishlist heart is announced to screen readers only (`sr-only` `role="alert"`). A sighted shopper sees nothing happen.
- **A toast already exists, half-made.** The design system has a `Toast` component: anatomy, tones, `role` (section 5). It has no rule for placement, duration, stacking, motion or when to use one. The code has `components/ui/toast.tsx`, shadcn's Base UI toast. It is not restyled to the design system (`rounded-2xl`, `shadow-lg`, 500 ms motion, a scaled stack), and only the design preview uses it. No shop page mounts it.
- **The proposal (section 6):** **13 messages become toasts** (11 whole rows, plus one message each from rows 22 and 25), and they share one rule.
  - A toast is the result of a one-press action that the page does not show by itself, when nothing on the page needs fixing.
  - Field errors, form errors, page states, anything inside a dialog and anything that arrives with a full page load stay inline.
  - Success toasts close after 6 s. They pause while hovered, while keyboard focus is in the toast region, and while the window is in the background. Error toasts stay until closed.
  - On a phone the toasts sit at the top. On desktop they sit at the bottom, centred in the part of the window no drawer covers.
  - Base UI's toast is the engine: it is already installed and used. It costs about **+6.7 KB gzip** on a shop route, against about +9.5 KB for Sonner.
- **For the owner:** 8 decisions, each answerable in a word (section 9). The design-system edits and the board list are in section 7.

## 2. How it was measured

- **The drawer (section 4).** I used the fixture-origin build (`pnpm test:e2e --origin=fixtures --reuse-build`, `next start`) in this cloud session, with a throwaway Playwright spec that is not committed. The browser was the container's Chromium 1243 headless shell, at 390 × 844 and 1440 × 900.
  - The cart was the board cart `e2e-board-drawer`, and the product was the Linen Wrap Dress (Olive, S): the drawer test's own setup.
  - The spec recorded, per animation frame from the `pointerdown` of Add to cart: the first line's top, the announcement's height and the drawer's position. A `PerformanceObserver` collected the layout-shift entries, each with its sources.
  - The fixture origin answers at once. So Magento's latency was added by holding the Server Action's `POST` (the `next-action` request) for 0, 300 and 800 ms. One run per width and delay.
- **Magento's latency.** Six `createGuestCart` + `addProductsToCart` pairs against staging Magento (`$MAGENTO_STAGING_API`, a configurable skirt with its first in-stock variant), timed from this container. Only the add was timed. This left six guest carts with one item each on staging, which Magento's cron cleans up as abandoned quotes. The storefront's own Server Action adds its round trip and the cart read; that was not measured on staging.
- **Everything else in section 3** was read from the code (`grep` for `role="status"`, `role="alert"`, `aria-live`, `Notice`, `refuse`, then every caller). Its shift is reasoned, not measured: an element inserted in the flow moves what follows it.
- **Bytes (section 6.9)** were measured with esbuild 0.25.10, minified ESM with React external, gzip -9.
  - The baseline: the Base UI parts every shop page already loads (dialog, navigation menu, button, `mergeProps`, `useRender`), 48.7 KB gzip.
  - The figure given is that baseline plus one toast library, minus the baseline. Base UI 1.9.0 is the installed version; Sonner 2.0.8 is the current release.
  - These are library bytes. The route's real figure comes from the build in step 2.
- **Base UI's behaviour** (section 6.7) was read from its installed docs (`node_modules/@base-ui/react/docs/react/components/toast.md`) and its source (`toast/store.js`, `toast/viewport/ToastViewport.js`, `toast/root/ToastRoot.js`, `floating-ui-react/utils/markOthers.js`). It was not run against a screen reader.

## 3. The inventory

"Board" names the canvas board that draws the message. "Shift" says what moves when it appears. "Stays" is how long it is shown. "Becomes" is the proposal of section 6.1: **T✓** a success toast, **T✗** an error toast, **inline** stays where it is.

### 3.1 Cart

| # | Message (catalogue key or source) | Where, and what triggers it | Stays | Shift | Board | Screen reader | Becomes |
|---|---|---|---|---|---|---|---|
| 1 | "Added to cart: {product}" (`cart.added`) | Drawer, above the lines; Magento's answer to Add to cart (`cart-drawer.tsx` `Announcement`) | Until the next cart change or the drawer closes | **Lines +46 px** (section 4) | `CartDrawer`, `CartDrawer-mobile` (filled state) | `role="status"` inside the drawer | **T✓** (decision 2) |
| 2 | Magento's refusal of an add (its own message, e.g. not enough stock) | Same place, `added.ok === false` | Same | Same box, lines +46 px; with the page's cart unknown, it is the drawer's only content | none | `role="alert"` | **T✗** |
| 3 | A line's message: a refused quantity change (`line.failure`) or Magento's line errors (`line.errors`) | Under the line's name, page and drawer (`cart-line.tsx`) | While the line has it | The line grows one 16 px row; the lines below move | `CartPage` (`l.warn`) | `role="alert"` | inline: it belongs to its line |
| 4 | "Some items changed since you added them. …" (`cart.attention`) | Above the cart page's lines, while a line is marked; it holds Checkout | While a line is marked | Lines down by its box | `CartPage` (filled) | `role="alert"` | inline: a page state |
| 5 | "Some items of your order could not be added: …" (`accountPages.reorderPartial`) | `/cart?reorder=partial`, after a partial reorder, server-rendered | The page view | Pushes a painted cart down (#579, reasoned) | none | `role="status"` | inline: arrives with a full load; #579 reserves its box |
| 6 | The coupon's errors (`cart.codeRequired`, `cart.codeTooLong`, Magento's refusal) | Under the coupon field, page and drawer (`coupon.tsx`) | Until the field changes | The coupon block grows | `CartPage-coupon-mobile`, `CartPage` (`coupon-error`) | `FieldError`, `aria-describedby` | inline: a field error |
| 7 | "Updating" (`cart.updating`) | Spinner beside a drawer line's stepper while its change is sent | While pending | None (inline in the stepper's row) | `CartDrawer-updating-mobile` | `role="status"` with `aria-label` | inline: progress, not a message |

### 3.2 Product, wishlist and listing

| # | Message | Where, and what triggers it | Stays | Shift | Board | Screen reader | Becomes |
|---|---|---|---|---|---|---|---|
| 8 | The wishlist heart's refusal (Magento's message or `product.wishlistUnavailable`) | Buy box; the heart press fails (`wishlist-button.tsx`) | Until the next press | None: **nothing visible is drawn** | none ("the board has no place to show it", the code's comment) | `role="alert"`, `sr-only` | **T✗** (fixes a gap) |
| 9 | Custom options' field errors | Under each option field (`custom-options-form.tsx`) | Until changed | The option grows | `ProductTypes` | `FieldError` | inline: field errors |
| 10 | "Not available online" (`product.notAvailable`) | In place of the buy box, server-rendered | Always | None (part of the page) | `ProductType-unavailable-mobile`, `ProductTypes` | `role="status"` | inline: content, not a message |
| 11 | A wishlist remove's refusal (Magento's or `product.wishlistUnavailable`) | Under the row's Remove, `/account/wishlist` (`wishlist-actions.tsx`) | Until the next press | The row grows one line | none | `role="alert"` | **T✗** |
| 12 | Result count after a filter or sort change (`listing-announcer`) | Category, search; visually hidden | Until the next change | None | none | `aria-live="polite"`, `sr-only` | inline: an announcement only, nothing to see |

### 3.3 Account

| # | Message | Where, and what triggers it | Stays | Shift | Board | Screen reader | Becomes |
|---|---|---|---|---|---|---|---|
| 13 | "Your details were saved." (`account.detailsSaved`) | Under Save details, `/account/profile` (`profile-forms.tsx` `Saved`) | Until the form is used again | The section grows one line | `Account-profile` (AccountPages `page="profile"`) | `role="status"` | **T✓** |
| 14 | "Your password was changed." (`account.passwordChanged`) | Under Change password | Same | Same | none (the board shows that form's field error) | `role="status"` | **T✓** |
| 15 | A profile or password form's error (`Notice tone="error"`; the current-password field error) | Above the form, or on the field | Until sent again | The form moves down | `Account-profile` (field error) | `role="alert"` / `FieldError` | inline: form and field errors |
| 16 | The address form's error | Above the form (`address-form.tsx`) | Until sent again | The form moves down | none | `role="alert"` | inline: a form error |
| 17 | A Delete address refusal (Magento's message, e.g. a default address) | Under the card's Delete (`account-actions.tsx`) | Until the next press | The card grows | none | `role="alert"` | **T✗** |
| 18 | A Reorder failure | Under Reorder, orders list and order page | Until the next press | The row grows | none | `role="alert"` | **T✗** |
| 19 | The newsletter switch's failure (the switch is put back) | Under the switch, account overview | Until the next press | The section grows one line | none | `role="alert"` | **T✗** |
| 20 | Cancel order: the dialog's code failed to load (`account.unavailable`) | Under Request cancellation (`cancel-order.tsx`) | Until the next press | The actions row grows | none | `role="alert"` | **T✗** |
| 21 | Cancel order: the dialog's own errors (reason field, refused request) | Inside the dialog (`cancel-order-dialog.tsx`) | While open | Inside the dialog | none | `FieldError` / `role="alert"` | inline: inside a dialog |
| 22 | "Your cancellation was accepted. …" / "We could not tell whether your cancellation request arrived. …" (`accountPages.orderCancelDone`, `…Unknown`) | Under the order's heading after the dialog closes (`order-view.tsx`) | The page view | Moves the order's actions and lines down one or two lines | none | `role="status"` | done: **T✓**; unknown: inline (it tells the shopper what to check) |
| 23 | A download's refusal (`accountPages.downloadRefused*`) | `/account/downloads?download=…`, after the file route refused, server-rendered | The page view | Above the table, in the first paint | none | `role="status"` | inline: arrives with a full load |

### 3.4 Sign-in, password and contact

| # | Message | Where, and what triggers it | Stays | Shift | Board | Screen reader | Becomes |
|---|---|---|---|---|---|---|---|
| 24 | Sign-in and register errors (`account.credentials`, the action's refusals) and the banners after an e-mail link or a sign-out (`account.confirmed`, `created`, `passwordSet`, `emailChanged`, `sessionExpired`, `confirmFailed`) | At the top of the sign-in or register card (`sign-in-view.tsx`) | The page view, or until sent again | The card's form moves down (errors); the banners come with the page | `SignIn`, `SignIn-mobile` (the credentials error) | `role="alert"` / `role="status"` | inline: form errors, and states that arrive with a full load |
| 25 | Forgot password: "If an account exists for {email}, the link is on its way. …" (`account.linkSent`) or its error; Set a new password: its errors (expired link); Check your email: Send again's outcome | Under or above the form (`forgot-password-view.tsx`, `new-password-view.tsx`, `check-email-view.tsx`) | Until sent again | The page grows | `Account-forgot-mobile`, `Account-newpassword-mobile` | `role="status"` / `role="alert"` | inline: the page's result, with what to do next. Check your email's Send again: **T✓ / T✗** (a one-press action) |
| 26 | "Thanks. We received your message." (`contact.sent`) | Under Send message, `/contact` (`contact-form.tsx`) | Until sent again | The form's end grows one line; what follows moves | `Contact` (ContentPage) | `role="status"` (always present) | **T✓** |
| 27 | The contact form's error | Above the status line | Until sent again | The form's end grows | none | `role="alert"` | inline: a form error |

Rows 24 and 25 each hold several messages of the same kind.

- **Toasts (13 messages):** the 11 rows 1, 2, 8, 11, 13, 14, 17, 18, 19, 20 and 26, plus row 22's "done" and row 25's Send again.
- **Split rows:** row 22 is one toast (done) and one inline message (unknown), and Send again in row 25 becomes a toast.
- **Inline:** everything else.

Not counted: the announcement bar and the product's delivery note. They are CMS content (`NoticeText`), not messages.

### 3.5 The editor (separately)

The editor's workspace has no board (spec 04). A change to it is proposed in words, and the owner says whether it is drawn first.

| Message | Where | How |
|---|---|---|
| Working… / saved / published / their errors (`editor-notice`) | Floats over the canvas's foot (`pointer-events-none` layer, a `bg-popover` pill with `shadow-md`) | `role="status"`, `aria-live="polite"`; it never moves the canvas (#328) |
| The canvas's problem (`editor-canvas-problem`) | Above the canvas | `role="alert"` |
| The editor could not load (`PROBLEMS`) | In place of the workspace | `role="alert"` |
| Video field problem, image field problem, link field problem | Under the field | `role="alert"` / `FieldError` |
| Product picker's failure | In the picker | `role="status"`, in `text-destructive` |
| Search dialog's count and failure | In the dialog | `aria-live="polite"`, `role="alert"` |
| Revision preview's failure; the preview page's problem | In the panel, the page | `role="alert"` |

**Proposed, in words:** the editor keeps its own notice. It already floats and shifts nothing, and its messages belong to Puck's interface, not the shop's. Step 2 changes nothing in the editor unless the owner asks for it (decision 8).

## 4. The owner's case, by numbers

The drawer is painted with the optimistic line at about 315 ms after `pointerdown`. That is the lazy drawer chunk, the sheet and the first frame; it is measured with the fixture origin's instant answer. Every row is one run.

| Width | Answer held | Lines first painted | Notice painted | Line 1 top before → after | Layout-shift entry (sources) |
|---|---|---|---|---|---|
| 390 | 0 ms | 326 ms | 326 ms (same frame) | — → 107 px | none |
| 390 | 300 ms | 316 ms | 338 ms | 61 → 107 px (**+46**) | 0.286, `hadRecentInput: true` (not counted) |
| 390 | 800 ms | 312 ms | 839 ms | 61 → 107 px (**+46**) | **0.286**, counted |
| 1440 | 0 ms | 321 ms | 321 ms | — → 107 px | none |
| 1440 | 300 ms | 313 ms | 333 ms | 61 → 107 px (**+46**) | 0.048, `hadRecentInput: true` |
| 1440 | 800 ms | 315 ms | 827 ms | 61 → 107 px (**+46**) | **0.048**, counted |

- **What moves:** the lines list moves down 46 px: the notice's 34 px box and its `mt-3` (12 px). The coupon disclosure moves down 292 px, and the drawer's foot area moves too.
  - Magento's answer brings the board cart's two other lines along with the notice, so part of that shift is the cart itself arriving. The page had not read the cart before the press, so the optimistic drawer held only the line being added.
  - The notice alone accounts for the first line's 46 px.
- **On staging,** Magento's add alone was 370–498 ms from here (section 2). So the notice comes at least 400 ms after the lines, the "arrives late" the owner saw.
- **A toast moves nothing.** The drawer's first frame and its final frame have the same line positions, so the remaining shift is only the cart's own lines arriving. That is out of this issue's scope; it is the optimistic drawer showing one line where the cart has three.
  - Step 2's CLS assertion is therefore on the notice's arrival: no layout-shift entry whose source is `cart-lines` when only the notice changes, measured with the add answer held 800 ms.

## 5. What exists

- **The design system's `Toast`** (`components/Toast/README.md`, `bundle.css` lines 324–347, `bundle.js` `Toast`, `index.d.ts` `ToastProps`):
  - **Props:** `title`, optional `description` and `action` (a small button), `tone` (`default`, `success`, `warning`, `destructive`) and `closeLabel`.
  - **Look:** a 380 px wide box with 12 px padding and a 10 px gap. It has a `border` hairline, `radius-lg`, `popover` and `shadow-md`. The icon is per tone (`info`, `circle-check`, `triangle-alert`, `circle-alert`); a failure has a `destructive` border and title.
  - **Roles:** `role="alert"` for `destructive`, `role="status"` otherwise.
  - **Its one usage rule:** "Toasts never carry the only copy of an error that blocks checkout; that sits inline too."
  - **Not covered:** placement, duration, stacking, motion, what becomes a toast, and no board shows one.
- **The code's `components/ui/toast.tsx`:** Base UI's `Toast` with shadcn's default styling.
  - The design system's anatomy and none of its look: `rounded-2xl`, `shadow-lg`, 16 px padding, a 500 ms transform, and a collapsed stack that scales the toasts behind by 10 % each.
  - A global manager (`toast`) and a `Toaster` with a close label from the catalogue.
  - Used only by the design preview (`/x-design`, `toast-demo.tsx`).

## 6. Proposal: one toast system

### 6.1 When a message is a toast (the rule, for the design system's "States")

A message is a **toast** when all four hold:

1. It is the result of an action the shopper just took with one press (a button, a switch, a heart), or of a form whose whole result is "done".
2. The page does not show the result by itself, or shows it somewhere else.
3. Nothing on the page needs to be fixed because of it.
4. It happens on a page that is already running, not with a full page load.

It **stays inline** when any of these holds:

- **A field's error** stays with its field (D-121).
- **A form's error** stays at the form's top: the form is what to fix, and focus and `aria-describedby` point there. That covers credentials, a refused address and the contact form's error.
- **A state of the page** stays: the cart's attention notice, a line's message, "Not available online", the cancellation whose outcome is unknown.
- **Anything inside a dialog** stays inside the dialog.
- **Anything that arrives with a full page load** stays: sign-in banners from e-mail links, `?reorder=partial`, `?download=`. The page is rendered on the server and may load no script (the cart route's reorder notice is server-only on purpose).
- **Progress** ("Updating", spinners) and screen-reader-only announcements (the listing's count) stay too.

**An error the shopper must act on never vanishes.** Error toasts have no timeout. The design system's existing rule stays: an error that blocks checkout is never only in a toast.

### 6.2 Anatomy

- **The parts:** the design system's `Toast`, unchanged in its parts. An icon per tone, a title (one sentence, 14/20, weight 600) and an optional description (13/18, `muted-foreground`). Then an optional action (`Button` `variant="outline"` `size="sm"`) and the close button (`Button` `variant="ghost"` `size="icon-sm"`, `x`, labelled from the catalogue).
- **Box:** 12 px padding and a 10 px gap. A `border` hairline, `radius-lg`, `popover` and `shadow-md`, as the design system has it.
  - Width: `min(380px, 100% − 2 × gutter)`, so 358 px on a 390 px phone (16 px gutters).
  - The text wraps; a product name is never truncated.
- **Text:** the cart's notice keeps its words, "Added to cart: {product}". Every string comes from the catalogue, and Magento's own refusal text is shown as Magento sends it.

### 6.3 Variants

| Variant | Tone, icon | Role and priority (Base UI) | Timeout | Example |
|---|---|---|---|---|
| Success | `success`, `circle-check` in `success` | `priority: "low"`: polite | 6 s | Added to cart: Linen Wrap Dress, Olive, S |
| Success with an action | same, plus an outline button | low | 6 s (paused while focused) | Removed from your wishlist · **Undo** (decision 5) |
| Error | `destructive`, `circle-alert`, `destructive` border and title | `priority: "high"`: urgent | none: stays until closed or replaced | Your wishlist could not be changed just now. Try again. |
| Error with an action | same, plus an outline button | high | none | Not enough items for sale · **View cart** |

`default` and `warning` stay in the design system for completeness. No inventoried message needs them: the warnings in the inventory are page states and stay inline.

### 6.4 Placement: outside every container

The toast region is one fixed layer at the root of the shop's layout, portalled into `<body>`. It is never inside the drawer, a form or a section.

- **Phone (below `md`):** at the top of the window, 8 px below the top edge (plus `env(safe-area-inset-top)`), with 16 px gutters.
  - Why the top: the bottom of a phone is where the next action is. The open drawer's Checkout and totals are there, and so are the product page's buy box when it is scrolled to and the browser's own toolbar.
  - At the top, a toast covers the header, or the open drawer's title row and Close, for at most 6 s. It can be swiped up or closed.
  - The other choice is decision 3.
- **Desktop (`md` and up):** at the bottom, 32 px (`spacing-8`) from the edge, centred in the part of the window no drawer covers.
  - With the cart drawer open (440 px on the right), the region's right edge is the drawer's left edge, so a toast is never drawn over the drawer.
  - At 768 px that leaves 264 px for a toast (768 − 440 − 2 × 32), and a long title wraps to three lines. At 1024 px and above it has its full 380 px.
- **Layer:** above the sheet's overlay and the dialog's (`z` above both), so a toast that appears while the drawer is open is seen over the dimmed page.

### 6.5 Stacking

- At most **3 toasts** at once (Base UI's `limit`). The newest is nearest the edge (top on phones, bottom on desktop), the others follow with an 8 px gap. Not collapsed, not scaled: the system is ruled, not layered, so each toast stays readable.
- A fourth closes the oldest success. An error is never pushed out by a success; the oldest error goes only when three errors are up. Base UI's `limit` hides the oldest toast whatever its type, so this rule is step 2's own code around it.
- **The same message replaces itself** instead of stacking: two adds in a row show one "Added to cart" toast, updated, with its timer restarted. Base UI updates a toast in place when it is added again with the same `id` (its "Deduplicated toast" example).

### 6.6 Duration and dismissal

- **Success: 6 s.** The timer pauses while the pointer is over the region, while keyboard focus is in it (F6 or Tab) and while the window is in the background; Base UI does all three.
- **Error: no timeout.** It stays until its close button, or until the same action succeeds (which replaces it with its success, or simply closes it).
- **Dismissal:**
  - Every toast has its close button.
  - On touch, a swipe in the toast's direction (up on phones, right or down on desktop) dismisses it.
  - A click elsewhere does not dismiss it.
  - Escape closes the focused toast (Base UI's `handleKeyDown`). Whether the same key also reaches the drawer behind it was not checked; step 2 makes sure it does not close the drawer.

### 6.7 Accessibility (WCAG 2.2)

- **Status messages (4.1.3):** the region is one live region, present from page load (empty), so the first message is announced. Base UI's viewport is `role="region"` with `aria-live="polite"`, and its high-priority toasts are read through a `role="alert"` copy.
  - Success is polite and error is urgent.
  - While the drawer (a modal sheet) is open, Base UI keeps every `[aria-live]` element out of the `aria-hidden` it puts on the page (`markOthers`), so a toast over the drawer is still announced.
- **Focus is not stolen.** A toast never takes focus. F6 moves focus into the region, Tab reaches its action and close, and leaving the region returns focus where it was (Base UI's focus guards).
- **Timing adjustable (2.2.1):** errors have no time limit. Success messages pause on hover, focus and a background window, and what they confirm is visible elsewhere too: the cart count and the added line's highlight, the saved values in the form, the heart's state.
- **Not by colour alone (1.4.1):** every toast has an icon and words; an error also has its `destructive` border and title. Contrast is the design system's existing pairs on `popover` (`success` 5.69:1, `destructive` 7.21:1, `muted-foreground` 6.82:1, light).
- **Target size (2.5.8):** the close button is `icon-sm` (28 px), above the 24 px minimum.
- **Reflow (1.4.10):** at 320 px wide a toast is 288 px and its text wraps.

### 6.8 Motion and reduced motion

- **Enter:** opacity 0 → 1 and an 8 px move from its edge, over `duration-slow` (240 ms), `ease-standard`.
- **Exit:** opacity → 0 over `duration-fast` (120 ms).
- **Reflow of the stack:** `transform` over `duration-fast`. Only `transform` and `opacity` animate, so nothing on the page moves.
- **Reduced motion:** the design system's rule already cuts every transition to near zero, so a toast appears and goes at once. No new token.

### 6.9 Across a navigation, over the drawer and dialogs

- **A client navigation** keeps the region and its toasts. It lives in the shop frame (`shop-frame.tsx`), above the page, so "Added to cart" survives the press of "View cart". A full page load (sign-out, a POST route's redirect) starts with no toasts; that is why those messages stay inline (6.1).
- **The cart drawer:** a toast is drawn over the page, never inside the drawer. On desktop it sits beside the drawer (6.4); on a phone it sits over the drawer's top row for at most 6 s. The added line's highlight in the drawer stays as the boards draw it.
- **Dialogs:** a message arising inside a dialog stays inside it (row 21). An action that closes its dialog and then succeeds (cancel order, done) raises its toast after the dialog has closed and focus has returned.

### 6.10 The library: Base UI, restyled

| Option | Marginal bytes on a shop route (gzip) | Fits the stack |
|---|---|---|
| **Base UI `Toast` (1.9.0, installed)** | **+6.7 KB** (161.3 KB raw vs 140.7 KB baseline; 55.4 vs 48.7 KB gzip) | Yes: `@base-ui/react` is already the primitives' engine (spec 07 section 4), and `components/ui/toast.tsx` already wraps it. Live regions, priority, F6, pause on hover, focus and blur, swipe, limit and in-place updates are built in |
| Sonner 2.0.8 (shadcn's `sonner`) | +9.5 KB (175.3 KB raw; 58.2 KB gzip) | A second dependency beside Base UI, with its own styles injected from JavaScript, to be overridden for the design system |
| Our own | not measured; a small region plus a store, likely 1–2 KB | We would rebuild live-region priority, focus guards, F6 and pause rules, and test them ourselves |

- **Recommendation: Base UI**, restyled in `components/ui/toast.tsx` to section 6.2 to 6.8.
- **Loading:** the toast code loads after the page has loaded, at idle, not with the first toast. The live region has to exist before its first message to be announced reliably.
- **The budget:**
  - That is about 7 KB more on every shop route's cold load. Whether the performance test's cold load counts an idle chunk depends on when it lands, so step 2 measures it on the build.
  - The JavaScript budget is 280 KB of transfer per route (`design/manifest.ts`). The last figure for the cart route was 268.1 KB (#394, before P5-3), which is stale.
  - If a route has no room, the fallback is a server-rendered empty region with only its first toast's code loaded on demand. Decision 7 lets step 2 choose that, with the measured bytes.

## 7. The exact additions, for the owner or the design chat

### 7.1 The design system artifact

**`README.md`, "States":** after the "Loading" line, add:

> Messages: the result of a one-press action, or of a form whose whole result is "done", that the page does not show by itself and that needs no fix, is a toast (Toast README). A field's error stays with the field; a form's error stays at the form's top; page states, messages inside a dialog and messages that arrive with a full page load stay inline. An error the shopper must act on never vanishes: error toasts stay until closed.

**`README.md`, "Motion":** add:

> Toasts enter with `duration-slow` (opacity and an 8 px move from their edge) and leave with `duration-fast` (opacity); under reduced motion they appear and go at once.

**`components/Toast/README.md`:** replace the whole file with:

> # Toast
>
> The result of an action the shopper just took, drawn over the page, outside every container, so nothing moves: Added to cart, Your details were saved, Your wishlist could not be changed just now.
>
> - Provide: `title`, optional `description` and `action` (a small outline button: Undo, View cart, Try again), `tone` (`success`, `destructive`; `default` and `warning` exist but no storefront message uses them) and `closeLabel`.
> - The tone shows as an icon and words; a failure also has a `destructive` border and title. Success is announced politely (`role="status"`), a failure urgently (`role="alert"`).
> - When: the result of a one-press action, or of a form whose whole result is "done", that the page does not show by itself and that needs no fix. Field errors, form errors, page states, anything inside a dialog and anything that arrives with a full page load stay inline.
> - Place: one region for the whole shop. On phones at the top (8 px from the edge, 16 px gutters, full width); from `md` at the bottom (32 px from the edge), centred in the part of the window no drawer covers. Above the sheet's and dialog's overlay.
> - Width: up to 380 px. The text wraps and is never truncated.
> - Stack: at most three, newest nearest the edge, 8 px apart, never collapsed or scaled. The same message replaces itself. A success never pushes an error out.
> - Time: a success closes after 6 s, paused while hovered, while focus is in the region and while the window is in the background. A failure stays until closed. Every toast has its close button; on touch a swipe toward its edge dismisses it.
> - Focus: a toast never takes focus. F6 moves into the region; leaving it returns focus where it was.
> - Toasts never carry the only copy of an error that blocks checkout; that sits inline too.

**`components/bundle.css`:** after `.nl-toast-description` (line 347), add:

```css
/* The toast region: one fixed layer, outside every container (Toast README). On phones at the top,
   from md at the bottom, centred in the part of the window no drawer covers (--nl-drawer-inset is
   the open drawer's width, 0 when none is open). */
.nl-toast-region {
  position: fixed; z-index: 60; display: flex; flex-direction: column; gap: 8px; align-items: center;
  inset-inline: 16px; top: calc(8px + env(safe-area-inset-top, 0px)); pointer-events: none;
}
.nl-toast-region > .nl-toast { pointer-events: auto; animation: nl-toast-in-top var(--duration-slow) var(--ease-standard); }
@media (min-width: 768px) {
  .nl-toast-region { top: auto; bottom: 32px; inset-inline: 32px calc(32px + var(--nl-drawer-inset, 0px)); flex-direction: column-reverse; }
  .nl-toast-region > .nl-toast { animation-name: nl-toast-in-bottom; }
}
.nl-toast--leaving { opacity: 0; transition: opacity var(--duration-fast) var(--ease-standard); }
@keyframes nl-toast-in-top { from { opacity: 0; transform: translateY(-8px); } }
@keyframes nl-toast-in-bottom { from { opacity: 0; transform: translateY(8px); } }
```

The reduced-motion rule at line 355 already stops both.

**`components/bundle.js`:** add `ToastRegion` (props `children`, `drawerInset` in px): a `div.nl-toast-region` with `role="region"`, `aria-live="polite"` and `aria-label` from a prop, holding `Toast` elements. Export it on `window.NorthLoom` beside `Toast`. Drop `default` from `TONE_ICON`'s use in previews, not from the component.

**`components/index.d.ts`:** add `export interface ToastRegionProps { label: string; drawerInset?: number; children?: React.ReactNode }` and its declaration, and `ToastRegion: typeof ToastRegion` in `window.NorthLoom`.

**A preview card** on the components page: success, success with Undo, error and error with View cart, in light and dark, with one long German title that wraps; and a phone frame (390) and a desktop frame (1024) with the drawer open, each showing where the region sits.

### 7.2 The canvas: the boards that need a toast state

A base component's non-default option is never rendered or compared, only its board's defaults are (research 19, 7.2). So each toast state is a board of its own, or a board whose default changes.

**Changed boards** (their default state now draws a toast in place of the inline message):

| Board | Change |
|---|---|
| `CartDrawer` (1440) | The filled state draws no notice above the lines; a success toast "Added to cart: Linen Wrap Dress, Olive, S" sits in the region at the bottom, centred left of the drawer, over the dimmed page. The `wf-tag` "The added line is highlighted for a moment…" stays |
| `CartDrawer-mobile` (390) | The same, with the toast at the top over the drawer's title row |
| `Account-profile` (AccountPages `page="profile"`) | "Your details were saved." leaves the details section; a success toast in the region at the bottom. The password section's field error stays |
| `Contact` (ContentPage) | "Thanks. We received your message." leaves the form; a success toast at the bottom |

**New boards,** each with its manifest entry (owner, status, route, regions), so the export renders them and the design tests compare them:

| New board | Draws | Width |
|---|---|---|
| `Toasts` | The four variants (6.3) stacked in a desktop region at their real size, light, with a long title; the error with View cart for a refused add | 1440 |
| `Toasts-mobile` | The same in the phone region at the top, over a product page | 390 |
| `Product-wishlist-error-mobile` | The product page with the heart's refusal as an error toast (row 8, today invisible) | 390 |
| `CartDrawer-refused-mobile` | `CartDrawer state="refused"` (a new option): the drawer with the cart as it was, and the error toast with Magento's message (row 2) | 390 |

That is **4 changed boards and 4 new ones**. The other toasts (rows 11, 14, 17, 18, 19, 20, 22 done, 25's Send again) use the same component in the same region. They are covered by `Toasts` and `Toasts-mobile` and need no board of their own; step 2 tests each one's text, role and region by a browser test.

## 8. Step 2, once approved (for planning only)

1. Pull the two artifacts (spec 11 section 8, steps 2 to 4) and the references of the 8 boards.
2. Restyle `components/ui/toast.tsx` to 6.2–6.8.
   - The region is in `shop-frame.tsx`, present from the first paint as an empty live region. The library loads at idle, or on the first toast if decision 7 says so.
   - `--nl-drawer-inset` is set while the cart drawer is open.
   - A `notify({ tone, title, description?, action?, id? })` helper is the only way callers raise one.
3. Move the 13 callers of section 3.4 (rows 1, 2, 8, 11, 13, 14, 17, 18, 19, 20 and 26; 22's "done"; 25's Send again). Remove their inline boxes; leave every inline message of section 3 as it is.
4. **Tests:**
   - In the cart drawer test, the CLS assertion: with the add's answer held 800 ms, no layout-shift entry has `cart-lines` as a source when the notice arrives.
   - The toast's text, role and region for each moved caller.
   - The design boards of 7.2.
   - The bundle budgets, with the measured bytes.
5. **A spec 00 note:** a success or error message of a one-press action goes through the toast; review-checked, not scripted.

## 9. Decisions for the owner

1. **The rule (6.1):** toasts for one-press results that need no fix; field errors, form errors, page states, dialog messages and full-page-load messages stay inline. *Approve?*
2. **The drawer's "Added to cart":** a toast (recommended), or no visible message at all (the added line's highlight and the count say it, and a screen reader hears it)? *Toast / none.*
3. **Placement on phones:** top (recommended: the drawer's Checkout and the buy box are at the bottom), or bottom? *Top / bottom.*
4. **Success duration:** 6 s, paused on hover, focus and a background window? *Yes / another number.*
5. **Undo** on removing a wishlist item: a success toast "Removed from your wishlist" with Undo, a new message. *Yes / no.* (A cart line's Undo is left out: re-adding a line with its options is a second Magento call that can be refused.)
6. **View cart** on a refused add's error toast (row 2)? *Yes / no.*
7. **The library:** Base UI's toast (recommended, +6.7 KB gzip, already installed), and step 2 may choose idle loading or on-demand loading by the measured budget? *Base UI / Sonner / our own.*
8. **The editor** keeps its own floating notice (3.5), untouched? *Yes / no.*
