# Toasts: an inventory of every message the storefront shows, and one toast system for them

Issue #546, step 1: the inventory and the design proposal, for the owner. Nothing here is built. No code, board, reference or manifest was changed (the owner's standing rule, design first: D-185, spec 11 section 8). Step 2 is the primitive, the moved callers and a CLS assertion in the cart drawer test. It waits for the owner's answers in section 9, and for the changes listed in section 7, which are made in the two artifacts.

Read with: D-087 (the drawer opens on Add to cart, Magento's answer replaces the optimistic line), D-111 (the cart and its attention notice), D-121 (form errors on the field or as the form's error), D-185 (design first), research `19-skeletons.md` (the same method, and #579, the cart's reorder notice).

## 1. Short answer

- **The owner's case, measured.** The drawer opens about 315 ms after the press, with the line being added. The "Added to cart: …" notice comes only with Magento's answer, and it is drawn in the flow above the lines. A 34 px box with a 12 px top margin then pushes every line down **46 px**, on phones and on desktop alike (section 4).
  - Staging's add-to-cart mutation took **370–498 ms** (median 395 ms, 6 runs from this cloud container). So on staging the notice arrives at least 400 ms after the drawer is painted.
  - With an 800 ms answer, the layout-shift entry scores **0.286 on a phone and 0.048 on desktop**. The budget is 0.01.
  - Not all of that is the notice. Magento's answer also brings the cart's other lines into a drawer that held only the line being added.
    - With the notice taken out of the flow, as a toast would take it, the same entry still scores **0.107 and 0.018** (filed as #584).
    - So the notice's own part is about 0.18 on a phone and 0.03 on desktop, by difference.
    - **A toast alone leaves the drawer over budget.**
  - With a 300 ms answer, the shift lands within 500 ms of the press. The browser then marks it "recent input" and leaves it out of CLS, which is why no test caught it. The shopper sees the same jump either way.
- **27 rows of messages a shopper can see**, and 7 in the editor (section 3). Of the 27:
  - 12 are drawn by a board. One of them is the drawer's in-flow announcement. The other 11 are field, form, line and page states, and 9 of those stay inline.
  - 15 are drawn by no board.
  - **One is invisible:** a refused wishlist heart is announced to screen readers only (`sr-only` `role="alert"`). A sighted shopper sees nothing happen (filed as #583).
- **A toast already exists, half-made.** The design system has a `Toast` component: anatomy, tones, `role` (section 5). It has no rule for placement, duration, stacking, motion or when to use one. The code has `components/ui/toast.tsx`, shadcn's Base UI toast. It is not restyled to the design system (`rounded-2xl`, `shadow-lg`, 500 ms motion, a scaled stack), and only the design preview uses it. No shop page mounts it.
- **The proposal (section 6):** **12 messages become toasts** (11 whole rows, plus Send again from row 25), and they share one rule.
  - A toast is the result of a one-press action that the page does not show by itself, when nothing on the page needs fixing.
  - Field errors, form errors, page states, anything inside a dialog and anything that arrives with a full page load stay inline.
  - A success whose result the page shows elsewhere closes after 6 s, and pauses while hovered, while focus is in the toasts and while the window is in the background. A success that is the only confirmation (a message sent, a password changed) and every error stay until closed.
  - Toasts sit at the bottom of the window: across it on a phone, at the right on desktop. No shop page has a fixed bar there.
    - While a modal is open (the cart drawer, a dialog), its toasts are drawn inside that modal, below its title row and over its content.
    - That is the only place they can be pressed and reached by keyboard while the modal holds the page.
  - Base UI's toast is the engine: it is already installed and used. It costs about **+6.7 KB gzip** on a shop route, against about +9.5 KB for Sonner.
- **For the owner:** 9 decisions, each answerable in a word (section 9). The design-system edits and the board list are in section 7.

## 2. How it was measured

- **The drawer (section 4).** I used the fixture-origin build (`pnpm test:e2e --origin=fixtures --reuse-build`, `next start`) in this cloud session, with a throwaway Playwright spec that is not committed. The browser was the container's Chromium 1243 headless shell, at 390 × 844 and 1440 × 900.
  - The cart was the board cart `e2e-board-drawer`, and the product was the Linen Wrap Dress (Olive, S): the drawer test's own setup.
  - The spec recorded, per animation frame from the `pointerdown` of Add to cart: the first line's top, the announcement's height and the drawer's position. A `PerformanceObserver` collected the layout-shift entries, each with its sources.
  - The fixture origin answers at once. So Magento's latency was added by holding the Server Action's `POST` (the `next-action` request) for 0, 300 and 800 ms. One run per width and delay.
  - **A second run**, after the review, held the answer 800 ms with the notice in the flow, and again with it taken out of the flow by an injected style (`position: absolute; visibility: hidden`). The second setting stands in for a toast, which is not built.
    - Each run also added the same dress a second time after closing the drawer. Those second adds recorded no layout-shift entry at all, notice in the flow or not, which I cannot explain, so they are not used.
- **Magento's latency.** Six `createGuestCart` + `addProductsToCart` pairs against staging Magento (`$MAGENTO_STAGING_API`, a configurable skirt with its first in-stock variant), timed from this container. Only the add was timed. This left six guest carts with one item each on staging, which Magento's cron cleans up as abandoned quotes. The storefront's own Server Action adds its round trip and the cart read; that was not measured on staging.
- **Everything else in section 3** was read from the code (`grep` for `role="status"`, `role="alert"`, `aria-live`, `Notice`, `refuse`, then every caller). Its shift is reasoned, not measured: an element inserted in the flow moves what follows it.
- **Bytes (section 6.10)** were measured with esbuild 0.25.10, minified ESM with React external, gzip -9.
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
| 8 | The wishlist heart's refusal (Magento's message or `product.wishlistUnavailable`) | Buy box; the heart press fails (`wishlist-button.tsx`) | Until the next press | None: **nothing visible is drawn** | none ("the board has no place to show it", the code's comment) | `role="alert"`, `sr-only` | **T✗** (fixes the gap, #583) |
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
| 22 | "Your cancellation was accepted. …" / "We could not tell whether your cancellation request arrived. …" (`accountPages.orderCancelDone`, `…Unknown`) | Under the order's heading after the dialog closes (`order-view.tsx`) | The page view | Moves the order's actions and lines down one or two lines | none | `role="status"` | inline, both: the dialog sends the shopper to `?cancel=sent` or `?cancel=unknown` with a full page load (`leave()`, `window.location.assign`) |
| 23 | A download's refusal (`accountPages.downloadRefused*`) | `/account/downloads?download=…`, after the file route refused, server-rendered | The page view | Above the table, in the first paint | none | `role="status"` | inline: arrives with a full load |

### 3.4 Sign-in, password and contact

| # | Message | Where, and what triggers it | Stays | Shift | Board | Screen reader | Becomes |
|---|---|---|---|---|---|---|---|
| 24 | Sign-in and register errors (`account.credentials`, the action's refusals) and the banners after an e-mail link or a sign-out (`account.confirmed`, `created`, `passwordSet`, `emailChanged`, `sessionExpired`, `confirmFailed`) | At the top of the sign-in or register card (`sign-in-view.tsx`) | The page view, or until sent again | The card's form moves down (errors); the banners come with the page | `SignIn`, `SignIn-mobile` (the credentials error) | `role="alert"` / `role="status"` | inline: form errors, and states that arrive with a full load |
| 25 | Forgot password: "If an account exists for {email}, the link is on its way. …" (`account.linkSent`) or its error; Set a new password: its errors (expired link); Check your email: Send again's outcome | Under or above the form (`forgot-password-view.tsx`, `new-password-view.tsx`, `check-email-view.tsx`) | Until sent again | The page grows | `Account-forgot-mobile`, `Account-newpassword-mobile` | `role="status"` / `role="alert"` | inline: the page's result, with what to do next. Check your email's Send again: **T✓ / T✗** (a one-press action) |
| 26 | "Thanks. We received your message." (`contact.sent`) | Under Send message, `/contact` (`contact-form.tsx`) | Until sent again | The form's end grows one line; what follows moves | `Contact` (ContentPage) | `role="status"` (always present) | **T✓** |
| 27 | The contact form's error | Above the status line | Until sent again | The form's end grows | none | `role="alert"` | inline: a form error |

Rows 24 and 25 each hold several messages of the same kind.

- **Toasts (12 messages):** the 11 rows 1, 2, 8, 11, 13, 14, 17, 18, 19, 20 and 26, plus row 25's Send again.
- **Split row:** Send again in row 25 becomes a toast; the rest of row 25 stays inline.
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

**The notice's part, and the cart's.** The second run held the answer 800 ms (one run each):

| Width | Notice in the flow | Notice out of the flow (stands in for a toast) | The notice's part, by difference |
|---|---|---|---|
| 390 | 0.286 (`cart-lines` +46, coupon +292, foot −121) | **0.107** (coupon +246, foot −121; `cart-lines` does not move) | about 0.18 |
| 1440 | 0.048 (the same sources) | **0.018** (coupon +246, foot −121) | about 0.03 |

- **Taking the notice out of the flow** stops the lines moving. But what remains is still over the 0.01 budget on both widths: the cart's own lines arrive in a drawer that held only the line being added. That is #584, outside this issue's scope.
- **This is measured with the notice hidden, not with a toast.** No toast build exists yet. Step 2 measures it again with the real toast.
- **Step 2's CLS assertion** therefore has two parts:
  - with the add's answer held 800 ms, no layout-shift entry has `cart-lines` or the toast region as a source;
  - the entry's value is at most the notice-hidden figure above, until #584 brings it under 0.01.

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
- **A form's error** stays where the form shows it today, inline: the form is what to fix. That covers credentials, a refused address, and the contact form's error under its button (row 27).
- **A state of the page** stays: the cart's attention notice, a line's message, "Not available online". A cancellation's outcome (row 22) arrives with a full page load, below.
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
| Success | `success`, `circle-check` in `success` | `priority: "low"`: polite | 6 s when the page shows the result elsewhere (rows 1, 13); none when the toast is the only confirmation (rows 14, 26, 25's Send again) | Added to cart: Linen Wrap Dress, Olive, S |
| Success with an action | same, plus an outline button | low | 6 s (paused while focused) | Removed from your wishlist · **Undo** (decision 5) |
| Error | `destructive`, `circle-alert`, `destructive` border and title | `priority: "high"`: urgent | none: stays until closed or replaced | Your wishlist could not be changed just now. Try again. |
| Error with an action | same, plus an outline button | high | none | Not enough items for sale · **View cart** |

`default` and `warning` stay in the design system for completeness. No inventoried message needs them: the warnings in the inventory are page states and stay inline.

### 6.4 Placement: outside the flow, never over a control

There is one region per layer, and it is fixed or absolute, never in a container's flow.

- **The page's region** is portalled into `<body>` at the root of the shop's layout. It sits at the bottom of the window:
  - **Phone (below `md`):** 8 px from the bottom edge (plus `env(safe-area-inset-bottom)`), with 16 px gutters, full width.
  - **Desktop (`md` and up):** 32 px (`spacing-8`) from the bottom and right edges, up to 380 px wide.
  - **Why the bottom:** no shop page has a fixed bar there. `grep` finds no `sticky` or `fixed` element outside `components/ui/`, and the header scrolls away. So a toast that stays (an error, a sent message) covers page content, never a control.
  - At the top of a phone, an error would cover the header's menu and cart until it was closed. The other choice is decision 3.
- **A modal's region:** while a modal is open (the cart drawer, a dialog), new toasts go into a region inside that modal's popup (Base UI's `Toast.Portal` `container`).
  - It is absolutely positioned below the modal's title row, over the top of its content, 8 px from the edges.
  - **In the cart drawer,** it sits below the "Your cart" row, over the first lines. The drawer's Close stays clear, and so do its totals and Checkout at the bottom.
  - **Why inside:** Base UI's modal dialog (`modal: true`, the drawer's default) disables pointer interaction outside its popup and traps focus in it (its docs, `Dialog.Root` `modal`). An outside press also closes it (`useDismiss`).
    - So a toast drawn over the page while the drawer is open could not be pressed: it would close the drawer, or be blocked by the modal.
    - It could not be reached by keyboard either: F6 and Tab would stay in the trap.
    - Inside the popup, it is in the trap and in the press area. This is read from the source and docs, not run; step 2's browser tests check both.
  - When the modal closes, its toasts move to the page's region with their remaining time.
- **Layer:** the page's region is above the page and below a modal's overlay. A modal's own region is inside the modal, so the stacking is never in doubt.

### 6.5 Stacking

- At most **3 toasts** per region at once (Base UI's `limit`). The newest is nearest the edge (the bottom on the page, the top in a modal), and the others follow with an 8 px gap.
  - Not collapsed, not scaled: the system is ruled, not layered, so each toast stays readable.
- **A fourth** hides the oldest, whatever its type. Base UI keeps a toast over the limit mounted and `inert` (`data-limited`) and shows it again when one above it closes, so an error over the limit is hidden, not lost. A hidden success's timer keeps running.
  - With three errors up, a success is shown and the oldest error waits behind it. No code of ours is needed around the limit.
- **The same message replaces itself** instead of stacking: two adds in a row show one "Added to cart" toast, updated, with its timer restarted. Base UI updates a toast in place when it is added again with the same `id` (its "Deduplicated toast" example).

### 6.6 Duration and dismissal

- **Success, timed: 6 s,** when the page shows the result elsewhere: the added line and the count (row 1), and the saved values in the form (row 13).
  - The timer pauses while the pointer is over the region, while keyboard focus is in it (F6 or Tab), and while the window is in the background; Base UI does all three.
- **Success, untimed,** when the toast is the only confirmation: the contact form is emptied after sending (`form.reset`, row 26), and the password fields are cleared after a change (row 14). Check your email's Send again changes nothing on the page (row 25).
  - These stay until closed. A shopper who looked away still finds them.
- **Error: no timeout.** It stays until its close button, or until the same action succeeds (which replaces it with its success, or simply closes it).
- **Dismissal:**
  - Every toast has its close button.
  - On touch, a swipe down or sideways dismisses it.
  - A click elsewhere does not dismiss it.
  - Escape closes the focused toast (Base UI's `handleKeyDown`). Whether the same key also reaches the drawer around it was not checked; step 2 makes sure it does not close the drawer.

### 6.7 Accessibility (WCAG 2.2)

- **Status messages (4.1.3):** each region is a live region (Base UI's `Toast.Viewport`: `role="region"`, `aria-live="polite"`, with a `role="alert"` copy for high-priority toasts). Success is polite and error is urgent.
  - **The page's region** is mounted by the shop frame at hydration, empty, before anything can raise a toast. Every toast comes from client code that runs after hydration: a press, an action's answer.
  - **A modal's region** is mounted with the modal's popup, before the modal's first message.
  - While a modal is open, Base UI keeps every `[aria-live]` element out of the `aria-hidden` it puts on the page (`markOthers`). So a toast still showing on the page is still read, and the modal's own region is inside the modal anyway.
- **Focus is not stolen.** A toast never takes focus. F6 moves focus into the region, Tab reaches its action and close, and leaving the region returns focus where it was (Base UI's focus guards).
  - Inside a modal, the region is within the modal's focus trap, so the same keys work there.
- **Timing adjustable (2.2.1):** errors and untimed successes have no time limit.
  - Timed successes pause on hover, focus and a background window, and what each confirms stays on the page: the count and the added line, the saved values.
  - Every success that would be the only confirmation is untimed (6.6).
- **Not by colour alone (1.4.1):** every toast has an icon and words; an error also has its `destructive` border and title. Contrast is the design system's existing pairs on `popover` (`success` 5.69:1, `destructive` 7.21:1, `muted-foreground` 6.82:1, light).
- **Target size (2.5.8):** the close button is `icon-sm` (28 px), above the 24 px minimum.
- **Reflow (1.4.10):** at 320 px wide a toast is 288 px and its text wraps.

### 6.8 Motion and reduced motion

- **Enter:** opacity 0 → 1 and an 8 px move from its edge, over `duration-slow` (240 ms), `ease-standard`.
- **Exit:** opacity → 0 over `duration-fast` (120 ms).
- **Reflow of the stack:** `transform` over `duration-fast`. Only `transform` and `opacity` animate, so nothing on the page moves.
- **Reduced motion:** the design system's rule already cuts every transition to near zero, so a toast appears and goes at once. No new token.

### 6.9 Across a navigation, over the drawer and dialogs

- **A client navigation** keeps the page's region and its toasts. It lives in the shop frame (`shop-frame.tsx`), above the page, so "Added to cart" survives the press of "View cart". A full page load (sign-out, a POST route's redirect) starts with no toasts; that is why those messages stay inline (6.1).
- **The cart drawer:** its toasts (rows 1 and 2) are drawn inside it, below its title row, over the first lines, never in their flow (6.4).
  - A timed success covers the top of the lines for at most 6 s. An error covers them until closed, and its close button is pressable there.
  - The added line's highlight stays as the boards draw it.
- **Dialogs:** a message arising inside a dialog stays inline inside it (row 21). Cancelling an order ends with a full page load (`leave()`), so its outcome (row 22) stays inline on the order page; turning that into a toast would mean replacing the hard navigation, which is not proposed.

### 6.10 The library: Base UI, restyled

| Option | Marginal bytes on a shop route (gzip) | Fits the stack |
|---|---|---|
| **Base UI `Toast` (1.9.0, installed)** | **+6.7 KB** (161.3 KB raw vs 140.7 KB baseline; 55.4 vs 48.7 KB gzip) | Yes: `@base-ui/react` is already the primitives' engine (spec 07 section 4), and `components/ui/toast.tsx` already wraps it. Live regions, priority, F6, pause on hover, focus and blur, swipe, limit, in-place updates and a portal `container` are built in |
| Sonner 2.0.8 (shadcn's `sonner`) | +9.5 KB (175.3 KB raw; 58.2 KB gzip) | A second dependency beside Base UI, with its own styles injected from JavaScript, to be overridden for the design system |
| Our own | not measured; a small region plus a store, likely 1–2 KB | We would rebuild live-region priority, focus guards, F6 and pause rules, and test them ourselves |

- **Recommendation: Base UI**, restyled in `components/ui/toast.tsx` to section 6.2 to 6.8.
- **Loading:** the page's region and the toast code load with the shop frame's client code. That is not at idle and not with the first toast, because the live region has to be there before its first message (6.7). There is then no toast raised before the library has loaded, and no queue to hold one.
- **The budget:**
  - That is about 7 KB more on every shop route's cold load.
  - The JavaScript budget is 280 KB of transfer per route (`design/manifest.ts`). The last figure for the cart route was 268.1 KB (#394, before P5-3), which is stale.
  - Step 2 measures every route on the build. If one has no room, it stops and brings the measured bytes back to the owner (decision 7), rather than loading the live region late.

## 7. The exact additions, for the owner or the design chat

### 7.1 The design system artifact

**`README.md`, "States":** after the "Loading" line, add:

> Messages: the result of a one-press action, or of a form whose whole result is "done", that the page does not show by itself and that needs no fix, is a toast (Toast README). A field's error stays with the field; a form's error stays inline where the form shows it; page states, messages inside a dialog and messages that arrive with a full page load stay inline. An error the shopper must act on never vanishes: error toasts stay until closed, and so does a success that is the only confirmation.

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
> - Place: the page's region at the bottom of the window: on phones 8 px from the edge with 16 px gutters, full width; from `md` 32 px from the bottom and right edges. While a modal is open (the cart drawer, a dialog), its toasts sit inside it, below its title row, over its content, so they can be pressed and reached by keyboard; they move to the page's region when it closes.
> - Width: up to 380 px. The text wraps and is never truncated.
> - Stack: at most three per region, newest nearest the edge, 8 px apart, never collapsed or scaled. A fourth hides the oldest until one above it closes; nothing is lost. The same message replaces itself.
> - Time: a success whose result the page shows elsewhere closes after 6 s, paused while hovered, while focus is in the region and while the window is in the background. A success that is the only confirmation, and every failure, stay until closed. Every toast has its close button; on touch a swipe down or sideways dismisses it.
> - Focus: a toast never takes focus. F6 moves into the region; leaving it returns focus where it was.
> - Toasts never carry the only copy of an error that blocks checkout; that sits inline too.

**`components/bundle.css`:** after `.nl-toast-description` (line 347), add:

```css
/* The page's toast region: one fixed layer at the bottom of the window, outside every container
   (Toast README). Physical sides, as the sheet is fixed to the physical right. */
.nl-toast-region {
  position: fixed; z-index: 40; display: flex; flex-direction: column-reverse; gap: 8px; align-items: stretch;
  left: 16px; right: 16px; bottom: calc(8px + env(safe-area-inset-bottom, 0px)); pointer-events: none;
}
.nl-toast-region > .nl-toast { pointer-events: auto; max-width: none; animation: nl-toast-in-bottom var(--duration-slow) var(--ease-standard); }
@media (min-width: 768px) {
  .nl-toast-region { left: auto; right: 32px; bottom: calc(32px + env(safe-area-inset-bottom, 0px)); width: 380px; }
}
/* A modal's region: inside its popup, below its title row (--nl-modal-head, the row's height). */
.nl-toast-region--modal {
  position: absolute; z-index: 1; left: 8px; right: 8px; top: calc(var(--nl-modal-head, 52px) + 8px); bottom: auto; width: auto;
  flex-direction: column;
}
.nl-toast-region--modal > .nl-toast { animation-name: nl-toast-in-top; }
.nl-toast--leaving { opacity: 0; transition: opacity var(--duration-fast) var(--ease-standard); }
@keyframes nl-toast-in-top { from { opacity: 0; transform: translateY(-8px); } }
@keyframes nl-toast-in-bottom { from { opacity: 0; transform: translateY(8px); } }
```

The reduced-motion rule at line 355 already stops both.

**`components/bundle.js`:** add `ToastRegion` (props `children`, `label`, `inModal`): a `div.nl-toast-region` (with `nl-toast-region--modal` when `inModal`), with `role="region"`, `aria-live="polite"` and `aria-label` from `label`, holding `Toast` elements. Export it on `window.NorthLoom` beside `Toast`. Drop `default` from `TONE_ICON`'s use in previews, not from the component.

**`components/index.d.ts`:** add `export interface ToastRegionProps { label: string; inModal?: boolean; children?: React.ReactNode }` and its declaration, and `ToastRegion: typeof ToastRegion` in `window.NorthLoom`.

**A preview card** on the components page: success, success with Undo, error and error with View cart, in light and dark, with one long German title that wraps; a phone frame (390) and a desktop frame (1024), each with the page's region; and the same two with the drawer open and its region below the title row.

### 7.2 The canvas: the boards that need a toast state

A base component's non-default option is never rendered or compared, only its board's defaults are (research 19, 7.2). So each toast state is a board of its own, or a board whose default changes.

**Changed boards** (their default state now draws a toast in place of the inline message):

| Board | Change |
|---|---|
| `CartDrawer` (1440) | The filled state draws no notice in the lines' flow. A success toast "Added to cart: Linen Wrap Dress, Olive, S" sits in the drawer's own region, below the "Your cart" row, over the first line. The `wf-tag` "The added line is highlighted for a moment…" stays |
| `CartDrawer-mobile` (390) | The same at 390 |
| `Account-profile` (AccountPages `page="profile"`) | "Your details were saved." leaves the details section; a success toast in the region at the bottom. The password section's field error stays |
| `Contact` (ContentPage) | "Thanks. We received your message." leaves the form; a success toast at the bottom |

**New boards,** each with its manifest entry (owner, status, route, regions), so the export renders them and the design tests compare them:

| New board | Draws | Width |
|---|---|---|
| `Toasts` | The four variants (6.3) stacked in a desktop region at their real size, light, with a long title; the error with View cart for a refused add | 1440 |
| `Toasts-mobile` | The same in the phone's region at the bottom, over a product page | 390 |
| `Product-wishlist-error-mobile` | The product page with the heart's refusal as an error toast (row 8, today invisible) | 390 |
| `CartDrawer-refused-mobile` | `CartDrawer state="refused"` (a new option): a refused add when the page has not read the cart (`cart-drawer-unknown`). Today Magento's message is that drawer's only content besides View cart; after the change, the error toast sits in the drawer's region below the title row, and the body below it holds only View cart. A refusal with a known cart is the same toast over the lines, so it needs no board of its own | 390 |

That is **4 changed boards and 4 new ones**. The other toasts (rows 11, 14, 17, 18, 19, 20, 25's Send again) use the same component in the same region. They are covered by `Toasts` and `Toasts-mobile` and need no board of their own; step 2 tests each one's text, role and region by a browser test.

## 8. Step 2, once approved (for planning only)

1. Pull the two artifacts (spec 11 section 8, steps 2 to 4) and the references of the 8 boards.
2. Restyle `components/ui/toast.tsx` to 6.2–6.8.
   - The page's region is in `shop-frame.tsx`, mounted empty at hydration, with the library in the shop frame's code (6.10).
   - Each modal's popup (`SheetContent`, `DialogContent`) holds its own region. While a modal is open, `notify()` sends to that modal's region, and its toasts move to the page's region when it closes.
   - A `notify({ tone, title, description?, action?, id? })` helper is the only way callers raise one.
3. Move the 12 callers of section 3 (rows 1, 2, 8, 11, 13, 14, 17, 18, 19, 20 and 26; 25's Send again). Remove their inline boxes; leave every inline message of section 3 as it is.
4. **Tests:**
   - In the cart drawer test, the CLS assertion (section 4): with the add's answer held 800 ms, no layout-shift entry has `cart-lines` or the toast region as a source, and the entry's value is at most the notice-hidden figure (0.107 at 390, 0.018 at 1440) until #584 brings it under 0.01.
   - Over the open drawer and a dialog: the toast's close and action can be pressed without closing the modal, F6 and Tab reach them, and Escape on a focused toast leaves the drawer open.
   - The toast's text, role and region for each moved caller.
   - The design boards of 7.2.
   - The bundle budgets, with the measured bytes.
5. **A spec 00 note:** a success or error message of a one-press action goes through the toast; review-checked, not scripted.

## 9. Decisions for the owner

1. **The rule (6.1):** toasts for one-press results that need no fix; field errors, form errors, page states, dialog messages and full-page-load messages stay inline. *Approve?*
2. **The drawer's "Added to cart":** a toast (recommended), or no visible message at all (the added line's highlight and the count say it, and a screen reader hears it)? *Toast / none.*
3. **Placement on the page:** at the bottom (recommended: no shop page has a fixed control there), or at the top? *Bottom / top.*
4. **Success duration:** 6 s, paused on hover, focus and a background window, when the page shows the result elsewhere; untimed when the toast is the only confirmation? *Yes / another number.*
5. **Undo** on removing a wishlist item: a success toast "Removed from your wishlist" with Undo, a new message. *Yes / no.* (A cart line's Undo is left out: re-adding a line with its options is a second Magento call that can be refused.)
6. **View cart** on a refused add's error toast (row 2)? *Yes / no.*
7. **The library:** Base UI's toast (recommended, +6.7 KB gzip on every shop route, already installed), loaded with the shop frame? *Base UI / Sonner / our own.*
8. **The editor** keeps its own floating notice (3.5), untouched? *Yes / no.*
9. **Inside an open drawer or dialog,** its toasts sit within it, below its title row, over its content (recommended: the only place they can be pressed and reached by keyboard while it is open)? *Yes / no.*
