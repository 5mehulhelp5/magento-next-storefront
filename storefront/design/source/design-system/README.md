North Loom is a storefront set like a spec sheet: dense, fast and trustworthy. Its character comes from typography, a visible hairline grid and data set in figures, never from imagery or effects, so it renders on the server and stays accessible. This system is the product's default theme ("Spec Sheet", spec 07) and the look of the demo shop, which sells fashion and apparel under the same name.

The token names here are the storefront's (`storefront/app/styles/tokens.css`, shadcn/ui's names plus `success`, `warning` and `overlay`). A shop that wants another look swaps values and fonts; the names never change.

## Content fundamentals

- Write plainly and specifically. Lead with what the shopper checks: material, fit, measurements, price, stock, delivery. "100 % merino · Regular fit", not "Luxuriously soft".
- Sentence case everywhere: buttons, headings, menu items. Never rely on uppercase styling; some scripts have no capitals.
- Speak to the shopper as "you"; the shop is "we" only in policies and messages.
- Use the catalogue's real words: "Add to cart", "In stock", "Only 3 left", "From $49.00", "Regular price". They come from the message catalogue, never from a component.
- Numbers are data: prices, sizes, SKUs and quantities go in figures (`figure-*`); words around them stay in the interface face.
- No emoji, exclamation marks or urgency copy ("Hurry!"). Stock and delivery facts are stated, not dramatised.
- Every label must survive a language that runs 40 % longer. The previews pair short English with long German labels for that reason.

## Visual foundations

### Colour

- Build every screen from cool neutral greys at hue 255: `background` for the page, `card` for raised surfaces, `popover` for anything that floats, `muted`, `secondary` and `accent` for quiet fills. Text is `foreground`; secondary text is `muted-foreground`, which holds 4.5:1 on every surface.
- **One signal colour, vermilion (`primary`).** Use it for the one main action per view (Add to cart, Checkout, Place order) and for the discount and New badges. Nothing else is vermilion. If two things on a screen are vermilion, one of them is wrong.
- **Selection is ink, not vermilion.** Checked checkboxes and radios, switches that are on, pressed filter chips, the active tab and the current page use `foreground` as the fill with `background` on it. Vermilion stays free for the action, and a selected control never looks like a call to action or an error.
- **Focus is ink too.** `ring` is a solid 2 px outline with a 2 px offset in `foreground`'s value. A vermilion ring on a field would read as an error.
- **Errors never borrow the signal colour.** `destructive` is a crimson, darker and bluer than vermilion in light (hue 8 against 33, lightness 0.48 against 0.57), and a pink, lighter than vermilion in dark. Every error also carries an icon (`circle-alert`) and words; a red border alone is never the message. Destructive buttons are a 10 % tint of `destructive` with `destructive` text, not a solid fill, so they never compete with the solid vermilion call to action.
- Status colours are text or a 10 % tint behind their own text, always with an icon and a word: `success` (a teal green, `circle-check`), `warning` (amber, `triangle-alert`), `destructive` (`circle-alert`). Out of stock is not an error: it is an outline badge with `circle-x`.
- `border` draws the hairline grid and is decorative. A control's edge is `input` (3:1 or better), never `border`.
- Dark mode is first-class: every token has a dark value, chosen for dark, not inverted. Vermilion gets lighter in dark, so text on it becomes near-black (`primary-foreground`).

### Why vermilion

Fashion photography is mostly neutral and skin-toned; a cool grey page lets it carry the colour, and one warm, saturated signal is found at a glance in a dense grid. Vermilion is warm without being pink and reads as "act" in every market the product is sold into. Its risk is that it sits next to error red, which is why `destructive` moved away from it in both hue and lightness, why errors always carry an icon and words, and why focus and selection were taken off the signal colour altogether.

### Contrast

Every pair below is checked the way `tests/unit/design-tokens.test.ts` checks it (OKLCH clipped to sRGB, WCAG 2 relative luminance), and the test will hold these values when DS-3 swaps them in. Text needs 4.5:1; `input` and `ring` need 3:1. Vermilion and crimson are also kept apart from each other: ΔE<sub>OK</sub> 0.121 in light and 0.123 in dark, and the lightness contrast between them is 1.47:1 and 1.30:1.

| Text or mark | On | Needs | Light | Dark |
|---|---|---|---|---|
| `foreground` | `background` | 4.5:1 | 17.34 | 16.90 |
| `foreground` | `card` | 4.5:1 | 18.10 | 15.71 |
| `foreground` | `popover` | 4.5:1 | 18.10 | 15.71 |
| `foreground` | `secondary` | 4.5:1 | 15.88 | 13.83 |
| `foreground` | `muted` | 4.5:1 | 15.88 | 13.83 |
| `foreground` | `accent` | 4.5:1 | 15.41 | 13.00 |
| `muted-foreground` | `background` | 4.5:1 | 6.53 | 8.36 |
| `muted-foreground` | `card` | 4.5:1 | 6.82 | 7.77 |
| `muted-foreground` | `popover` | 4.5:1 | 6.82 | 7.77 |
| `muted-foreground` | `secondary` | 4.5:1 | 5.98 | 6.84 |
| `muted-foreground` | `muted` | 4.5:1 | 5.98 | 6.84 |
| `muted-foreground` | `accent` | 4.5:1 | 5.81 | 6.43 |
| `card-foreground` | `card` | 4.5:1 | 18.10 | 15.71 |
| `popover-foreground` | `popover` | 4.5:1 | 18.10 | 15.71 |
| `secondary-foreground` | `secondary` | 4.5:1 | 15.88 | 13.83 |
| `accent-foreground` | `accent` | 4.5:1 | 15.41 | 13.00 |
| `primary-foreground` | `primary` | 4.5:1 | 4.75 | 6.97 |
| `primary` | `background` | 4.5:1 | 4.68 | 6.99 |
| `primary` | `card` | 4.5:1 | 4.89 | 6.50 |
| `destructive` | `background` | 4.5:1 | 6.91 | 9.12 |
| `destructive` | `card` | 4.5:1 | 7.21 | 8.47 |
| `success` | `background` | 4.5:1 | 5.45 | 10.13 |
| `success` | `card` | 4.5:1 | 5.69 | 9.42 |
| `warning` | `background` | 4.5:1 | 5.59 | 10.93 |
| `warning` | `card` | 4.5:1 | 5.84 | 10.16 |
| `background` | `foreground` | 4.5:1 | 17.34 | 16.90 |
| `input` | `background` | 3:1 | 3.78 | 3.97 |
| `input` | `card` | 3:1 | 3.94 | 3.69 |
| `ring` | `background` | 3:1 | 17.34 | 16.90 |
| `ring` | `card` | 3:1 | 18.10 | 15.71 |
| `success` | `background` 10% tint | 4.5:1 | 4.74 | 8.92 |
| `success` | `card` 10% tint | 4.5:1 | 4.94 | 8.07 |
| `warning` | `background` 10% tint | 4.5:1 | 4.86 | 9.57 |
| `warning` | `card` 10% tint | 4.5:1 | 5.06 | 8.64 |
| `destructive` | `background` 10% tint | 4.5:1 | 5.91 | 8.09 |
| `destructive` | `card` 10% tint | 4.5:1 | 6.15 | 7.33 |

### Typography

- Set the interface and body in **Archivo** (variable, weight and width axes). Body text is `text-sm` (14/20).
- Set headings in the same family, narrower and heavier: the `heading` utility applies `heading-stretch` (82 %) and `heading-weight` (700). Pair it with a `text-*` size (`heading` + `text-2xl` for a product name). No second display family.
- One display step above the scale, `text-display` (64/64) from md and `text-display-sm` (40/44) on phones, for the Hero's title when its words sit in a panel over its photo (the overlay layout). Nothing else uses it, and a page has at most one; every other title stays on `text-3xl` and below.
- Set digits and codes in **JetBrains Mono** with tabular figures: prices, SKUs, sizes, quantities, spec values, counts. Use `figure-xs`, `figure-sm`, `figure-lg` and `figure-xl`; never set running text in the mono face.
- A locale whose script these families lack sets `--font-locale-sans` and `--font-locale-mono`; components do not change.
- Let headings balance (`text-wrap: balance`) and let labels wrap (`wrap-label`); never truncate a product name.

### Wordmark

There is no logo. The name is set as a wordmark in the heading style: Archivo at `heading-stretch` and `heading-weight`, tracking −0.01 em, in `foreground`, on one line. Never recolour it vermilion, outline it or draw a symbol beside it. In the storefront the header shows the shop's own name from Magento's store configuration; "North Loom" is the product's and the demo shop's.

### Layout and the grid

- Hairlines are the primary layout device: product grids share 1 px `border` rules instead of gaps and shadows; spec tables, the filter panel and cart lines are ruled, not boxed.
- Space on a 4 px base (`spacing`); use the steps listed under Spacing. Gutters are `spacing-4` on mobile and `spacing-8` on desktop.
- Show the shopper's data densely: product cards carry key attributes (material, fit) and the stock state on the card. The filter sidebar stays open on desktop.
- Mobile first, Tailwind's breakpoints; container queries for cards and rails.

### Radius, borders and shadows

- Corners are small: `radius-md` (3 px) on buttons, inputs and chips, `radius-sm` (2 px) on badges and checkboxes, `radius` (4 px) on cards and floating panels. Only the switch, radio, colour swatches, the cart count (and its placeholder) and the bars of skeleton text are round.
- Shadows only for what floats: `shadow-md` for popovers and toasts, `shadow-lg` for dialogs and sheets. Everything on the page is ruled, not lifted.

### Motion

- Transitions use `duration-fast` (120 ms) and `ease-standard`; panels and the card-to-gallery view transition use `duration-slow` (240 ms).
- Under `prefers-reduced-motion: reduce` both durations are 0 and every transition and animation is cut to near zero.
- Toasts enter with `duration-slow` (opacity and an 8 px move from their edge) and leave with `duration-fast` (opacity); under reduced motion they appear and go at once.
- No scroll-jacking, no auto-rotating carousels, no smooth-scroll library. Novelty lives in transitions between conventional states.

### States

- Hover: ghost and outline controls take `accent`; the vermilion button shifts 10 % toward `foreground`.
- Disabled: 50 % opacity and `cursor: not-allowed`; never the only cue that something is unavailable (a sold-out size also says so).
- Invalid: a 2 px `destructive` border plus the error line (icon and words) under the field, linked with `aria-describedby`.
- Loading: a skeleton with the exact dimensions of what it replaces, or a `Spinner` with a label for an action the shopper started. Unknown text is `SkeletonText`: one line of the element's own type, with a thin bar (`0.6em`, round ends) centred in it, so it reads as text and never as a block the size of the font. Repeated items take the widths 9, 7, 11, 6 and 8 characters in turn, so a list never reads as identical boxes. An unknown count is `SkeletonCount`, a pill in the count's own box, never "0". The product card's skeleton keeps its bars (`ProductCardSkeleton`). The pulse starts after 300 ms; under reduced motion it stands still.
- Messages: the result of a one-press action, or of a form whose whole result is "done", that the page does not show by itself and that needs no fix, is a toast (Toast README). A field's error stays with the field; a form's error stays inline where the form shows it; page states, messages inside a dialog or the cart drawer, and messages that arrive with a full page load stay inline, except a message about the shopper's own cart that the page cannot show in place without moving what is painted, which is an error toast (Toast README). An error the shopper must act on never vanishes: error toasts stay until closed, and so does a success that is the only confirmation.

### Imagery

Product photography arrives with DS-4. Until then every image is a 4:5 slot (`muted` with a `border` hatch) so layouts are judged on type and data. Images sit flush in the hairline grid, never rounded or shadowed.

## Iconography

- Icons are **Lucide** (the storefront's `lucide-react`), 16 px in controls and 12 px in badges, 2 px stroke, `currentColor`, always `aria-hidden` next to a visible or accessible label.
- An icon-only button has an `aria-label` (`size="icon"`).
- The previews redraw the Lucide shapes the components need (`x`, `check`, `chevron-*`, `circle-alert`, `circle-check`, `circle-x`, `clock`, `info`, `triangle-alert`, `plus`, `minus`, `search`, `shopping-bag`, `heart`, `sliders-horizontal`, `loader-circle`). In code, import them from `lucide-react`.
- No emoji, no decorative icons beside headings.

## Using the components

The components here are reference implementations for design work (`window.NorthLoom`, React 18). The storefront's real primitives are shadcn/ui on Base UI in `storefront/components/ui/`, restyled to these rules; every visible string is a prop filled from the message catalogue. When applying this system to the code (DS-3):

- Swap the values in `tokens.css`; keep every name.
- Restyle the selection controls (checkbox, radio, switch, toggle, tabs, pagination) from `primary` to `foreground` fills.
- Make the focus ring solid `ring` (2 px, 2 px offset) where generated components use `ring-ring/50`.
- Keep destructive buttons as a 10 % tint with `destructive` text, and pair every error with `circle-alert` and words.
