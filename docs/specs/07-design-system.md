# 07 — Design system and UX

Decisions: D-014, D-036 (fonts and language), D-051 (tokens, fonts and primitives as built in P1-10), D-058 (the shop header and its menus, P2-1), D-084 (the approved values, DS-1), D-087 (the wireframe canvas, DS-2), D-092 (the design is the target, matched by tests; spec 11), D-113 (loading placeholders, section 4.1), D-134 (the card-to-product morph and no ticking numbers, sections 1 and 8). Research: `research/08-design-ux.md` (evidence, toolkit, the three directions), `research/11-vercel-shop.md` (section 12).

## 1. Direction: "Spec Sheet"

A precision instrument or technical catalogue: dense, fast, trustworthy. The character comes from typography, a visible grid and data density, all server-rendered or CSS, so it fits the static shell and stays accessible.

- **Layout:** visible hairline grid; tabular spec blocks; compact product cards that show key attributes on the card; a filter sidebar that stays open on desktop; a sticky comparison tray (later).
- **Colour:** cool neutral greys and near-black, plus **one** signal colour, **vermilion**, reserved for calls to action and status (D-084). Selection and focus are ink, not the signal colour. Dark mode is first-class, not an afterthought.
- **Signature interactions:** command-palette search with SKU lookup; filter chips that update instantly; a spec difference view in Compare (later); the product image morphing from card to gallery with a native view transition (section 8). Both the morph and the boards' "numbers that tick when a price or stock value changes" carry a performance risk, and each is built only as the owner approved on 2026-11-22 (spec 11 section 1.1). The morph is built (#261, D-134). **Numbers do not tick:** of the approved alternatives (tabular figures with a short opacity change, or no animation), the shop takes no animation. Prices, quantities and stock counts are already set in tabular figures (the `figure` utility, section 2), so a changed value keeps its width and moves nothing. The opacity change is not built (D-134).

The system is token-based. A different look (the research also describes "Editorial Index" and "Soft Pop") is a token and font swap plus a few component variants.

## 2. Typography

The product ships in English first (D-036). Fonts are set through the token layer, so a locale that needs another script swaps the family without touching components; the Georgian pack (backlog) uses Noto Sans Georgian or FiraGO this way.

| Role | Font | Notes |
|---|---|---|
| Interface and body | Archivo (variable: weight and width axes) | Loaded with `next/font/google` in `app/styles/fonts.ts` (subsets `latin` and `latin-ext`, the `wdth` axis), as `--font-archivo`. Confirmed in P1-10 over Geist, which has no width axis (D-051). |
| Headings | The same family at a narrower width and heavier weight | Gives the condensed, technical feel without a second family. The `heading` utility: `--heading-stretch` and `--heading-weight`. |
| Data: prices, SKUs, spec values, quantities | JetBrains Mono | Only digits and codes are set in the mono face, never running text (the `figure` utility and its sizes: mono, tabular figures, no hyphenation). Tabular figures everywhere numbers align. |
| Per locale | Set in the token layer | A locale whose script the families lack sets `--font-locale-sans` and `--font-locale-mono` (for example under `:lang(ka)`); `font-sans` and `font-mono` use them first. |

Rules: the design must not depend on uppercase styling (some scripts have no capitals). Check every heading size and button label with long strings, as other languages run longer than English.

## 3. Tokens

Defined once as CSS variables in `storefront/app/styles/tokens.css` and exposed to Tailwind 4 through `@theme`. Once DS-5 is done, the token block is generated from the design system's `tokens.json` (`pnpm design:tokens`, spec 11 section 2) and hand edits to it fail `design:tokens --check`; change a value in the artifact. The names are **shadcn/ui's** (section 4), so components added with the shadcn CLI read them unchanged; Tailwind's own palette and type scale are removed, so components can only use these names. The values are DS-1's approved ones (section 3.1, D-084), which DS-3 put in place of P1-10's provisional ones (D-051) without changing a name; `tests/unit/design-tokens.test.ts` checks every value against section 3.1.

- **Colour:** OKLCH, semantic names only: `--background` (the page), `--foreground` (text), `--card` and `--popover` (raised surfaces) with their `-foreground`, `--primary` (**the one signal colour**, for calls to action) and `--primary-foreground`, `--secondary`, `--muted` and `--accent` (quiet fills; shadcn's `accent` is the hover and highlight tint, not the signal colour) with their `-foreground` (`--muted-foreground` is muted text), `--destructive`, `--border`, `--input` (form-control outlines, 3:1), `--ring` (focus), and this project's `--success`, `--warning` and `--overlay` (behind dialogs, sheets and drawers). Each is written once as `light-dark(<light>, <dark>)` and declared on `:root` and on every `[data-theme]` element; Tailwind sees them as `--color-<name>` through `@theme inline` (`bg-background`, `text-muted-foreground`, `border-input`, `bg-success/10`). The scheme is the operating system's, or a forced one under `data-theme="light"` or `data-theme="dark"` on any element (a future theme switch sets it on `<html>`); shadcn's `.dark` class is not used, and the `dark:` variant is redefined to match the same scheme, so the `dark:` tweaks in generated components agree with the tokens. Tailwind's CSS step rewrites `light-dark()` into variables that resolve where a variable is declared, which is why the tokens are re-declared on `[data-theme]` and not mapped through `@theme` copies resolved once at `:root`. Popups (dialog, sheet, drawer, popover, select, tooltip, toast) are portalled into `<body>`, so they take the scheme of `<html>` or the operating system, not of a `data-theme` set on a section around their trigger; a theme switch therefore sets `data-theme` on `<html>`, and a per-section theme would need the portals' `container`. A CMS block's inverse background (#331, D-137) is the one surface in the opposite scheme: `[data-surface="inverse"]` is declared with the tokens and given the other `color-scheme`, so every text pair inside it is the other scheme's tested pair; the `dark:` variant does not follow it, and none of the blocks' own components uses `dark:`. Components never use raw colour values. The token test requires exactly these names, both values of each, and these contrasts in both schemes: foreground and muted foreground on every surface, each `-foreground` on its fill, `primary-foreground` on `primary`, `primary` and the status colours as text, and status text on its own 10 % tint at 4.5:1 (`--destructive` also on its 15 % hover tint); `--input` and `--ring` on the surfaces at 3:1; `--ring` equal to `--foreground`; and `--primary` and `--destructive` apart (OKLab distance at least 0.1, lightness contrast at least 1.25:1).
- **Type scale:** interface `text-xs` to `text-3xl` (12, 14, 16, 20, 24, 32, 44 px, with line heights); body text is `text-sm` (14 px), as in generated components. The data scale is `figure-xs`, `figure-sm`, `figure-lg` and `figure-xl` (12, 14, 20, 32 px, tighter lines, mono, tabular figures), and `figure` sets only the face. They are utilities of their own, not `text-*` sizes, because the `cn()` merger generated components use would read an unknown `text-…` class as a colour and drop the size.
- **Space:** 4-pixel base (Tailwind's `--spacing`). **Radius:** `--radius` 4 px; `rounded-sm` 2 px, `rounded-md` 3 px and `rounded-lg` to `rounded-4xl` 4 px, so generated components stay small-radiused; the look is technical, not soft. **Borders:** 1 px hairlines are a primary layout device. **Shadows and easings:** Tailwind's defaults, as generated components use them, plus `ease-standard`.
- **Motion:** `--duration-fast` (120 ms) and `--duration-slow` (240 ms), also Tailwind's default transition. Under `prefers-reduced-motion: reduce` both are 0, and because generated components write literal durations, every transition and animation is cut to near zero there too. Animations come from `tw-animate-css` and `shadcn/tailwind.css` (the `data-open`, `data-checked`, … variants and the accordion keyframes).
- **Breakpoints:** mobile-first, Tailwind's defaults; container queries for cards and rails.
- **Long text:** `body` breaks long words and hyphenates by the page language; the `wrap-label` utility lets a label break anywhere and shrink inside flex rows.

### 3.1 Approved values (DS-1)

The owner approved the "North Loom" design system on 2026-11-22 (D-084): <https://claude.ai/artifact/3zwEq3x3M5E1gn4BaJ4LRf>. It is the product's default theme and the demo shop's look. DS-3 put these values into `tokens.css` on 2026-11-22. The artifact's README is the brand book (voice, layout, states, iconography) and its components are the visual reference.

| Token | Light | Dark |
|---|---|---|
| `--background` | `oklch(0.985 0.002 255)` | `oklch(0.165 0.008 255)` |
| `--foreground` | `oklch(0.2 0.012 255)` | `oklch(0.955 0.004 255)` |
| `--card` | `oklch(1 0 0)` | `oklch(0.205 0.009 255)` |
| `--card-foreground` | `oklch(0.2 0.012 255)` | `oklch(0.955 0.004 255)` |
| `--popover` | `oklch(1 0 0)` | `oklch(0.205 0.009 255)` |
| `--popover-foreground` | `oklch(0.2 0.012 255)` | `oklch(0.955 0.004 255)` |
| `--primary` | `oklch(0.57 0.19 33)` | `oklch(0.71 0.17 36)` |
| `--primary-foreground` | `oklch(0.99 0.004 35)` | `oklch(0.17 0.03 35)` |
| `--secondary` | `oklch(0.955 0.004 255)` | `oklch(0.255 0.01 255)` |
| `--secondary-foreground` | `oklch(0.2 0.012 255)` | `oklch(0.955 0.004 255)` |
| `--muted` | `oklch(0.955 0.004 255)` | `oklch(0.255 0.01 255)` |
| `--muted-foreground` | `oklch(0.47 0.014 255)` | `oklch(0.74 0.012 255)` |
| `--accent` | `oklch(0.945 0.005 255)` | `oklch(0.275 0.011 255)` |
| `--accent-foreground` | `oklch(0.2 0.012 255)` | `oklch(0.955 0.004 255)` |
| `--destructive` | `oklch(0.48 0.175 8)` | `oklch(0.78 0.12 0)` |
| `--success` | `oklch(0.5 0.1 165)` | `oklch(0.78 0.12 165)` |
| `--warning` | `oklch(0.51 0.105 78)` | `oklch(0.82 0.13 82)` |
| `--border` | `oklch(0.9 0.005 255)` | `oklch(0.29 0.01 255)` |
| `--input` | `oklch(0.6 0.012 255)` | `oklch(0.55 0.012 255)` |
| `--ring` | `oklch(0.2 0.012 255)` | `oklch(0.955 0.004 255)` |
| `--overlay` | `oklch(0.2 0.012 255 / 0.45)` | `oklch(0 0 0 / 0.6)` |

Every pair `tests/unit/design-tokens.test.ts` checks passes with these values in both schemes (computed the same way; the table is in the artifact's README). `--primary` and `--destructive` also stay apart: ΔE (OKLab) 0.12 in both schemes, lightness contrast 1.47:1 in light and 1.30:1 in dark.

Rules that come with the values:

- **Vermilion** (`--primary`) is the one main action per view (Add to cart, Checkout, Place order) and the New and discount badges. Nothing else.
- **Selection is ink:** checked checkboxes and radios, a switch that is on, a pressed chip, the active tab and the current page use `--foreground` as the fill with `--background` on it, never `--primary`.
- **Focus is ink:** `--ring` is a solid 2 px outline with a 2 px offset, never a translucent `ring-ring/50`. In code it is the `focus-ring` utility (`focus-visible:focus-ring`, or `has-[input:focus-visible]:focus-ring` on a wrapper).
- **Errors never borrow the signal colour:** `--destructive` is a darker, bluer crimson in light and a lighter pink in dark; every error carries the `circle-alert` icon and words; a destructive button is a 10 % `--destructive` tint with `--destructive` text, not a solid fill.
- **Status** is text or a 10 % tint behind its own text, always with an icon and a word: `--success` (teal, `circle-check`), `--warning` (amber, `triangle-alert`). Out of stock is an outline badge with `circle-x`, not an error.
- **Unchanged from P1-10:** the type scale, the figure scale, `--heading-stretch` 82 % and `--heading-weight` 700, the 4 px spacing base, `--radius` 4 px, Tailwind's shadows, `--duration-fast` 120 ms, `--duration-slow` 240 ms and `ease-standard`.
- **Wordmark:** with no logo, "North Loom" is set in the heading style (Archivo at `--heading-stretch` and `--heading-weight`, tracking −0.01 em) in `--foreground`. The storefront header shows each shop's own name from Magento (D-058).

## 4. Components

**shadcn/ui on Base UI**, through the shadcn CLI (D-051). `storefront/components.json` (style `base-nova`, Base UI as the library, icons from `lucide`, the CSS file `app/styles/tokens.css`, CSS variables, `rsc` on) is committed, and every primitive is added with `shadcn add <name>` at the pinned CLI version, so later tasks add components the same way. The generated source lands in `components/ui/` and is then **restyled to this project's rules**, and those edits are part of the component from then on:

1. **No inline strings** (check 5): every visible or accessible text a generated component carries becomes a prop filled from the message catalogue by the caller: `DialogContent`'s and `SheetContent`'s `closeLabel` (no close button without it), `DialogFooter`'s `closeLabel`, `Breadcrumb`'s and `Pagination`'s `label`, `PaginationPrevious`'s and `PaginationNext`'s `text` and `label`, `Toaster`'s and `ToastClose`'s labels, `Spinner`'s `label` (decorative without it). A screen-reader text inside an `aria-hidden` element is removed.
2. **No raw colours** (check 5): `bg-black/…` overlays become `bg-overlay`; translucent text such as `text-foreground/60` becomes a token with a tested contrast (`text-muted-foreground`).
3. **Long strings** (section 2): `whitespace-nowrap` and fixed heights on labelled controls become `wrap-label` and `min-h-*`, controls get `max-w-full`, grid containers get `*:min-w-0`, titles that may wrap get a real line height. Tab rows scroll sideways instead, and a Select trigger truncates its value.
4. **Project variants:** Badge has `success` and `warning` (drawn as `nl-badge`, below); titles use the `heading` utility.
5. Run `corepack pnpm format` after `add`, and pin any dependency the CLI added to an exact version.
6. **DS-1's rules (section 3.1),** applied by DS-3 to every primitive and shop component:
   - **Selection is ink:** Checkbox, Radio and Switch fill with `foreground` with `background` on it; a pressed Toggle (a chip) is `bg-foreground text-background`; the active tab of the default Tabs list is filled the same way, and the line list's is underlined in `foreground`; the current page is `PaginationLink`'s `current`, the design system's `nl-page is-current` (an ink outline at weight 600, as the Category and Search boards draw it; #349), and Button's `current` variant (filled in `foreground`) is the same selection for a button; the filter panel's checked option follows. The artifact's previews draw the active tab and the current page with an ink rule or border only; the code follows section 3.1's fill.
   - **Focus:** `focus-visible:focus-ring` in place of generated components' `focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50`. New components use the utility, never `ring-ring/50`.
   - **Vermilion only for the action and the New and discount badges:** Button's and Badge's `default` variants. Their hover mixes 10 % `foreground` into `primary` rather than fading it. The `link` variants are underlined `foreground`, and the header's cart count is ink.
   - **Status in shop components (#240):** the buy box's stock label is a Badge: `success` with `circle-check` (in stock), `warning` with `triangle-alert` (only a few left), `outline` with `circle-x` (sold out). A chosen product option value is filled `bg-foreground text-background`; a colour or image swatch keeps its colour and gets the ink outline. The search page's submit button is `secondary`: vermilion stays for the one main action.
   - **Destructive** buttons and badges are a 10 % `destructive` tint with `destructive` text in both schemes (15 % on hover), with no focus colour of their own. The caller adds the `circle-alert` icon and words. A linked destructive badge darkens to 15 % on hover; a linked success or warning badge underlines instead, since their 15 % misses 4.5:1 in light.

**One button system (#347).** Every button and every link drawn as a button takes its classes from `components/ui/button-variants.ts`: `buttonVariants({ variant, size, className })`, the design system's `nl-btn` with the variants `default` (vermilion), `outline`, `secondary`, `ghost`, `destructive`, `link`, `current` (D-084) and `filter` (the FilterChip: outline at weight 400, start-aligned), and the sizes `sm` 32 px, `default` 36 px, `lg` 44 px, `icon` 36 px, `icon-sm` 28 px, `icon-lg` 44 px, and `xs` and `icon-xs` (24 px) for the editor's dense rows. An icon is 16 px unless it names its own size. The variants are `cva`'s (`variants`, `defaultVariants`, and a compound variant for the padding at the sides, which the `link` variant has none of), as every primitive's are (D-120); the module imports only `cva`, which joins with `clsx` and merges nothing, and no two of its parts set the same property, so its strings need no tailwind-merge: the modules every route loads (the error boundaries, the not-found boundary, `Hole`'s region error) use `buttonVariants()` on their own `<button>` and `<a>`, never `cn()` (section 7). `tests/unit/button-variants.classes.json` holds every variant and size's classes, so a change to the module that changes one is seen. `Button` (`components/ui/button.tsx`) is Base UI's button with those classes and `cn()` for a caller's `className`; it is used where its module is already loaded (the primitives, the drawers, the editor). Elsewhere a shop component puts `buttonVariants()` on a native `<button>`, a link or a Base UI part's `render` element, so a route chunk does not gain Base UI's button hook only for its styles; an override of a part goes through `cn(buttonVariants(…), …)` outside the light modules. No other module defines button classes (spec 00 rule 26 checks it), with one exception, marked `primitive-exception`: `app/global-error.tsx`, the root error boundary, whose chunk is an async script in every page's HTML, imports only its stylesheet and two shell modules that import nothing, so it repeats the resolved classes of the secondary and ghost buttons rather than bring `cva` and `clsx` into that chunk (#375); `tests/unit/global-error.test.tsx` compares them with `buttonVariants()`. The drawers' close button is `SheetCloseButton` (`components/ui/sheet.tsx`), which `SheetContent`'s `closeLabel` also draws.

**Text link (#397).** The boards' `wf-link`, an underlined text action that reads as a word in its line, is `textLinkVariants({ size, className })` (`components/ui/text-link-variants.ts`): underlined 3 px below in the text's own colour, the line 2 px on hover (no board draws a hover; the owner chose this one for every text link on 2026-12-14, #537), the focus ring, half opacity when disabled, a pointer; size `default` takes the surrounding text's size, `sm` is the boards' 13 px. The links that draw `wf-link` use it, on a link, a native `<button>`, a span with the button role or a disclosure's `<summary>`: the account views' links and inline actions (Reorder, an address's Delete, the check-email page's "send the link again"), the menu drawer's account links and sign-out, the full cart line's Remove and "change options", the product page's "Contact us" in its not-available-online note, the cart drawer's "View cart", the empty cart's "Sign in", the listing's "Clear all" and the filter panel's "Show N more", the product blocks' "View all" and the link list's box links (#537). The downloadable product's sample link is a different look (muted, `foreground` on hover) and says so beside it. Not yet on it: the mega menu's promotion link and the Promo block's link, which the Header board draws as `wf-link` but which keep their own classes with a 2 px offset (#600). It is its own `cva`, not a Button variant: Button's base is a box (`inline-flex`, a minimum height, a 1 px edge, `radius-md`), weight 500 and centred text, none of which the text link has, and a variant cannot take a base's part away without tailwind-merge. Button's `link` variant (`nl-btn--link`) stays the button drawn as a link, with the button's box and weight. The module imports only `cva`, so the menu drawer every shop route loads uses it; `tests/unit/text-link-variants.test.ts` holds its classes.

**Variants are `cva`'s (D-120).** Every primitive in `components/ui/` with variants defines them with `cva` (class-variance-authority), as shadcn does: `variants`, `defaultVariants` and `compoundVariants`, never a hand-written lookup. A primitive whose classes a light module or a plain element uses keeps them in a `*-variants.ts` module that imports only `cva` (`button-variants.ts`, `badge-variants.ts`, `text-link-variants.ts`), with no two parts setting one property, so they join without tailwind-merge; the component file adds `cn()` for a caller's `className`.

**Badge (#349).** `badgeVariants({ variant })` (`components/ui/badge-variants.ts`) is the design system's `nl-badge`: 12 px medium text on a 16 px line in a box at least 20 px tall, a 1 px edge, `radius-sm`, 6 px at the sides, an icon 12 px. The variants: `default` (vermilion, the New and discount badges), `secondary`, `outline` (an `input` edge, the Tag and sold out), and `destructive`, `success` and `warning` (a 10 % tint of the colour over `background`, the colour as text; when linked, the destructive one darkens to 15 % on hover and the other two underline). `Badge` (`badge.tsx`) is the component, with a `render` prop for a linked badge; the buy box's stock label puts `badgeVariants()` on its own `<span>`, so its chunk does not gain Base UI's render hook.

**Pagination (#349).** `components/ui/pagination.tsx` is the design system's Pagination, markup only (no hook, no Base UI part), so a server component renders it and the page links work without the bundle: `Pagination` (the landmark, its `label` from the catalogue), `PaginationContent` (one wrapping row, 4 px apart), `PaginationItem`, `PaginationLink` (`nl-page`: a 32 px figure, a transparent 1 px edge, `accent` on hover; `current` outlines it in ink at weight 600 and sets `aria-current="page"`; the caller gives the `aria-label`), `PaginationPrevious` and `PaginationNext` (the small ghost button; with no `href` or `render` the design system's disabled link, an element with the link role and `aria-disabled` and no `href`, so it is not focusable) and `PaginationEllipsis` (`nl-page-gap`, its own list item hidden from assistive technology, its glyph from the catalogue). Each link takes the Link wrapper as `render`; the listing's pagination is these parts with `ListingLink`.

**Dialog (#349).** Every dialog is `components/ui/dialog.tsx`. `DialogContent`'s `layout` is `default` (a card over the overlay) or `full-screen` (the whole screen on `background` with no overlay: the product's full-screen gallery); both fade by opacity at `duration-slow`.

**Disclosure (#349).** One disclosure, `components/ui/disclosure.tsx`: a native `<details>` and `<summary>`, markup only, so it opens without the bundle (the sort control, the filter panel's facets and their "Show N more", the FAQ's frame before its accordion loads, the cart drawer's discount code). `Disclosure`'s `closed` is `native` (the browser's own closed state, findable by find-in-page) or `hidden` (nothing rendered while closed); `DisclosureTrigger`'s `look` is `plain`, `native` (the browser's marker), `button` (the small ghost button, `accent` while open) or `row` (the menu drawer's 48 px row); `DisclosureIcon` turns `over` (180°) or `down` (from pointing to the end) while its own disclosure is open; `DisclosureState` shows text only while open or only while closed. The open-state styles select the disclosure's own summary (`[open]>summary`), so a disclosure inside another follows its own state. A disclosure that is client code anyway and must expose `aria-expanded` (the menu drawer's category rows) puts `disclosureTriggerVariants({ look: "row" })` on its own `<button aria-expanded>` with `DisclosureIcon`, which turns for `aria-expanded="true"` too. The interactive FAQ is the Accordion primitive. The search palette keeps its own combobox (`role="combobox"` and `listbox`, `aria-activedescendant`, the arrow keys): Base UI's Combobox would add about 29 KB of JavaScript (gzip) to the header every route loads (#349, D-120).

**Form controls and forms (#348, D-121).** Every form control is a primitive of `components/ui/`, its looks `cva` variants there:
- `Input`: `default` is the design system's `nl-input` (36 px, 16 px text below `md`, a 2 px `destructive` edge when `aria-invalid`); `bare` is the search palette's line; size `sm` (32 px) is for the editor.
- `Label`: `field` is `nl-label`; `choice` is `nl-check`, the label a checkbox or radio sits in, which names it; size `sm`.
- `Field` with `FieldLabel`, `FieldDescription` and `FieldError`: `nl-field`, 6 px apart. The error is 12 px `destructive` at weight 500, after a `circle-alert` icon.
- `Checkbox` and `RadioGroupItem`: built as the design system's `nl-check`: the browser's own input, visually hidden in the browser's text style, then its drawn box or dot (`nl-check-box`, `nl-radio-dot`), filled by the input's `:checked` and ringed by its `:focus-visible`. They work before hydration and load no script; radios are grouped by their `name`. Each sits in a `Label variant="choice"`, which names it and makes the drawn box toggle it (the box is `aria-hidden` and outside the input, so a `Label htmlFor` beside it would not); the tick is `invisible` until checked, so forced colours do not show it on an unchecked box.
- `NativeSelect`: `nl-select-native`, the browser's `<select>`, used where the options are text (it works before hydration and opens the phone's picker). `Select` is for options that need more than text.
- The quantity field and the `nl-stepper`: native inputs and buttons with `number-field-variants.ts`'s classes (it imports only `cva`). `NumberField` (Base UI's) uses the same classes and is kept for the design preview; the shop doesn't use it, which saves about 8 KB on the product and cart routes.
- `Toggle`: `toggleVariants` in `toggle-variants.ts` (it imports only `cva`). `default` and `outline` are the Chip; `option` and `swatch` are the buy box's option values, read from `aria-pressed` and `data-state`.

A form sent to a Server Action is built from shadcn's Field (spec 00 section 3.1, D-121): each field a `Field` with `data-invalid`, its control `aria-invalid` and described by its `FieldError`, whose text comes from the message catalogue; the browser checks with rules from the actions' shared limits, Zod runs only on the server, and the action's refusals show on the field or as the form's notice. A form with two or more fields is React Hook Form (`useServerForm`, each field a `Controller`); a form with one field (the coupon, the reset link) is `useFieldForm`, with no form library. Controls that are not a sent form (the buy box's options and steppers) use the primitives with React state. The account routes whose forms have two or more fields may load 290 KB of JavaScript, because of React Hook Form (spec 11 section 5.7).


The CLI calls `pnpm` from `PATH`, which on this machine is the Homebrew 11.x; run it with a `pnpm` shim that calls `corepack pnpm` first on `PATH` (the command is in `CLAUDE.md`). Generated components import `cn` from the `cn` package (shadcn's class merger); `lib/utils.ts` re-exports it for registry items that import `@/lib/utils`. Add a library only when a component needs it; start without `cmdk`, Motion and carousel libraries and add each only if the native approach falls short.

The primitives map to the registry as follows: Button (`button`, also the icon button: `size="icon"` and an `aria-label`), Input and Field (`input`, `field`, `label`), Select (`select`), Checkbox (`checkbox`), Radio (`radio-group`), Switch (`switch`), Badge and Tag (`badge`, Tag is `variant="outline"`), Chip (`toggle` for a pressed filter option; an applied, removable filter is an outline Button with a close icon and a label), Tooltip (`tooltip`, supplementary only: Base UI does not show it on touch devices), Dialog (`dialog`), Drawer (`sheet` from a side, `drawer` from the bottom), Popover (`popover`), Tabs (`tabs`), Accordion (`accordion`), Disclosure (the project's own, `components/ui/disclosure.tsx`), Toast (`toast`, Base UI's; `Toaster` around the app and `toast.add()`), Skeleton (`skeleton`), Spinner (`spinner`), Breadcrumbs (`breadcrumb`), Pagination (`pagination`), `separator`, and the header's MegaMenu (`navigation-menu`, D-058). Link is the intent-prefetch wrapper of P1-9 (`components/ui/link.tsx`, spec 02); `BreadcrumbLink` renders an `<a>` until P1-9 passes the Link wrapper through its `render` prop; `PaginationLink`, `PaginationPrevious` and `PaginationNext` take the Link wrapper as `render` (the listing's `ListingLink`).

The **design-system preview** (`app/[store]/(shop)/x-design/`) renders every primitive in both schemes side by side, with short English labels and long German ones (`specimen.ts`, preview text only, never shown to shoppers). The proxy serves it at `/design-preview` only with `DESIGN_PREVIEW=1` on a local deployment (spec 02, spec 09 section 5).

| Group | Components |
|---|---|
| Primitives | Button, IconButton, Link (the intent-prefetch wrapper), Text link, Input, Select, Checkbox, Radio, Switch, Badge, Tag/Chip, Tooltip, Dialog, Drawer (Sheet), Popover, Tabs, Accordion, Toast, Skeleton, Spinner, Breadcrumbs, Pagination |
| Commerce | ProductCard, ProductRail, Price, StockBadge, SwatchPicker, OptionPicker, QuantityStepper, AddToCartButton, SpecTable, Gallery, FilterPanel, FilterChip, SortSelect, CartLine, CartDrawer, CartSummary, CouponField, AddressForm, CourierOption, PaymentMethod, OrderSummary, OrderStatus |
| Shell | Header, MegaMenu, MobileNav, SearchOverlay / command palette, AnnouncementBar, Footer, ConsentBanner |
| CMS blocks | The block views in `storefront/blocks/` (spec 04) |

**The Shell as built to the canvas (DS-6, #248; spec 11).** The header (`components/header/`) and footer (`components/footer/`) follow the Shell boards to the pixel within spec 11's tolerance: the page frame's gutter (32 px, 16 px on phones) in a 1440 px frame, a 60 px header row with a hairline, the shop's name as the wordmark (`components/shell/wordmark.tsx`: the heading face at 20 px on 24, -0.01 em), the design system's ghost buttons (`buttonVariants({ variant: "ghost" })`: `radius-md`, a transparent 1 px edge, `accent` on hover; the icon buttons' icons 20 px), the search box from `lg` (an outline field with the key cap) and an icon below, the account link from `lg`, and the cart's count always shown beside the bag, "0" for an empty cart (its placeholder in the static shell is a `muted` pill of the same size, D-192). The mega menu (`navigation-menu`) opens one panel across the header's width directly under it, the menu's four columns ("All {category}", then each child with its children in `muted-foreground`), over a flat `--overlay` scrim that dims only the page below the header (the panel and scrim render into the shop frame's header layer); both fade by opacity at `duration-slow` and `ease-standard`. The menu drawer (a Sheet from the start edge, 88 % wide up to 360 px) has the wordmark and its close button in its top row, one 48 px row per top category at weight 600 with a chevron (a category with children opens its links in place: "All {category}", then each child, a child with children is itself a link, followed by its own children; the board leaves such a child out and the drawer links it anyway: decided 2026-11-23, usability over the board, because otherwise phones cannot reach pages like `/women/clothing`; #271, D-097). The board's foot (Sign in, Create account, Find a guest order) is not shown until P5-2 (#54) and P6-9 build those pages. The Sheet, Dialog and Drawer overlays have no blur, and the Sheet and Dialog move at `duration-slow` and `ease-standard`. The announcement bar, the footer's link columns after the first and the mega menu's extra links and promotion are CMS content (P3-9).

Every component with async content draws its own loading state (section 4.1).

### 4.1 Loading placeholders (D-113, D-123, D-192; built by DS-12)

Research and the options compared: `research/loading-skeletons.md`.

- **The view without its data.** A component with a hole is a loader and a view; the hole's fallback is the view given `null` for what the hole waits for, plus what the shell already knows (a count of rows or items, the product type). Only leaves change: text becomes a `Placeholder` (`components/ui/placeholder.tsx`: an inline block one line of the element's own type tall, `1lh`, and a number of characters wide, `ch`, `aria-hidden`; its painted bar is `0.6em` tall with round ends, centred in the line, so it reads as text, D-192); an image keeps its ratio box with the muted fill; a control renders itself, disabled; repeated items render the known count. Margins, paddings, gaps, borders, grid tracks and static labels are the view's own. So the placeholder matches the content exactly where its shape is known; the width of a bar inside a line is an estimate when the text is unknown, which moves nothing.
- **No grey box** (D-123, the owner, superseding D-113's general loader): where the content's count is not known before Magento answers, the placeholder is still drawn in the content's own layout with a fixed number of its items (a page of 24 placeholder cards, a frame with its trail, toolbar and filter panel, one rail, the cart's lines or the empty cart's box); only that number may differ, which moves what is below and nothing above or beside. `LoadingRegion` (`components/ui/loading-region.tsx`: a reserved region, the still muted fill, a labelled Spinner, one `role="status"`) stays a primitive for a region whose shape is not known at all; no hole uses it.
- **Visitor state:** a fallback may read the browser's own state on a client navigation: the cart page draws as many placeholder lines as the cart has lines (`lineCount` in the cart summary beside `itemCount`, Magento's `itemsV2(pageSize: 1) { total_count }`; the drawer's cart first), or the empty cart's box when it has none. A full page load knows nothing and draws one line. No cookie is read for a placeholder.
- **Motion:** the design system's pulse (`nl-pulse`: opacity to 0.55 over 1.6 s, `ease-standard`), starting after 300 ms so a fast hole never flickers. `LoadingRegion`'s spinner (the primitive stays; no hole uses it, D-123) appears after the same 300 ms, its region and fill from the first paint. Nothing moves under reduced motion. The image slot never pulses (spec 03 section 1).
- **Accessibility:** `aria-busy="true"` on the loading region drawn with placeholders, the shapes `aria-hidden`; a `LoadingRegion` announces once, through its Spinner's `role="status"`, and so carries no `aria-busy` and sits in no busy element (screen readers may hold back what changes inside one, and the region is replaced, never un-busied).
- **The footer waits** (D-189, the owner, #570, #576): where a page's placeholder cannot have the content's height on a full load, the footer keeps its box but is not painted while that placeholder is on the page, and appears with the content, so the content's arrival moves nothing a shopper sees. Two placeholders say so with `data-footer-waits`: the search's (`SearchFramePlaceholder`, and the page of cards in `/search/x-query/…`, `ListingGridPlaceholder footerWaits`, and the no-results chips while the menu is read, `BrowseCategories categories={null}`), whose answer is unknown and often far shorter than a page, and the cart's (`CartPagePlaceholder`, `EmptyCartPlaceholder`), whose static shell cannot know the visitor's cart. One rule in `app/styles/tokens.css` does it (`:root:has(main [data-footer-waits])`); no other placeholder hides the footer.
- **Unknown counts:** a list whose length the shell does not know draws a fixed number of placeholder items, named beside the view: the menu's entries (`MENU_PLACEHOLDERS`, 5), the footer's category column (`FOOTER_CATEGORY_PLACEHOLDERS`, 5), the 404 page's and no-results search's chips (`TOP_CATEGORY_PLACEHOLDERS`, 4), a page of results (`LISTING_PAGE_SIZE`, 24), unknown facets (3 of 4 options). Each item is the content's item with its text a `Placeholder` (D-123), its width taken in turn from 9, 7, 11, 6 and 8 characters (`placeholderWidth`, D-192), so a list never reads as identical boxes.
- **The cart count** (D-192): until the browser has read the cart, the header's count is a `muted` pill in the count's own box (`CartBadge` with `count` null), never an invisible one and never "0".
- **The product card** keeps its earlier bars (`Placeholder` with `block`: the type's full `1em` size with `radius-sm` corners), in `ProductCardPlaceholder` and in a card's price while the store config is unknown (`TilePrice`): the owner kept the grid's placeholder as it was (#580).
- **Checked by** spec 11 section 5.3's loading check (the pair check and the reveal check). **Built by DS-12 (#339):** `Placeholder` (`lines` for a paragraph; its painted bar `0.6em` with round ends since D-192, the type's `1em` with `block`, centred in the `1lh` line box), `LoadingRegion` and `Skeleton` with the delayed pulse (`animate-placeholder` in `tokens.css`, off under reduced motion), `Skeleton` now only in the design preview. The shop's placeholders:
  - the product's price (`ProductPriceView` without prices: a grouped product's "From" known, a range two figures wide);
  - the spec table (`ProductDetailsView`);
  - the gallery before its chunk (`GalleryView` `pending`);
  - the grid's store-config hole (`ProductGridView` without `money`: the cards without images, their prices' figures placeholders);
  - the menu and its phone button (`MegaMenu`, `MobileNav` with `categories` null);
  - the category links of the footer, the 404 page and no-results search;
  - the account overview;
  - the cart's lines and the empty cart (`CartPageFallback`);
  - a page of results (`ListingGridPlaceholder`);
  - the search frame (`SearchFramePlaceholder`, with `ListingToolbarPlaceholder` and `FilterPanelPlaceholder`). A category's frame and a product's page have no placeholder: they are written in place in the static shell, and a URL not built in advance waits for its render (#553, D-193);
  - the filter panel (`FilterPanel` without `money`);
  - the rails (`ProductRailsPlaceholder`).
  The editor's workspace and preview draw their header or bar and a page's heading and lines. The search page's prompt is no longer a hole (it waited only for the locale the page has).

### 4.2 The navigation progress line (#553, D-193)

Approved by the owner in words on #553 (2026-12-14), with no board: "lets try ur suggested approach and I will see how it goes".

- **What it is:** a 2 px line along the top edge of the window, in the shop's primary colour (`bg-primary`, the brand colour; the design system's `accent` is the grey hover surface). Nothing else on the page changes.
- **When it shows:** a click on a site link whose page is not ready yet, after 200 ms of waiting, until the new page commits (or 15 s at most: a site path that answers with a file to save leaves the page where it is, and Next.js keeps the link pending for good). A link whose prefetch has answered commits at once and shows nothing; Next.js reports only the last link clicked as pending, so at most one line shows.
- **Motion:** it grows from a tenth to nine tenths of the width over 8 s (`ease-standard`) while it waits. Under reduced motion it appears after the same 200 ms at full width and stands still.
- **Built in** the Link wrapper (`components/ui/link.tsx`): each link reports while `useLinkStatus` says it is pending, and the store's layout draws the one line (`NavigationPendingLine`), at the end of `<body>`. So the line outlives its link: the menu drawer and the cart drawer close on their links' click, and the line stays until the address changes. Its animations are in `tokens.css` (`animate-navigation-pending`, `animate-navigation-pending-static`). `aria-hidden`: it repeats nothing a screen reader needs.
- **Where:** a navigation by a link through the Link wrapper to a site path: categories, products, CMS pages, search, the account area, in the page or in a drawer. Not the listing's filter, sort and page links: they cancel the link's own navigation and go through the listing's router (`ListingLink`), so their feedback is the grid's dimming. Not a navigation the code starts itself (`router.push`, the search box), the browser's back and forward, or a hard navigation (`leave(next)`, a plain anchor), where the browser shows its own.
- **Checked by** `tests/e2e/navigation-pending.spec.ts` (not on a prefetched click; after 200 ms on a held one, for a category and a product, and from a link in the phone's menu drawer and the cart drawer, which close on the click; gone when the page commits; still under reduced motion; gone at the limit after a download) and `tests/unit/navigation-pending.test.tsx`.

## 5. Page templates

Home, category (default and refine), product, search results, cart, checkout (address, delivery, payment), order confirmation, sign-in, register, password reset, account (dashboard, orders, order detail, addresses, profile, saved cards), CMS page, 404, error, maintenance.

The wireframe canvas (section 9.1) draws each of these, and also the wishlist, the guest order lookup, the contact page and the customer e-mails; section 9.1 names the task that builds each.

## 6. UX rules that override style

From Baymard, NN/g and performance studies cited in `research/08-design-ux.md`:

- Conventional header, navigation and checkout. Novelty belongs in transitions between conventional states.
- Variants are visible buttons or swatches, not dropdowns.
- Delivery information (a short configurable note) and the price appear near the buy box. Exact courier prices need the address and are shown in checkout.
- Guest checkout by default; as few fields as possible.
- Filters as chips that can be removed individually; applied filters always visible.
- No scroll-jacking, no auto-rotating carousels, no smooth-scroll library. **The owner's one exception is the BrandStrip** (D-087, #227; spec 04 section 4.4): the shop's brands loop slowly as type, by `transform` only (40 s per copy of its track), and stand still while hovered, while a brand holds keyboard focus, after its visible Pause button (WCAG 2.2.2), while off screen or the tab is hidden, and always under `prefers-reduced-motion`. Product carousels and everything else never move by themselves. The Hero's background video (D-097) is not a carousel: it plays only on wide screens after the page has loaded, with a Pause button, and never under reduced motion.
- Totals show "Updating…" while a cart change is pending; the checkout button is disabled until it settles.
- **Form inputs are at least 16 px below `md`** (owner, 2026-11-23): iOS Safari zooms the page in on focus into a field under 16 px and leaves it zoomed. A board that draws a 14 px field keeps 14 px from `md`; below it the field is 16 px with a 24 px line, its padding adjusted so its box stays the board's (the 404 page's search field, DS-10: 5 px instead of 7 px, still 36 px), and the manifest waives that text style on the phone boards. The base `Input` (`text-base md:text-sm`) already follows it.

## 7. Performance and accessibility budgets

| Metric (p75, mobile, field data) | Budget |
|---|---|
| Largest Contentful Paint | ≤ 2.5 s |
| Interaction to Next Paint | ≤ 200 ms |
| Cumulative Layout Shift | ≤ 0.1 |

- **Lab budgets per page** (D-092): measured on every active board's page by the design tests, from DS-5 on, in a throttled mobile run: Largest Contentful Paint ≤ 2.0 s, Total Blocking Time ≤ 100 ms, no task over 50 ms during a board's interactions, the longest interaction ≤ 100 ms, layout shift ≤ 0.01 on load and during interactions, client JavaScript ≤ 280 KB compressed per route, CSS ≤ 25 KB, and animations only on compositor properties. The values, how they are measured and today's numbers are in spec 11 section 5.7. They win over a board: an element that would break one goes to the owner first (spec 11 section 1, item 5).
- **Shared client modules stay light** (DS-10): a module imported by code every route loads (the error boundaries, `Hole`'s region error, the not-found boundary, the shell) imports nothing it does not need, and calls nothing at module scope that drags in a library. Its imports can land in a chunk group of their own and load on every route a second time. A `cn()` call in `components/shell/status-frame.ts`, imported by the error boundaries, put a second copy of tailwind-merge (10.6 KB) on every route; class constants there are plain strings. The same holds for code two routes share that other pages prefetch (DS-7, D-100): a client module that only one of two listings imports makes their client chunks differ, and a page that prefetches both loads two near-identical chunks; such a component lives in the module both already import.
- **WCAG 2.2 AA** throughout (required for ecommerce under the European Accessibility Act; treated as the standard here regardless of market).
- Text contrast at least 4.5:1; the signal colour is used on large type and surfaces, with a tested contrast pair for text on it.
- Focus is always visible. Drawers and dialogs trap and restore focus. All interactions work by keyboard.
- Status is never conveyed by colour alone (stock, option availability, form errors).
- Touch targets at least 24 × 24 CSS pixels, 44 where space allows.
- Automated accessibility checks (axe) run in the browser tests for every page template.

## 8. View transitions

Built by #261 (D-134), as the owner approved it (spec 11 section 1.1):

- **Only the clicked pair is named.** The card's side is `ImageMorphSource` (`components/listing/image-morph-source.tsx`). Once the shopper points at a card, focuses or touches it, a copy of its image is laid exactly over the original, inside a `<ViewTransition>` with an automatic name and no class. It is mounted in that event, never in a navigation, because React starts a view transition for every navigation that mounts one. The card's link (`product-card-link.tsx`) arms it in the click, with `flushSync`: it then takes the product's name (`imageMorphName(urlKey)`, `image-morph.ts`) and the class `product-image-morph`. The product page's main image renders its `<ViewTransition>` with that name only for that navigation (`useMorphTarget`, `image-morph-context.tsx`; the provider is in the shop layout). No other card, rail card or gallery carries the name, so a product shown twice, or a related card, never takes part.
- **Only when prefetched:** the link arms the card only when the Link wrapper calls `onPrefetchedNavigate` (spec 02 section 7), that is when a successful response for the product page has completed. The copy must also show what the card shows. The gallery joins only if it renders within 100 ms of the click (`IMAGE_MORPH_WINDOW_MS`). Otherwise the navigation is a plain one, and no view transition starts at all.
- **The motion:** 240 ms (`duration-slow`) with `ease-standard`, transform and opacity only. The card's `onShare` gives the group one scaling transform keyframe from its top left corner, in place of the browser's `width`, `height` and `backdrop-filter`. The two images fade by opacity, with their blend mode set rather than animated (`tokens.css`). If the gallery's image has no visible box, every animation ends at once. While the gallery's image is still loading, the card's image stays in front for the whole morph.
- **The handoff (#544, D-190):** the card passes its image's `currentSrc` with the morph, and the gallery's main image shows that picture, already in the browser's cache, until its own (larger) file has loaded, then that file alone. So the box is never empty after the morph; the picture only sharpens. It does so only when the card's image (Magento's `small_image`) is the same file as the gallery's first image (its base image; `sameImageFile`, whatever copy in Magento's image cache each names). An admin can give the two roles to different pictures, and then the gallery shows its own image as before, rather than swap pictures. Without a morph the gallery is unchanged.
- **The page itself never takes part:** `:root { view-transition-name: none }`.
- **Reduced motion:** the click checks it (`mediaMatches("reducedMotion")`), so no view transition starts. The stylesheet also gives the morph no animation.
- **Checked by** the `product-morph` interaction (spec 11 section 5.3) on the Product boards, desktop and phone: by mouse and by keyboard, prefetched and not.
- Placeholders match the streamed holes exactly where their shape is known (section 4.1), so nothing shifts when a hole resolves.

## 9. Design workflow

1. **Design system artifact** (Claude's Design System type): tokens, type, core components, with the fonts above. Created in a session with the owner.
2. **Design canvas** (Claude's Design type) built on that system: artboards for home, category, product, cart drawer, search, checkout, account. The owner reviews and comments there. Done in DS-2 (section 9.1).
3. **Implementation** builds to the artifacts exactly (D-092, spec 11): the tokens are generated from the design system's `tokens.json`, every board is exported as a committed reference, and each board's tests (pixels per region, element geometry and styles, interactions and motion, axe) must pass. Each roadmap task that builds a screen names its canvas pages and boards (section 9.1, "Who builds each page"). Until DS-5 has built that harness, boards are matched as before, by reading them.
4. Once the storefront has its own component library, `/design-sync` (started by the owner) can keep a design project matched to the code.

Steps 1 and 2 need no running Magento and can happen before or alongside Phase 1.

### 9.1 The wireframe canvas (DS-2)

The owner approved the canvas on 2026-11-22 (D-087): <https://claude.ai/artifact/TbMRV5NTYsLigQaG7kQFdM>. It installs the North Loom design system (section 3.1) and uses its components. Every shop screen is drawn at 1440 and 390 px, and home and product also in dark; the e-mails at 600 px and as a phone shows them. Its canvas pages:

| Page | Artboards |
|---|---|
| Home | The CMS home page: USP bar, hero with a background video, category tiles, brand strip, New in carousel, sale banner, media and text |
| Category | Default view with filters, sort and pagination; refine view; mobile filter drawer; no products match |
| Product | Configurable product (low stock, a sold-out size, the content block area, related products); sold out; a long name; the full-screen gallery and 360° video; bundle, grouped, downloadable, virtual and not available online |
| Cart | Drawer (filled, updating with a line error, empty); cart page (a line needing attention, coupon error, empty) |
| Search and errors | Command palette, results, no results; 404, error with a failed region, shop unavailable |
| Checkout | The three steps, order placement states, confirmation; step states (saved addresses, separate billing, sign-in, a cart with only services, delivery loading, card form loading and failed, declined, payment confirmed after a reload, the mobile summary) |
| Account | Sign in or register, overview; orders and order detail with tracking; addresses and the address form; profile and password; saved cards; wishlist; empty states; forgot password, new password, check your email; guest order lookup |
| Content pages | A CMS page (rich text, size guide, FAQ) and contact |
| E-mails | Order confirmation, shipment, refund, welcome, confirm account, password reset, newsletter confirmation (600 px and phone) |
| Shell | Header with the announcement bar, footer, mega menu, mobile menu drawer (guest and signed in) |
| Templates | The templates the boards are made from, at their default state |

Grey stickies on each page list where the canvas departs from what is built; each departure is an issue (D-087). Since D-092 the canvas is the target, not only a layout reference: spec 11 says how its boards become tests and what tolerance "exact" has.

**Who builds each page.** The roadmap names these pages on each task, after "*Canvas:*" (`ROADMAP.md`, "Screens follow the wireframe canvas"). Screens built before the canvas existed (Phase 2) are brought to it by the issues listed here.

| Page | Built by | Boards pass their tests in (spec 11) |
|---|---|---|
| Home | P3-6 (the blocks), #227 (the BrandStrip block and the Hero's video field), P3-9 (the CMS home page) | DS-11 |
| Category | P2-2 and P2-3; #225 brought the card's attributes (material and fit in the demo, D-091) and colour dots, colour swatches in the filter (#245), the facets as disclosures with "Show N more", one toolbar row, "Facet: value" chips and the mobile drawer's header and footer | DS-7 |
| Product | P2-4, P2-5, P2-12; P3-9 (delivery note and content block area); P5-1 (quantity stepper), P5-7 (wishlist button), P5-8 (adding the other types to the cart). The sold-out board's back-in-stock alert is #226 (not scheduled) | DS-8 (P5-1 and P5-7 enforce the stepper and the wishlist button when they build them) |
| Cart | P5-1, with the drawer that opens on add and its optimistic line (D-087) | P5-1 |
| Search and errors | Search P2-8; 404, error page and a failed region #232; the shop-unavailable page P7-7 | DS-9 (search), DS-10 (404 and error), P7-7 (shop unavailable) |
| Checkout | P6-13 (with the reduced header from #225), P6-5, P6-6, P6-7, P6-9 (its account offer is #226, not scheduled) | The same tasks |
| Account | P5-2, P5-4, P5-7, P6-5, P6-8, P6-9, P6-11 | The same tasks |
| Content pages | P3-6 (the blocks), #222 (CMS pages stored as HTML), P5-9 (contact) | DS-11 (CMS page), P5-9 (contact) |
| E-mails | P6-16 | P6-16 |
| Shell | P2-1; P3-9 (the content of the announcement bar, the footer's link columns and the mega menu's promo slot) | DS-6 (P5-2 enforces the signed-in menu drawer) |
| Templates | No task: the templates behind the other pages' boards | None: exported for reference only |

The board files each task covers are listed on its roadmap line and in `storefront/design/manifest.ts` once DS-5 has made it.

**How a task uses it.** Read `project/canvas.json` (the index: pages, and each board's title and file) and then the boards of the task's pages, with the Artifact tool's `read` action on the canvas link; a board is one `.dc.html` file of markup that uses the design system's components. Take layout, order, states, spacing, type, colour and copy from the board, and data, prices and behaviour from the specs. Where a board and a spec disagree, neither silently wins: the owner decides, and the manifest marks the element waived until then (spec 11 section 1). Once DS-5 has built the harness, the board's tests are the check (`pnpm test:design`), not a comparison by eye; P7-8 runs them for every page.

## 10. Acceptance checks

1. Every page template renders correctly in light and dark mode with long strings at 360, 768 and 1280 px wide.
2. axe reports no serious or critical issues on any template.
3. Tab order and focus handling pass a keyboard-only walkthrough of add-to-cart → cart drawer → checkout.
4. The three field budgets in section 7 hold in a lab run on a throttled mobile profile for home, category and product pages, and the lab budgets of spec 11 section 5.7 hold on every active board's page; field data is checked after launch.
5. No component contains a raw colour value or an inline string.
6. Every active board in `design/manifest.ts` passes its tests (spec 11 section 5) in every `enforced` region, every `expected-fail` region names its issue, and `pnpm design:source --check`, `pnpm design:tokens --check` (both in CI's `static`) and `pnpm design:export --check` (locally, with the Docker browser) pass.
