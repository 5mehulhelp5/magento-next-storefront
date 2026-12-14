# Skeletons: an audit of every loading placeholder, and one system for them

Issue #548, steps 1 and 2: the audit and the proposal, for the owner. Nothing here is built. No code, board, reference or manifest was changed (the owner's standing rule, design first: D-185, spec 11 section 8). Step 3 waits for the owner's approval of section 6, and of the changes listed in section 7, which are made in the two artifacts.

Read with: D-113 (a placeholder is the content's own view without its data), D-123 (shaped placeholders everywhere, no grey box; supersedes D-113's general loader), D-061 and D-062 (content React writes out of place), research `loading-skeletons.md` (the 2026-11-26 study that led to D-113), #553 (the category's CMS block, and its option 1), #554 (the account pages' empty and filled states).

## 1. Short answer

- **The system D-113 and D-123 describe is mostly built, and many boxes are right.** Of the 39 placeholder states audited (section 3.7, one per table row), 17 have the right box as measured (some at one width only), and 3 are right by construction (the rails, the Video block's frame and the FAQ block: their own markup, not compared). 12 of them are fully right, 7 have the right box but bars that do not read as text, and 1 (the newsletter switch) has the right box but misleads. 16 shift and 1 is missing. 2 were not measured: the order number in the trail and the cart's reorder notice. The pair page (`tests/e2e/placeholders.spec.ts`) and the reveal check (`tests/e2e/reveal.spec.ts`) hold the exact ones.
- **What the owner saw is the look of one primitive, not the layout.** `Placeholder` (`components/ui/placeholder.tsx`) draws every unknown text as a bar `1em` tall with 2 px corners (`radius-sm`), in `muted`:
  - in a 14 px line it is a 14 px slab;
  - in a heading it is a block the size of the font: 32 px on a 38 px line on phones, 44 px on a 48 px line from `md` up, for both the category name (`text-2xl md:text-3xl`) and the product name (`category-desktop.png`, `product-simple-phone.png`);
  - the menu's five entries are five identical 7-character slabs (`home-desktop.png`).

  These are the "unrounded boxes" that do not read as text. One change to that primitive (section 6.1: a thinner bar with round ends, and a fixed set of varied widths) fixes the look of every placeholder at once, with no layout change.
- **One placeholder is missing:** the cart count is `invisible` until the browser has read the cart.
  - Warm, unthrottled: 53–169 ms after first paint.
  - On the mobile profile: **3.55–4.00 s** after first paint (every page, 56 runs).

  The bag sits alone for those seconds, then a pill appears beside it. The box is reserved, so nothing moves.
- **Five other things are wrong. Each is measured, and none is about the look:**
  1. Search on a full load moves the footer into view. CLS is **0.068** with results and **0.373** with none at desktop width, and **0.153 / 0.273** on the mobile profile; the budget is 0.01. This is filed as #570.
  2. The footer's columns grow when they arrive:
     - the category list's placeholder is 28 px short;
     - the CMS columns have no placeholder at all: they arrive 312 px tall on a phone, moving the footer's rule 116 px, and 196 px tall on a desktop, beside the categories, where nothing moves.

     On short pages, where the footer is in view at first paint, the mobile profile measures CLS 0.05–0.10 (0.095 on the 404 page). This is filed as #571.
  3. Holes with no placeholder at all (`fallback={null}`) open up on a phone. The product's delivery note arrives 67 px tall and moves the spec table 87 px. The contact details arrive 138 px tall and move the footer 170 px. On a desktop both sit in a column where nothing measured moved (shift 0; content height +47 and +138 px). Filed with the refine view's active filter chips (+52 px) as #577.
  4. The account pages' placeholders are drawn for one state and shift for the other (#554). The empty wishlist measures CLS 0.281 and the empty addresses 0.171 on the mobile profile.
  5. A full load of the cart with no cart steps from one placeholder line to the empty cart: CLS 0.145 at desktop width (1 of 5 loads) and 0.072 on the mobile profile. This is filed as #576. Also filed: the cart's reorder notice, which pushes a painted cart down (#579, reasoned from the code; not run, although `/cart?reorder=partial` would show it), and the editor preview's invisible bars (#578, pre-existing). Step 3, the build, is #580.
- **#553's option 1, if the owner takes it, retires two placeholders from full loads:** `CategoryFramePlaceholder` and `ProductViewPlaceholder`. These are the two with the largest shifts among the frame placeholders, and the largest above the fold (the search grid's and the empty wishlist's are larger, and the empty cart's is larger on phones, but those are below or around their own region): +414 / +621 px when a category has a CMS block, and +147 to +442 px on a product. Both would stay only for an unprefetched client navigation, which #553 measured showing the old page anyway.
- **The proposal (section 6):** eight primitives, all built from existing tokens: text line, heading, figure, image, button, icon and badge, and row. Seven rules go with them. Section 6.4 gives the composition that replaces each audited placeholder.

  One design-system rule changes: text bars become round-ended, like the switch and the swatches. No new token is needed.

  Section 7 lists the exact edits for the design system artifact, and a `loading` state on nine base components with 20 new wrapper boards to compare it (section 7.2).

## 2. How it was measured

- **Build and server:** the fixture-origin build (`pnpm test:e2e --origin=fixtures --reuse-build`, `next start`), in this cloud session, with a throwaway Playwright harness that is not committed. The fixture origin answers every Magento read at once, so every wait measured here is the storefront's own: streaming, React's reveal and the browser's work. On staging, each request-time hole also waits for its Magento read. #553 measured those reads from a cloud container (0.3 s for a product, 0.6–1.2 s for a category listing); they were not measured here.
- **Browser:** the container's Chromium 1243 headless shell. Playwright's pinned browser is not installed in a cloud session.
- **Account and cart states:** account pages are signed in with the build's sealed session cookie, and their reads are answered with the design tests' account states (`tests/design/interactions/account-states.ts`). The cart's filled state is the board cart `e2e-board-cart-nocoupon`.
- **Widths:** phone 390 × 844 and desktop 1440 × 900, at a device scale factor of 1.

Three passes per page:

1. **Held: the placeholder state, measured.** The document is fetched as served, and every `<script>` is removed before the browser gets it. Nothing reveals, so every Suspense boundary that React wrote out of place shows its fallback, as it does before its `$RC` script runs; request-time holes and out-of-place static boundaries alike.
   - The screenshot of that state is `19-skeletons/<page>-<phone|desktop>.png`.
   - The harness then performs React's reveals itself, one at a time, in the order of the document's `$RC` and `$RS` calls. Before each reveal it measures the fallback's box: the union of its elements' boxes, with `display: contents` wrappers resolved. After the reveal it measures the content's box, and the position of the first visible element that follows.
   - "Shift" below is how far that element moved. "ΔH" is the content's height minus the fallback's. A boundary inside content that is still hidden is not counted until that content is shown.
2. **Final:** a normal load at the same width, settled for 2 s, with every placeholder's and content's `data-slot` measured, and CLS from the Layout Instability API (shifts without recent input).
3. **Timing:** normal loads with a `requestAnimationFrame` sampler. For each boundary it records when its fallback was first visible and when it was replaced, against first contentful paint (FCP). It also records each `aria-busy` region and when the cart count stopped being `invisible`.
   - **Cold:** the first request of this server for that URL (one run, desktop, unthrottled).
   - **Warm:** three runs at desktop width, unthrottled, and two on the mobile profile, each in a fresh browser context. The mobile profile is Lighthouse's throttling through CDP: 562.5 ms latency, 1474.56 Kbit/s down, 675 Kbit/s up, CPU ×4, 390 × 844.
   - "Visible" is the time from max(first visible, FCP) to replaced. 0 means it was replaced before or at first paint.

**What the timing shows, for every out-of-place placeholder on every page.** It is visible either for **0–10 ms** (its reveal ran at or just after first paint; the cart page measured up to 10 ms) or for **260–291 ms** (its reveal batch missed first paint and waited for React 19.3's 300 ms batch timer, as #553 found). On the mobile profile it was **275–330 ms in every run**. Static boundaries (the menus, the frames) behave like request-time ones here, because the fixture origin is instant. With Magento behind them, request-time holes stay up for their read too.

**Not measured:** the editor (`EditorSkeleton`, `PreviewSkeleton`). D-123 puts the editor under the same content-shaped placeholders, so they are in scope for step 3: `EditorSkeleton` already uses `Placeholder`, and `PreviewSkeleton`'s `bg-muted` bar is the real preview bar's own background (the loaded bar has the same classes), the view's own markup, so it stays. But its two `Placeholder` bars are `muted` on that `muted` bar, so today they cannot be seen, a pre-existing gap; step 3 gives text lines on a `muted` surface a fill that shows against it and checks it; the cart drawer (it opens on Add to cart with the cart action's own answer and draws no placeholder; its "updating" state is a board, `CartDrawer-updating-mobile`); boundaries that render only after a failed read (D-077: the 404 page's and search's category chips were measured; the header's failed menu was not); and dark mode (the placeholder colour is `muted` in both schemes).

## 3. The audit

"Kind" is D-113's: **view** (the content's own component without its data), **shaped** (D-123: the content's layout with a fixed count), **null** (no placeholder). "Board" names the canvas board that draws this state; only `CheckoutStates` (not built) and `CartDrawer-updating-mobile` draw a loading state at all. "#553" marks what option 1 would take out of full loads.

**Verdicts:**
- ✅ the box equals the content's;
- **look**: the box is right, but the owner's complaint applies: bars that do not read as text;
- **shifts**: the box is wrong;
- **missing**: nothing is drawn where the content will appear.

### 3.1 Header and footer (every page)

| Placeholder (file) | What it shows now | Box: placeholder → content (phone / desktop) | Shift | Visible (warm desktop / mobile profile) | Verdict |
|---|---|---|---|---|---|
| Mobile menu trigger: `MobileNav categories={null}` (`header/mobile-nav.tsx`) | the hamburger, disabled, `aria-busy` | 36×36 → 36×36 / hidden | 0 | — / 275–330 ms | ✅ (a static icon is right) |
| Desktop menu: `MegaMenu categories={null}` (`header/mega-menu.tsx`) | five ghost-button cells with one `Placeholder chars={7}` each: five identical 7-ch slabs 13 px tall (the `sm` button's `text-[13px] leading-[18px]`), 2 px corners (`home-desktop.png`) | hidden / 895×32 → 895×32 | 0 | 0 or 262–282 ms | **look**: the owner's "unrounded boxes" |
| Cart count: `CartBadge count={null}` (`header/cart-link.tsx`) | **nothing**: the pill is `invisible` | 20×18 (24×18 on the 404 page) → the same | 0 | **53–169 ms; 3.55–4.00 s on the mobile profile** | **missing**: the owner's cart icon |
| Footer categories: `FooterCategoryList categories={null}` (`footer/footer.tsx`) | five identical 80 px slabs (`cart-empty-desktop.png`) | 167×132 → 167×160 / 326×132 → 326×160 | **+28 px** | out of view at first paint on most pages | **shifts** by one row, a count difference: the list and its placeholder share `flex flex-col gap-2` in `text-sm`, so 5 rows are 5×20 + 4×8 = 132 px and 6 are 160 px. The fixture's shop has six top categories against `FOOTER_CATEGORY_PLACEHOLDERS = 5`. Also **look** |
| Footer CMS columns: `Hole fallback={null}` (`footer/footer.tsx`, `storefront-footer`) | nothing | 0 → 358×312 / 0 → 1026×196 | **+116 px phone** (content +312 px), 0 desktop (beside; content +196 px) | — | **shifts**: on a short page with the footer in view, the mobile profile measured CLS **0.067** (CMS page), **0.072** (empty cart; the cart region also grows there, 3.4, and the sources name only `footer`, so the two causes are not separated), **0.062** (cart), **0.095** (404) and **0.051** (newsletter), all sourced to `footer` (#571) |
| Announcement bar: `Hole fallback={null}` | nothing | — | — | — | not seen: it is in the shell |

### 3.2 Category, refine view and search

| Placeholder | What it shows now | Box: placeholder → content | Shift | Visible | Verdict | #553 |
|---|---|---|---|---|---|---|
| Category frame: `CategoryFramePlaceholder` (`category/category-header.tsx`), around the trail, name, block, toolbar, facets and grid | the trail with a 14-ch bar; the name as **one block the size of its font** (32 px on a 38 px line, 44 px on a 48 px line from `md`; 12 ch); the toolbar; three facets of four options; 24 cards (`category-phone.png`, `category-desktop.png`) | `/e2e` (has a CMS block): 358×4022 → 358×4436 / 1376×2769 → 1376×3390; `/e2e/paging` (no block): equal | **+414 px phone, +621 px desktop** when the category has a block: the placeholder has no place for it. 0 without one | 267–282 ms warm, 294 ms mobile, 278 ms cold | **shifts** (block) and **look** (heading block) | retired from full loads |
| Toolbar count: `ListingTotalPlaceholder` (refine) | an 11-ch bar | 92×18 → 92×18 | 0 | with the grid | ✅ / **look** | — |
| Filter panel, prices unknown: `FilterPanel money={null}` | the panel; price labels as bars | 264×406 or 830 → the same | 0 | with the frame | ✅ / **look** | — |
| Grid on a category's default view: `ListingGridPlaceholder count={24}` | 24 placeholder cards | 358×3816 → 358×3674 (`/e2e`, 20 products) / 1080×2593 → 1080×2581 | −142 / −12 px, below the grid (the footer) | 265–291 ms | shaped: only the count may differ (D-123) ✅ | — |
| Card prices in a cached grid: `ProductGridView money={null}` | the cards, prices as bars | 358×3596 → the same | 0 | — | ✅ / **look** | — |
| Active filter chips (refine): `Hole fallback={null}` (`listing/listing-results.tsx`) | nothing | 0 → 358×32 / 1080×32 | **+52 px** (the grid moves down) | with the grid | **shifts**: the chips are known from the URL before Magento answers | — |
| Search frame: `SearchFramePlaceholder` (`search/search-results.tsx`) | toolbar, three facets, 24 cards | 358×3974 → 358×3934 (`downloadable`) / 1376×2711 → 1376×2711 | −40 px | 273–291 ms | shaped ✅ | — |
| Search grid: `ListingGridPlaceholder count={24}` | 24 cards | 358×3816 → 358×297 (2 results) / 1080×2593 → 1080×411 | **−3519 / −2182 px** | 283 ms | **shifts**: full-load CLS **0.068** desktop, **0.153** mobile profile, source `footer` (#570) | — |
| Search with no results: the frame above | the same frame | 1376×2711 → 1376×254 (`search-empty`) | **−2457 px** | 269–276 ms | **shifts**: CLS **0.373** desktop, **0.273** mobile profile (#570) | — |
| Category chips under "no results" and on the 404 page: `TopCategoryLinks categories={null}` / `BrowseCategories` | four 72 px slabs | 291×32 or 68 → 420×32 / 308–358×72 or 108 | **+40 px** on a phone (the chips wrap to two rows) | 264–276 ms | **shifts** on phones, **look** | — |

### 3.3 Product

| Placeholder | What it shows now | Box: placeholder → content | Shift | Visible | Verdict | #553 |
|---|---|---|---|---|---|---|
| Product view: `ProductViewPlaceholder` (`product/product-view.tsx`) | the gallery's image box, the trail, the name as **one block the size of its font** (32 px on a 38 px line, 44 px on 48 px from `md`), SKU, price, two description lines, the neutral buy box (`product-simple-phone.png`) | simple: 358×787 → 358×1057 / 1376×830 → 1376×1010; configurable: → 1229 / 977; virtual: → 1081 / 1058 | **+270 / +180** (simple), **+442 / +147** (configurable: its options), **+294 / +228** (virtual: its content block) | 268–282 ms warm, 277–323 ms mobile | **shifts**, **look** | retired from full loads |
| Gallery: the first image's markup (`shell`, `product-gallery.tsx`) | the image box | 358×448 → 358×448 / 664×830 → 664×830 | 0 | — | ✅ (view) | — |
| Price of a configurable before a choice: `VariantPrice`'s `range` | the price range itself | 25 px → 25 px | 0 | — | ✅ (view) | — |
| Options: `OptionPicker` without a choice | the options, nothing chosen | 164 → 164 | 0 | — | ✅ (view) | — |
| Buy box, stock unknown: `BuyBoxView stock={null}`, `VariantBuyBox`, `PurchaseBuyBox`, `PurchaseOptionsForm`, `CustomOptionsForm` (`product-purchase.tsx`) | the buy box with controls disabled, the stock line as a bar | 358×93 → 358×93 / 664×93 → 664×93 | 0 | with the view | ✅ (view) / **look** (stock bar) | — |
| Delivery note: `Hole fallback={null}` (`product-view.tsx`, `storefront-delivery-note`) | nothing | 0 → 358×67 / 0 → 664×47 | **+87 px phone** (the spec table moves), 0 desktop (content +47 px, nothing measured moved) | with the view | **shifts** on a phone, right under the buy box | — |
| Spec table: `ProductDetails` view with the shell's row count | the table, values as bars | 132 / 99 / 66 → the same | 0 | — | ✅ / **look** | — |
| Rails: `ProductRailsPlaceholder` | one rail of four cards | measured only cold: shown 278 ms | below the fold | 278 ms cold | shaped ✅ | — |

### 3.4 Cart

| Placeholder | What it shows now | Box: placeholder → content | Shift | Visible | Verdict |
|---|---|---|---|---|---|
| Cart page: `CartPageFallback` (`cart/cart-page-view.tsx`), the hinted lines (D-123) | one line (no hint in the shell) or the hinted count; the summary with Subtotal and Total as bars, the coupon field and Checkout disabled (`cart-empty-desktop.png`) | with lines: 358×495 → 358×495 / 1376×305 → 1376×305 | 0 for the lines; then the line details' attention box (+428 / +217) arrives inside the content | 0–10 ms warm, 278–310 ms mobile | ✅ for the lines; the disabled field (`input` fill, darker than every bar) and Checkout at 50 % opacity (vermilion) read as "broken" rather than "loading" |
| Empty cart on a full load with no hint: the same, then `EmptyCartPlaceholder` | one placeholder line, then the empty cart's box with four card placeholders | 358×495 → 358×963 → 358×1039 / 1376×305 → 831 → 849 | **+468 / +526**, then +76 / +18 | as above | **shifts**: the static shell's own fallback (`<Hole fallback={<CartPageFallback />}>`, `cart/page.tsx`) has no hint at build time, so it draws one line. The hinted part streamed after it then knows the visitor has no cart (D-181: no `sf_cart_lines` and no `sf_cart` read as 0) and draws `EmptyCartPlaceholder`, which is the +468 / +526 px step. Then the footer moves (at desktop width in 1 of 5 loads, CLS **0.145**, source `footer`, the other 4 at 0; on the mobile profile 0.072 in both runs, also listed in 3.1: the shift entries name only `footer`, so this growth and the footer's columns are not separated) |
| Reorder notice: `Suspense fallback={null}` around `ReorderNotice` (`cart/page.tsx`), between the heading and the cart | nothing | not measured: not run in these passes (`ReorderNotice` shows for `?reorder=partial` alone, so `/cart?reorder=partial` on the fixture origin would measure it) | above the fold, it would push the lines and the summary down by its own height | it reads only `searchParams` (no Magento call), so it arrives in the first request-time chunk | **shifts** by reading; not measured |

### 3.5 Account (#554)

The account pages' content is the customer's, read at request time, so it always shows its placeholder: one boundary per page, the page's own view drawn with `null` (D-113). The heading, the menu and the trail are static text.

| Page (view) | What the placeholder draws | Filled: box → content | Empty: box → content | Mobile-profile CLS (filled / empty) | Verdict |
|---|---|---|---|---|---|
| Overview (`OverviewView data={null}`) | the greeting row, three order rows, two address cards, the newsletter row | 358×1117 → 358×1117 / 1376×679 → 1376×679 | not measured (no empty state in the design states) | 0 | ✅ filled |
| Orders (`OrdersView page={null}`) | four rows, each a 9-ch number, 11-ch date, 9-ch ship-to, status badge with a clock and a bar, 7-ch total (`acc-orders-desktop.png`) | 358×226 → 358×358 (**+132**) / 1088×226 → 1088×282 (**+56**) | → 230 (+4) / → 210 (−16) | **0.046** / 0.024 | **shifts**: the filled page (four orders, page 1 of 2) is taller than four placeholder rows. It adds pagination and, on a phone, taller rows; the parts were not measured separately |
| Order (`OrderView order={null}`) | the status, the lines, totals and addresses | 785 → 814 (**+29**) / 620 → 621 | — | 0.003 | **shifts** a little (which element grows was not measured separately) |
| Addresses (`AddressesView addresses={null}`) | three cards, two with a default badge | 358×522 → 358×522 / 1088×170 → 1088×170 | → 146 (**−376**) / → 126 (−44) | 0 / **0.171** | ✅ filled, **shifts** empty |
| Address edit and new (`AddressFormPlaceholder`) | the form, empty and inert | 888 → 888 / 732 → 732 | — | 0 | ✅ |
| Wishlist (`WishlistView wishlist={null}`) | four product rows | 808 → 836 (**+28**) / 481 → 481 | → 162 (**−646**) / → 162 (**−319**) | 0 / **0.281** (desktop 0.042) | **shifts** empty, a little filled |
| Profile (`ProfileView customer={null}`) | the fields, values as bars | 704 → 704 / 370 → 370 | — | 0 | ✅ |
| Newsletter (`NewsletterSwitch subscribed={false} waiting`) | the switch, off, disabled | 20 → 20 | (on or off: same box) | 0 (the 0.051 measured is the footer's) | ✅ box; **misleads**: "off" is a claim, not a placeholder |
| Downloads (`DownloadsView downloads={null}`) | three rows | 237 → 191 (**−46**, three rows) | → 210 (−27) | 0.018 / 0.011 | **shifts** |
| Order number in the trail (`Suspense fallback={<Placeholder chars={15} />}`) | a 15-ch bar in the last crumb | — | — | — | not measured / **look** |

Timing: 0 or 261–284 ms warm at desktop width, 279–312 ms on the mobile profile, on the instant fixture origin. On staging each also waits for its customer read.

### 3.6 Other pages and CMS blocks

| Placeholder | Box: placeholder → content | Verdict |
|---|---|---|
| Contact details: `Hole fallback={null}` (`contact/contact-details.tsx`) | 0 → 320×138 | **shifts**: +170 px on a phone (the footer); beside the form on desktop (0) |
| CMS page content (home, `/e2e-cms`) | inline in the shell since #334; no boundary | ✅ nothing to show |
| Video block before its code: `frame` (`blocks/Video/lazy.tsx`) | the server's own markup (view) | ✅ |
| FAQ block's interactive part: `fallback={null}` | renders the server's markup until then | ✅ (not a visible hole) |
| Category CMS block | read with the category (D-123), so it is inside the frame | see the frame (3.2), and #553 |

### 3.7 Counts

- **Placeholders audited: 39 placeholder states, one per table row.** A row is a placeholder in one situation: the search frame has two rows (results, and no results) because its verdict differs between them, and the category chips row covers `TopCategoryLinks` and `BrowseCategories`, which draw the same chips. The tables have 42 rows. Three are not placeholders a visitor sees, so they are not counted: the announcement bar (in the shell), the CMS page content (inline, no boundary) and the category CMS block (inside the category frame, counted there).
  - Fully right: 12. Measured: the mobile menu trigger, the category grid, the search frame, the gallery, the variant price, the options, the account overview, the address form and the profile (9). By construction, not measured: the rails (only their cold timing was recorded), the Video block's frame and the FAQ block (3).
  - Right box, **look** only: 7. These are the desktop menu, the toolbar count, the filter prices, the card prices, the buy box's stock line, the spec values and the cart page.
  - Wrong box (**shifts**): 16.
  - **Missing:** 1 (the cart count).
  - Right box but **misleads:** 1 (the newsletter switch).
  - Not measured: 2. These are the order number in the trail (a 15-ch bar, so **look** applies, but its box was not compared) and the cart's reorder notice (no placeholder; not run, although `/cart?reorder=partial` would show it on the fixture origin).
  - The product's content block has no boundary and no placeholder: `product-view.tsx` renders it inline inside the product view (#334, D-112), so it arrives with the product section.
- **Boundaries in the code:** 64 `Suspense` and `Hole` elements in the shop's `app/`, `components/` and `blocks/`. The unit test `tests/unit/hole-fallbacks.test.ts` lists them and requires each to be a paired view, one of seven shaped placeholders, or `null`.

## 4. What the owner named, by evidence

1. **"The cart icon" placeholder is missing.**
   - What is drawn: the bag is in the shell, and the count's pill is the same size but `invisible` (`CartBadge count={null}`, "so nothing shifts").
   - Nothing moves, but for 3.55–4.00 s on the mobile profile there is no sign that a count is coming. Then a pill appears, "0" for an empty cart (the Shell boards draw "0").
   - Fix: a badge placeholder, a `muted` pill in the badge's own box (section 6.1, primitive 7).
2. **"The navigation's items are unrounded boxes".**
   - What is drawn: the five entries are ghost-button cells, each with `Placeholder chars={7}`. That is a bar exactly `1em` (13 px, the `sm` button's type) tall and 7 ch wide, with `radius-sm` (2 px), identical five times.
   - The box is exact (895 × 32 → 895 × 32), so this is the primitive's look.
   - Fix: text-line bars with round ends and varied widths (rules 2 and 6).
3. **"Text should have text-shaped placeholders".**
   - Every unknown text uses the same primitive, so a heading becomes a block the size of its font: 32 px (on a 38 px line) on phones and 44 px (on a 48 px line) from `md` up, on both the category and the product name.
   - Fix: the text line's bar is thinner than the line, about the type's x-height to cap height, with round ends. Headings and figures get the same treatment (primitives 1 to 3).

## 5. #553 and #554

### 5.1 What #553's option 1 would retire

Option 1 (the category frame and the product section outside `<Suspense>`, with `instant = false` on those two routes) takes these out of every full load:

- `CategoryFramePlaceholder` (3.2), and with it the frame's own +414 / +621 px shift for a category with a block;
- `ProductViewPlaceholder` (3.3), and its +147 to +442 px shifts.

Both stay in the code for a client navigation whose prefetch has not answered. #553 measured that such a navigation keeps the current page on screen, so in practice they are rarely seen. Neither the header's menu placeholders nor the grid, stock and account holes change with option 1. If the owner keeps option 2 instead, the frame placeholder cannot reserve the category block, nor a product's options: knowing either means awaiting the cached read outside the boundary, which is what option 1 does. So under option 2 those shifts stay, and only the look improves (section 6.4).

### 5.2 The account pages (#554)

| Page | States it has | What the placeholder shows now | Measured | Proposed |
|---|---|---|---|---|
| Overview | orders: none or up to three; addresses: none, or the defaults; subscribed or not | the filled layout | filled ✅ | **C**: the empty "no orders yet" and "no address" lines drawn in the box of one row or card. One row for orders, the cards as now |
| Orders | empty; one page; several pages (pagination) | four rows | filled +132 / +56, empty +4 / −16 | **A + C**: the hint gives the row count (up to 10). The empty state is drawn in the box of one row plus its call to action. The placeholder row is drawn at the real row's height at each width, and pagination is reserved when the hint says there is more than one page |
| Order | one order | the order's layout | +29 / +1 | **view**: find the 29 px in step 3 and give the placeholder that element's box |
| Addresses | none; one or more (defaults first) | three cards | filled ✅, empty −376 / −44 | **A + C**: hinted card count. The empty state drawn as one address card's box holding the "Add an address" action |
| Address edit and new | the form | the form | ✅ | unchanged |
| Wishlist | none; items | four rows | filled +28 / 0, empty −646 / −319 | **A + C**: hinted row count. The empty state drawn in one row's box |
| Downloads | none; rows | three rows | −46, empty −27 | **A + C**, as orders |
| Newsletter | subscribed or not | the switch, off and disabled | box ✅, but "off" is a claim | **B**: the switch's track and thumb as a placeholder (neither on nor off), its label as text |
| Profile | one | the fields | ✅ | unchanged |

The options, as #554 lists them:

- **A. A hint of the state the browser last saw.** This is D-123's `sf_cart_lines`, for the account. The browser writes one small cookie of counts after a page shows, for example orders 4, addresses 3, wishlist 0, downloads 3. The server reads it on a full load, and the browser reads it on a client navigation, as `readCartLinesHint` does.
  - It is the customer's own counts in their own browser. It never enters a cached function (rule 1), is written only for a signed-in customer (D-181: no cookie for an anonymous visitor), and is bound to that customer: it carries a key the server makes, an HMAC of the session's customer under a server secret (never the customer's ID or a plain hash of it, which, being a small integer, could be reversed). The server renders the key into the account page's hole markup, the browser writes it with the counts, and a hint whose key is not the session's is ignored. A session can end with no sign-out (it expires, D-128, or Magento revokes the token), so clearing it at sign-out alone would show one customer's counts to the next on a shared browser. It is also cleared at every sign-in and sign-out.
  - A stale hint shows the wrong count, as the cart's does.
  - **What it can and cannot reach.** Each account page's placeholder is a `Hole` fallback prerendered in the static shell, for example `<Hole fallback={<WishlistView wishlist={null} … />}>`, so no cookie reaches it. A hint is readable only inside the request-time hole. A full load is therefore the cart's two steps: the shell's placeholder with no hint, then the hinted placeholder, then the content. Section 3.4 measured that pattern on the cart at +468 / +526 px and CLS up to 0.145. A draws the right count on a client navigation, and in the second step of a full load, never at a full load's first paint.
- **B. A placeholder neutral to both states:** one "loading" region. The owner rejected this for the shop (D-123: "one big blured box is not same as content"). It is used here only for the newsletter switch, where the two states share one box.
- **C. A layout where the empty and filled states share their frame.** The empty state is drawn in the box of the first item. With A, the placeholder is exact for a count it has seen; without A, it is exact for an empty list or one item, and only items after the first may push what is below. This is a design change on the Account boards (section 7.2).
- **D. Keep the previous view during navigation.** This is already how a prefetched navigation into a cached page behaves (#553 (c) and (d)). An account page is request-time, so a click shows its placeholder until the customer's read answers. Keeping the old page for the whole read would make the menu feel unresponsive for 0.3–1 s on staging. Not proposed.

**Recommended for the lists: C in the shell, A after it, and the cart's minimum height.**
- The shell's fallback draws option C's one-item box: one item, or the empty state in that same box.
- The hinted step (A) then draws the customer's count, and so does a client navigation.
- The list region keeps the first-viewport minimum height proposed for the cart and search (the `svh` calc, #570), so a step from one item to the hinted count, or from either to the content, happens below the fold.

B for the newsletter switch, the rest unchanged. Without the minimum height, A + C still shifts on a full load whenever the hinted count differs from one. Without A, every list with more than one item grows below its first item on each visit, including client navigations.

## 6. Proposal: one skeleton system

### 6.1 The primitives

Every primitive uses existing tokens:

- **Fill:** `muted`.
- **Motion:** the design system's pulse, `nl-pulse` (opacity to 0.55 over 1.6 s, `ease-standard`), starting after a 300 ms delay (D-113; in the code already, not yet in the design system).
- **Reduced motion:** no pulse; the fill stands still.
- **Accessibility:** every shape is `aria-hidden`. The region that waits carries `aria-busy`, never a shape.

| # | Primitive | Box (what layout sees) | Painted shape | Radius | Pulse | Replaces |
|---|---|---|---|---|---|---|
| 1 | **Text line** (`lines`, `width`) | one line of the element's own type, `1lh` tall; `lines` full lines, the last `width` | a bar `0.6em` tall, centred in the line (about x-height to cap height) | **round ends** (9999px, the switch's and swatches' radius) | yes | `Placeholder` in body text, links, labels, menu entries, crumbs |
| 2 | **Heading** | one line of the heading's type (`1lh` of `text-2xl`, `text-3xl`, …), one line by default (a long name grows below it); two lines would make long names exact but one-line names, common at 44 px, 38–48 px too tall | the same `0.6em` bar of the heading's size: about 19 px in a 38 px line, 26 px in a 48 px line | round ends | yes | the category and product name blocks |
| 3 | **Figure** (prices, counts, dates, order numbers) | one line of `.figure` type, `width` in characters (tabular figures, so `ch` is exact) | `0.6em` bar | round ends | yes | price, total, count, date and number bars |
| 4 | **Image** (`ratio`) | the content's own ratio box (4:5 cards and gallery, the cart line's thumbnail) | the box filled `muted`, as the design system's image slot | the content's own (0 in the hairline grid) | **no**: the LCP slot is static (spec 03) | image slots (unchanged) |
| 5 | **Button**: label known | the real `Button`, disabled | the button itself | the button's | no | unchanged (buy box, Apply) |
| 5′ | **Button**: label unknown | the button's size (28/32/36/44 px tall: icon-sm, sm, default and icon, lg) | a `muted` box of that size, no label | `radius-md` (3 px), the button's | yes | the order row's action, a card's unknown action |
| 6 | **Icon**: icon unknown | the icon's size (12/16/20 px) | a `muted` square | `radius-sm` | yes | rare; a status whose icon depends on data (order status) |
| 7 | **Badge and count** | the badge's own box (cart count 20 × 18 min; status badges) | a `muted` pill or badge | the badge's (9999px for the count, `radius-sm` for a status badge) | yes | **the invisible cart count**; the order status badge; the default-address badge |
| 8 | **Row** (composition) | the row's own layout: optional leading image (4) or icon (6), a title line (1), a meta line (1, `muted-foreground` size), a trailing figure (3) or button (5′) | its parts | its parts | its parts | cart lines, order rows, download rows, wishlist rows, footer link lists, menu entries (a row of one text line) |

**No avatar:** the shop draws none. A form control keeps its own primitive, disabled, as now. A placeholder never draws a disabled field in `input`'s grey fill: the field's box with its label, and a `muted` value line inside it (primitive 1). The disabled cart coupon field is the case that reads as "broken" today.

**Varied widths** (rule 6): repeated items take their widths in order from one sequence, in characters: **9, 7, 11, 6, 8**, then again. The five menu entries become 9, 7, 11, 6 and 8 ch, instead of five times 7. A paragraph's last line is 60 %.

### 6.2 The rules (for spec 00 and the design system's "States")

1. **A placeholder has the loaded content's box.** Every element's box is within ±1 px of the content's where the content's shape is known (D-113). Where only the count is unknown, the placeholder draws a fixed count of the content's own items (D-123), and nothing above or beside the region moves.
2. **Text is text-shaped.** An unknown text is a text-line, heading or figure primitive in the element's own type, never a block of the line's full height. Static text (headings, labels, column titles, button labels) stays real text.
3. **Nothing shifts above the fold.**
   - A slot that may hold content (the delivery note, contact details, active filter chips, a category's block) reserves the content's box whenever the shell knows the content exists, as for the category's block (read with the category in the frame, D-123). The shell never knows the URL: it is prerendered before any request. So the active filter chips cannot be reserved from the URL in the shell's own placeholder, only inside the request-time hole, which is after the shell's grid placeholder has painted.
   - The delivery note, the contact details and the footer's CMS columns are cached `getCmsBlock` reads too, finished at prerender. The footer's and the contact page's start outside their boundary and are awaited inside; the delivery note's is called inside. What keeps them off the first paint is their `Hole`: React writes the completed boundary out of place once the page passes 12.8 KB, and reveals it up to about 300 ms later, the mechanism #553 found. The fallback is `null`, so the reveal opens the box.
   - The fix is to drop the boundary and render them inline in the shell, as #334 did for CMS pages and D-123 for the category's block. The cost is that rule 21's failure handling moves into the read (`settleOr`, null: no block on a failed read, the page keeps its shell), plus their cache tags in the shell (`check:shell-tags`). For the footer, the link resolution after the read (`footerColumns` and `resolveLinks`) would have to be cached with it. The alternative is a placement where their arrival moves nothing.
   - A slot that is empty in the shell renders nothing, and is only placed where its arrival moves nothing in view: the end of the page, beside a column, or a fixed-height row.
4. **No empty claim.** A placeholder never shows a value: no "0", no "off", no empty cart for an unknown cart (D-123: a placeholder never claims an empty cart from a failed summary). D-181's empty-cart placeholder for a visitor with no cookie at all is not a claim from missing data: that visitor has no cart. A count or a toggle that is not known yet is a badge or switch placeholder.
5. **Every placeholder is built from the primitives.** A placeholder's markup (a component passed as a `Hole` or `Suspense` fallback, or a view's `null` branch) has no raw `bg-muted` shape (an empty element filled `muted`) and no `Skeleton` with a height, outside `components/ui/`, the editor included. `bg-muted` stays allowed where it is not a text or control shape: the image slots (also inside a placeholder), the announcement bar, the blocks' backgrounds, the cart line's thumbnail (D-123: content-shaped placeholders everywhere, the editor too; its placeholders already use `Placeholder`). `Skeleton` stays in the design preview only, as spec 07 section 4.1 has it.
6. **Repeated items vary.** Lists take their widths from the sequence in 6.1, so a list never reads as identical boxes.
7. **One announcement per region:** `aria-busy` on the region, every shape `aria-hidden`, as now.

### 6.3 Colour, motion and contrast

- **Colour:** `muted` stays the fill. No new token.
  - In light, `muted` (L 0.955) on `background` (L 0.985) or `card` (L 1) is a quiet step. In dark, `muted` (L 0.255) on `background` (L 0.165) is a clearer one.
  - The owner did not name the colour. A darker fill would be a new token or a reuse of `border`, which is for hairlines, so this proposes neither.
- **Motion:** unchanged from D-113. The pulse starts after 300 ms. Most placeholders measured here are gone within 0–290 ms on a fast connection, and never pulse.
- **Contrast:** the shapes are decorative and hidden from assistive technology. `border`, the hairline token, is below 3:1 by design too.

### 6.4 Each audited placeholder, in primitives

| Placeholder | Composition | Fixes |
|---|---|---|
| Desktop menu entries | 5 × menu entry (row of one text line, widths 9, 7, 11, 6, 8 ch) inside the ghost cells | look |
| Mobile menu trigger | unchanged (the real icon, disabled) | — |
| Cart count | badge placeholder (7) in the pill's box | missing |
| Footer categories | the list is already a cached read (`getNavigation` in `ShopFrame`, ready when the shell is built). It shows a placeholder only because its `Hole` is written out of place, rule 3's cause. So the fix is rule 3's: render the list inline from `getNavigation`, with a failed read handled in the read (`settleOr`). A separate count read would be the same work for less. The same goes for the desktop menu and the mobile trigger. **The catch:** #553 found that writing the header's menus in place breaks `next build` on `shell-failed-menu.test`, because a failed menu read needs the header's `Suspense` to become a request-time hole (rule 21: the failed menu's error box with its retry). Rendering the menus inline therefore changes what a failed menu read shows, from that error box to the fallback `settleOr` gives. That is a behaviour change for the owner, and the test is changed with it. Until then, the placeholder stays and draws rows of text lines (the sequence's widths), with the count difference accepted | the +28 px (one row) |
| Footer CMS columns | rendered inline with the page, with no boundary, so no placeholder at all (rule 3: the read is cached, and its `Hole` is what writes it out of place). This needs `footerColumns` / `resolveLinks` cached with the read, and a failed read as no block. Otherwise the columns go where their arrival moves nothing in view, at the page's very end | the 116 px shift on a phone (content +312 px; +196 px on a desktop, beside, no shift); with #571 |
| Category frame (option 2 only) | trail (text line), name (heading, 1 line), no slot for the CMS block: knowing whether the category has one means awaiting the category read outside the boundary, which is option 1. Under option 2 the block's shift stays, toolbar, facets, grid | +414 / +621 px, look |
| Toolbar count, card prices, filter price labels, spec values, stock line | figure (3) or text line (1) in place | look |
| Active filter chips | the refine route's shell placeholder (`ListingGridPlaceholder` there) **always reserves one chip row** (32 px plus its gap) above the grid: the refine route is reached for a filtered URL in most cases, and the shell cannot tell which. A sort-only refine URL, which has no chips, then shows that band empty, collapsing it below the fold only if it is not in view. The other way is to place the chips where their arrival moves nothing, such as inside the toolbar's row beside the count. Either is a design change for the Category boards | the +52 px against the shell's grid placeholder |
| Search frame and grid | the frame, then 24 cards (D-123). The results region keeps a **minimum height that reaches the bottom of the first viewport**, on the placeholder **and on the loaded results and the no-results state alike**, so the footer stays below the fold whatever the answer's size. It is expressed from parts the shell knows, never measured in script: `min-height: calc(100svh - var(--sf-header-row) - <the frame's offset above the results>)`. It uses `svh`, the small viewport, which does not change as a phone's toolbar collapses and expands, unlike `dvh`. `--sf-header-row` is a **new** variable (nothing defines one today) for the header row's design height, 60 px (`min-h-15`). The announcement bar is left out on purpose: its height is the shop's CMS copy and wraps on phones, so it is not a design value. Leaving it out errs on the safe side, because with a bar the region is taller than needed and the footer stays further below the fold. Where the header row or the toolbar wraps taller than designed, the region likewise ends lower. A minimum equal to the empty state's box would change nothing, because the placeholder (2711 px at desktop width) is already taller. The expected result is that the footer starts below the fold; **not measured**, so step 3 measures it before any CLS figure is claimed. The cost is empty space under a short answer, a design change on the Search boards | CLS 0.07–0.37 (#570; see there for the other options) |
| Category chips (no results, 404) | the chips come from the cached `getNavigation` read (`not-found-view.tsx` awaits it), so rule 3's fix applies: render them inline with the page, with a failed read as no chips (`settleOr`). Unlike the menus, a failed read here needs no error box, so nothing stands in the way. If they stay in a boundary, the placeholder can be the real `Chip`, disabled, with text-line labels, but the real names wrap to 2–3 rows on a phone and placeholder labels do not, so the +40 px would stay and only the look improves | +40 px on phones (inline only), look
| Product view (option 2 only) | gallery image (4), trail, name (heading, one line: a long name grows below it, as the category heading does), SKU, price (figure), description (2 text lines), options (one swatch row, when the shell knows the product is configurable: it does not today, D-123), buy box (5, disabled) | +147 to +442 px, look |
| Delivery note | rendered inline with the product, with no boundary (rule 3: its `getCmsBlock` read is cached), a failed read as no note; otherwise it goes where its arrival moves nothing, such as after the spec table on a phone | the +87 px shift on a phone (content +67 / +47 px) |
| Cart page lines | the hinted rows (8): image (4), title and options (1), figure (3), stepper (5, disabled) | look |
| Cart summary | Subtotal and Total as figures (3); the coupon field as its box and label with a value line, not a grey disabled input; Checkout as the real button, disabled | the "broken" look |
| Empty cart, no hint, and the cart with lines | the cart region keeps a minimum height that reaches the bottom of the first viewport (the same `svh` calc as search, #570), on the shell's one-line fallback, the hinted placeholder and the loaded cart alike. Then the step from one line to the empty cart's box, and from either to the loaded cart, happens below the fold, and the footer stays out of view. The cost is empty space under a short cart. The alternative, the shell's fallback drawing the empty cart's box, is wrong for every returning shopper with lines | +468 / +526 px; CLS 0.145 (desktop, 1 of 5) and 0.072 (mobile profile) |
| Reorder notice | the shell paints `CartPageFallback` (one line and the summary) before any request-time part, and the shell cannot know the notice is coming: it is built before any URL, and a client read of the URL comes after hydration, after first paint. So any notice above the cart moves a painted cart, and the first-viewport minimum height does not help, because the notice sits above the region. Recommended: put it where its arrival moves nothing, as a `Toast` (the design system's, an overlay), or below the summary's Checkout button. Either is a design change on the CartPage boards | the notice's height above the fold |
| Contact details | rendered inline with the page, with no boundary (rule 3: a cached read started outside its boundary), a failed read as no details. The details already sit after the form on a phone (the page's `flex-wrap`), and the +170 px is the footer moving, so no placement alternative helps; inline is the fix | +170 px (phone) |
| Account pages | section 5.2 | #554 |
| Order number crumb | figure (3) | look |

## 7. The exact additions, for the owner or the design chat

### 7.1 The design system artifact

**`README.md`, "Visual foundations":**

- Replace the corners sentence's last part, "Only the switch, radio and colour swatches are round.", with: "Only the switch, radio, colour swatches, the cart count (and its placeholder) and the bars of skeleton text are round."

**`tokens.json`, the `radius` group's `note`:** replace "Round only for the switch, radio and colour swatches." with "Round only for the switch, radio, colour swatches, the cart count (and its placeholder) and the bars of skeleton text." In the `radius-sm` token's `usage`, replace "skeleton bars" with "skeleton shapes other than text (icons, status badges)". After this edit the README and the token notes agree.

**`README.md`, "States":**

- Replace the "Loading" line with:
  > Loading: a skeleton built from the skeleton primitives (Skeleton README): the loaded content's box (each element within 1 px, a fixed count of its items where the count is unknown), text as text-shaped bars in the element's own type, nothing above the fold moving, no value claimed before it is known (no "0", no "off"), repeated items at varied widths. The pulse starts after 300 ms; under reduced motion it stands still. A `Spinner` with a label only for an action the shopper started.

**`components/Skeleton/README.md`:** replace the whole file with:

> # Skeleton
>
> Placeholders for content that has not arrived. Each has the exact box of what it replaces, so nothing shifts when a hole resolves.
>
> - **SkeletonText** (`lines`, `width`): one line of the surrounding type (`1lh`) per line; the bar is `0.6em` tall, centred, with round ends. The last line is `width` wide (characters or %).
> - **SkeletonHeading**: the same in a heading's type; one line by default (a long name grows below it), with `lines` available.
> - **SkeletonFigure** (`width` in characters): prices, counts, dates, numbers, in `.figure` type.
> - **SkeletonImage** (`ratio`): the image slot, `muted`, no pulse (an LCP slot is static).
> - **SkeletonButton** (`size`): a button-sized box at `radius-md`, used only when the button's label is unknown. A known label is the real button, disabled.
> - **SkeletonIcon** (`size`): a `muted` square at `radius-sm`.
> - **SkeletonBadge** (`shape: pill | badge | swatch`): a badge's own box, such as the cart count's pill (20 × 18), a status badge (20 px tall) or a colour swatch (12 × 12, round).
> - **SkeletonRow**: an optional image or icon, a title line, a meta line, and a trailing figure or button: list rows, cart lines, footer links, menu entries.
> - `muted` fill; `nl-pulse` after a 300 ms delay; still under reduced motion.
> - Hidden from assistive tech; the waiting region carries `aria-busy` and announces once.
> - Repeated items take widths 9, 7, 11, 6, 8 ch in turn.
>
> `ProductCardSkeleton` is built from these: image, title, meta line, figure.

**`components/bundle.css`:** replace line 350 (`.nl-skeleton { … }`) with:

```css
.nl-skeleton { background: var(--muted); border-radius: var(--radius-sm); animation: nl-pulse 1.6s var(--ease-standard) 300ms infinite; }
.nl-skeleton--still { animation: none; }

/* Text, heading, figure: an inline block one line of the surrounding type tall. Its width is set
   inline on the line itself (`style="width: 9ch"` or `60%`), capped at the container. */
.nl-sk-line { display: inline-block; vertical-align: top; position: relative; height: 1lh; max-width: 100%; }
.nl-sk-line::before { content: ""; position: absolute; inset-inline: 0; top: 50%; height: 0.6em; transform: translateY(-50%); background: var(--muted); border-radius: 9999px; animation: nl-pulse 1.6s var(--ease-standard) 300ms infinite; }
/* A paragraph (SkeletonText lines={n}, class nl-sk-lines--para): all lines full width but the last. A row's title and meta lines are not a paragraph. */
.nl-sk-lines { display: inline-flex; flex-direction: column; width: 100%; vertical-align: top; }
.nl-sk-lines--para > .nl-sk-line:not(:last-child) { width: 100%; }

/* Badges: the cart count's pill, and a status badge's box (Badge: `min-height: 20px`, 12/16 type, 1 px padding and a 1 px border, 20 px; the cart count is 20 × 18). */
.nl-sk-pill { display: inline-block; vertical-align: middle; min-width: 20px; height: 18px; border-radius: 9999px; background: var(--muted); animation: nl-pulse 1.6s var(--ease-standard) 300ms infinite; }
.nl-sk-swatch { display: inline-block; vertical-align: middle; width: 12px; height: 12px; border-radius: 9999px; box-shadow: none !important; background: var(--muted); animation: nl-pulse 1.6s var(--ease-standard) 300ms infinite; }
.nl-sk-badge { display: inline-block; vertical-align: middle; height: 20px; border-radius: var(--radius-sm); background: var(--muted); animation: nl-pulse 1.6s var(--ease-standard) 300ms infinite; }

/* Button, label unknown: the button's own heights (Button: 36 px, sm 32, lg 44, icon 36, icon-sm 28). */
.nl-sk-btn { display: inline-block; min-height: 36px; border-radius: var(--radius-md); background: var(--muted); animation: nl-pulse 1.6s var(--ease-standard) 300ms infinite; }
.nl-sk-btn--sm { min-height: 32px; }
.nl-sk-btn--lg { min-height: 44px; }
.nl-sk-btn--icon { width: 36px; height: 36px; }
.nl-sk-btn--icon-sm { width: 28px; height: 28px; min-height: 28px; }

/* Icon, unknown: the icon's square (12, 16 or 20 px, set inline). */
.nl-sk-icon { display: inline-block; vertical-align: middle; width: 16px; height: 16px; border-radius: var(--radius-sm); background: var(--muted); animation: nl-pulse 1.6s var(--ease-standard) 300ms infinite; }

/* Image: the content's ratio box, still (an LCP slot is static), square in the hairline grid. */
.nl-sk-img { display: block; width: 100%; aspect-ratio: var(--sk-ratio, 4 / 5); background: var(--muted); }

.nl-sk-row { display: flex; gap: 12px; align-items: flex-start; }
.nl-sk-row > .nl-sk-lines { flex: 1; min-width: 0; }
/* A row's leading image is the content's own thumbnail width, never the row's. */
.nl-sk-row > .nl-sk-img { flex: none; width: var(--sk-thumb, 64px); }
```

What each primitive renders:

| Primitive | Markup (all `aria-hidden="true"`) |
|---|---|
| `SkeletonText` | `span.nl-sk-line` with an inline `width`; with `lines`, those lines inside `span.nl-sk-lines.nl-sk-lines--para`, where **only the last line carries the inline width** and the others take the rule's 100 % (as the code's `Placeholder` does) |
| `SkeletonHeading` | `div` with the heading's own type class (never an `h1`–`h6`: a heading around a bar reads as an empty heading, D-123), holding `SkeletonText` |
| `SkeletonFigure` | `span.figure` holding `span.nl-sk-line` with a `ch` width |
| `SkeletonImage` | `div.nl-sk-img` with `--sk-ratio` (no pulse) |
| `SkeletonButton` | `span.nl-sk-btn` with the size modifier and an inline width |
| `SkeletonIcon` | `span.nl-sk-icon` with the size set inline |
| `SkeletonBadge` | `span.nl-sk-pill` (`shape="pill"`), `span.nl-sk-badge` with an inline width (`shape="badge"`), or `span.nl-sk-swatch` (`shape="swatch"`, 12 × 12) |
| `SkeletonRow` | `div.nl-sk-row`: an optional `SkeletonImage` or `SkeletonIcon`; then `span.nl-sk-lines` (no `--para`) holding a title `SkeletonText` inside an element of the title's own type class and a meta `SkeletonText` inside an element of the meta's type class (`muted-foreground` size), each with its own width from the sequence, so each line's `1lh` is its own type's; then an optional `SkeletonFigure` or `SkeletonButton` |

The reduced-motion rule at line 355 already stops them.

**`components/bundle.js`:**
- Add `SkeletonText`, `SkeletonHeading`, `SkeletonFigure`, `SkeletonImage`, `SkeletonButton`, `SkeletonIcon`, `SkeletonBadge` and `SkeletonRow`, each rendering the classes above with `aria-hidden="true"`, and export them on `window.NorthLoom` beside `Skeleton`.
- Rebuild `ProductCardSkeleton` from the card's own parts (`ProductCard` in `bundle.js`):
  - `SkeletonImage` 4:5;
  - the swatch row: the card's own `ul.nl-swatches` with five `li.nl-swatch`, each holding a `SkeletonBadge shape="swatch"` (12 × 12) in place of the colour span, as `ProductCard` draws them, so the row is the loaded row's box (not five stacked flex items in `.nl-card-body`, nor inline blocks in a 20 px line box);
  - the name: `SkeletonText lines={2}` in its 14/20 type, the last line 60 %, because the name is unclamped and often wraps;
  - the attribute line: `SkeletonText` in `nl-card-attrs` type;
  - the foot: `SkeletonFigure width={7}` for the `Price`, and a `SkeletonBadge` for the `StockBadge`.

  The name has no line clamp (`.nl-card-name`), so there is no tallest card. Two name lines and one attribute line are the common case. A loaded card with a three-line name, or an attribute line that wraps in a narrow column, is taller and grows its grid row, which moves what is below the region (the footer, or the next page's grid row). A card without swatches, attributes or a second name line is shorter, but a card stretches to its row's height, so the row shrinks only when every card in it is shorter. D-123 allows both for a placeholder whose count is unknown, and #570's minimum height keeps it out of view on search. Clamping the name to two lines would make the card exact, but it is a design change for the owner, not proposed here. The stock badge usually sits in the foot's line beside the price, but the foot wraps (`flex-wrap`, gap 6 px), so in the narrowest column (170 px) a sale price with a stock badge can take a second line (+26 px), another case that grows a row below the region. The code's `ProductCardPlaceholder` (name, attribute and price, one line each) follows the same composition in step 3.

This replaces the four bars of 12, 14, 14 and 12 px and the two 20 px foot bars it draws today, which are not the card's own lines.

**`components/index.d.ts`:** add the eight declarations: `SkeletonTextProps { lines?: number; width?: number | string }`, `SkeletonBadgeProps { shape: "pill" | "badge" | "swatch"; width?: number | string }`, and the rest.

**A preview card** on the design system's components page: the eight primitives in light and dark, one row per primitive, and a product card beside its skeleton.

### 7.2 The canvas: a `loading` state on the base components, and new boards to compare it

Most board files are short wrappers that `dc-import` a base component and pin its props. For example, `CartPage-empty` is `CartPage state="empty"` and `NotFound` is `StatusPage kind="notfound"`. The export and the manifest render each board's defaults only (plus `dark/` for boards with a theme prop), so a non-default option on a base component is never rendered or compared. `CartDrawer` shows the pattern that is: its `state` enum lives on `CartDrawer.dc.html`, and `CartDrawer-updating-mobile` is a separate wrapper board that pins `state="updating"`.

**1. A `loading` prop (boolean) on nine base components.** It is a boolean because their existing enums say something else (`Header`: `variant`, `menu`; `Category`: `view`; `Search`: `mode`; `Product`: `variant`; `StatusPage`: `kind`; `CartPage`: `state`; `AccountPages`: `page`), and `Account` and `Footer` have none. Each base component draws:

| Base component | What `loading` draws |
|---|---|
| `Header` | the menu's five entries as text-line rows (widths 9, 7, 11, 6, 8 ch); the cart count as a badge placeholder (the owner's two items) |
| `Footer` | the category column as five text-line rows at the sequence's widths, with the count difference accepted, until the list renders inline (6.4), when it has no loading state; the CMS columns as content (they render with the page, 6.4) |
| `Category` | the toolbar count (figure), card prices (figures), the grid of 24 cards; with `view="refine"`, the reserved chip row (6.4); under #553's option 2 only, the frame too (trail, name heading on one line, toolbar, facets, and no CMS block box, because under option 2 the frame cannot know whether the category has one, so the block's shift stays) |
| `Search` | the frame and 24 cards, the results region at least as tall as the rest of the first viewport (#570; in the results and no-results states too) |
| `StatusPage` | the category chips inline, with no loading state (6.4's fix); or, if they stay in a boundary, four chip placeholders (the real `Chip`, disabled, text-line labels) |
| `Product` | the stock line (text line), the buy box disabled, the delivery note as content (rendered with the product), the spec values (figures); under option 2 only, the whole product view (name heading on one line) |
| `CartPage` | the hinted rows; the summary's figures; the coupon field as its box, label and value line; Checkout disabled; the region at least as tall as the rest of the first viewport (#576) |
| `Account` (overview) | the greeting's name (heading), the order rows, the address cards, the newsletter switch placeholder (#554) |
| `AccountPages` | per `page`: orders, downloads and wishlist as hinted rows (one row, or the empty state in that box, in the shell, option C); addresses as hinted cards; order with its figures and lines (item names one text line each; its +29 px is traced in step 3, 5.2); addressform and profile as the fields with label and value line; the newsletter switch placeholder (#554) |

**2. New wrapper boards that pin `loading`,** each with its manifest entry (owner, status, route, regions), so the export renders them and the design tests compare them (section 8, step 5):

| New board | Pins | Width |
|---|---|---|
| `Header-loading`, `Header-loading-mobile` | `Header loading` | 1440, 390 |
| `Footer-loading` | `Footer loading` | 1440 |
| `Category-loading`, `Category-loading-mobile` | `Category loading` (default view) | 1440, 390 |
| `Category-refine-loading-mobile` | `Category view="refine" loading` | 390 |
| `Search-loading`, `Search-loading-mobile` | `Search loading` | 1440, 390 |
| `Product-loading`, `Product-loading-mobile` | `Product loading` | 1440, 390 |
| `CartPage-loading`, `CartPage-loading-mobile` | `CartPage loading` | 1440, 390 |
| `Account-loading`, `Account-loading-mobile` | `Account loading` | 1440, 390 |
| `Account-orders-loading`, `Account-order-loading`, `Account-addresses-loading`, `Account-wishlist-loading`, `Account-profile-loading`, `Account-addressform-loading-mobile` | `AccountPages page=… loading` | 1440 (the address form at 390, as its board) |

That is **nine base components edited and 20 new wrapper boards** for the owner to approve. The existing boards are unchanged. `StatusPage` gets a wrapper only if the chips stay in a boundary. #553's option 1 drops no new board: `Category-loading` and `Product-loading` then draw only their holes (grid, count, prices, stock), and lose the whole-frame parts.

## 8. Step 3, once approved (for planning only)

1. **Pull the artifacts** (spec 11 section 8, steps 2 to 4): the design system's version and the canvas's, then the references of the boards with a `loading` state.
2. **The primitives in `components/ui/`:**
   - the eight primitives of 6.1: `Placeholder` (the text line) gains the thin, round bar and the width sequence; add `PlaceholderHeading`, `PlaceholderFigure`, `PlaceholderImage` (the image slot many views already draw, as one primitive), `PlaceholderButton`, `PlaceholderIcon`, `PlaceholderBadge` and `PlaceholderRow`;
   - `Skeleton` stays in the design preview only (spec 07 section 4.1).
3. **Every audited placeholder moved onto them,** by the table in 6.4. A text line drawn on a `muted` surface (the editor preview's bar) takes a fill that shows against it, checked in the design tests.
4. **A spec 00 rule:** a placeholder is built from the primitives (rule 5 above). `check:rules` refuses a **shape**, an element with `bg-muted` and no content of its own (no children or text), and `Skeleton` with a size, in the components the hole inventory (`tests/unit/hole-fallbacks.test.ts`) finds as fallbacks and in elements under an `aria-busy` region, outside `components/ui/` and the design preview. It exempts image slots, an element with an `aspect-*` class, because many fallbacks are the content's own views and draw their image slot that way (`WishlistView`, `order-parts.tsx`, `cart-line.tsx`, `ProductViewPlaceholder`, `ProductCardPlaceholder`). A region's own background with content in it, such as the editor preview's bar, is not a shape and is allowed. It does not refuse `bg-muted` in general: about 24 files use it for image slots, the announcement bar, block backgrounds and the cart line.
5. **The design tests compare the `loading` states:**
   - each new `-loading` wrapper board (7.2) against the page held at its static stage, as `reveal.spec.ts` holds it (`instant()`) or with its scripts removed, as this audit did;
   - the pair page (`placeholders.spec.ts`) keeps comparing boxes.
6. **#570, #571 and #554 are built in the same order,** cart count and menu first: they are on every page.

## 9. Open for the owner

1. Approve the primitives, their look (round-ended bars `0.6em` tall, varied widths) and the seven rules: sections 6.1 and 6.2.
2. Approve the design-system edits (7.1), and the `loading` prop on nine base components with its 20 new wrapper boards (7.2), or have the design chat draw them.
3. For #554: for the lists, C in the shell (one item, or the empty state in its box), A after it (a counts hint written by the browser for signed-in customers, read in the hole and on client navigations), and the first-viewport minimum height; B for the newsletter switch; as section 5.2.
4. Whether `muted` stays the fill (6.3), or the shapes should be darker. That would need a new token.
5. #553's choice decides whether the Category and Product boards draw a whole-frame loading state (option 2) or only their holes (option 1).
