# 05 — Session, cart and customer account

Decisions: D-007, D-048, D-087, D-111, D-116, D-128, D-132, D-135, D-136, D-138, D-139, D-144, D-146, D-150, D-151, D-165. Research: `research/06-cart-checkout-auth.md` (operations, known Magento bugs, the edge-case checklist in its section 9), `research/10-integration-gaps.md` (G2, G5), `research/11-vercel-shop.md` (section 9), `research/14-magento-headless-modules.md` (sections 3.2, 3.3).

## 1. Principles

1. The browser never calls Magento. Mutations from the browser are Server Actions, or one of the route handlers the specs name (`/editor/enter`, `/editor/api/upload`, `/api/revalidate`; D-054, D-085, D-089, D-097), and the e-mail links that act on a GET (section 3, E-mail links; D-116, D-136); reads are Server Components in Suspense holes, or the Server Actions `loadCartSummary` and `loadAccountSummary` for the header (D-112) and `loadWishlistState` for the product page's wishlist button (D-165). Cart, customer and checkout mutations are Server Actions only, except those e-mail links.
2. The customer token and the cart ID never reach JavaScript. They live in sealed httpOnly cookies.
3. Cart and customer data are never cached and never tagged.
4. Server Components read the session; they never change it. Cookies are written only in Server Actions and route handlers (except `sf_cart_lines`, which the browser writes, section 2).
5. Login, logout and registration end with a hard navigation.
6. Every Server Action is a public endpoint: it validates its arguments with a strict Zod schema, re-reads the session itself, and never trusts a cart ID, order number or customer ID sent by the client when a cookie holds it.

## 2. Cookies

All: `HttpOnly`, `SameSite=Lax`, `Path=/` unless noted, sealed (encrypted and authenticated) with `SESSION_SEAL_SECRET`. `Secure` is set whenever `STOREFRONT_ORIGIN` is https, which is every deployed environment; local development on `http://shop.test:3000` omits it, because browsers reject Secure cookies on a plain-HTTP origin. No cookie is set until it is needed, so anonymous browsing sends no `Set-Cookie`.

Sealing: AES-256-GCM through Web Crypto, with a key derived per cookie name (HKDF) from `SESSION_SEAL_SECRET`, and a `v1.` prefix on the value. `SESSION_SEAL_SECRET_PREVIOUS`, when set, is accepted for reading only, so the secret can be rotated without signing everyone out.

The value is `v1.<base64url IV>.<base64url ciphertext and tag>` (`lib/session/seal.ts`, D-048). The sealed payload is `{ exp, data }`: the expiry (Unix seconds) is inside the authenticated payload and equals the cookie's `Max-Age`, so a value replayed after its `Max-Age`, or kept by a browser that ignores it, does not unseal. The cookie name is both the HKDF `info` and the GCM additional data, so a value copied into another cookie does not unseal. A cookie that does not unseal (malformed, altered, another cookie's, expired, or sealed with neither secret) or whose contents have the wrong shape (a Zod schema per cookie in `cookies.ts`, which drops a key it does not know rather than refusing it, so a cookie written by a newer deployment still reads in an older one during a deploy; D-135) reads as absent; nothing is logged and nothing is cleared by a read. Readers never re-seal (a Server Component cannot set cookies); a cookie moves to the current secret the next time it is written. So **a rotation keeps the old secret in `SESSION_SEAL_SECRET_PREVIOUS` for the longest cookie lifetime** (the customer session length, 30 days: the owner's decision of 2026-11-26, D-116), after which anyone not written since is signed out or loses the cart cookie (the cart itself stays in Magento).

**Presence is only a hint.** The proxy's `has…Cookie` checks see a cookie that no longer unseals (tampered, or sealed with a secret no longer configured) as present until its `Max-Age` ends. The proxy uses presence only to skip work (the `/account` redirect to sign-in, `/checkout` to `/cart` without a cart cookie, and the editor pages' 404 without an editor cookie), never to grant anything; what a page shows comes from the readers. A stale cookie is replaced by the next write, and cleared by the repair actions: on `/account`, which the proxy lets through only with an `sf_session` cookie, a hole that reads no session triggers `repairSession` (section 3, Expiry), which clears it.

`lib/session/` files: `request.ts` (the cookie names and `hasSessionCookie`, `hasCartCookie`, `hasEditorCookie` for the proxy; no `next/headers`), `seal.ts` (pure sealing, no Next.js imports), `cookies.ts` (`read…`, `write…` and `clear…` for each cookie, through `cookies()` from `next/headers`), `context.ts` (`requestStore()` and `browserContext()`, through `headers()`) and `cart-lines.ts` (the browser's read and write of `sf_cart_lines` and its parse, which `cookies.ts` shares). Readers work in Server Components, inside Suspense only: a read outside Suspense makes the shell request-time and fails `next build` (the build fixture `session-outside-suspense`). Writers and clearers (except `cart-lines.ts`'s browser write of `sf_cart_lines`, which is not `HttpOnly`) work only in Server Actions and route handlers. Every other write sets `HttpOnly`, `SameSite=Lax`, the cookie's `Path`, `Secure` when `STOREFRONT_ORIGIN` is https, and `Max-Age`; a clear sets an empty value with the same attributes and `Max-Age=0`, because a deletion without the cookie's `Path` leaves `sf_editor` in place. A write refuses contents of the wrong shape, an expiry that is not in the future, and a sealed value over 3800 characters.

| Cookie | Contents | Lifetime |
|---|---|---|
| `sf_session` | Customer token, its expiry, the customer's numeric ID | Equal to Magento's token lifetime |
| `sf_cart` | Cart ID (masked), owner (`guest` \| `customer`), the store view's code (each store view has its own host, so a cookie never reaches another; a cookie for another store view counts as no cart), when it was written | 30 days from its last write; a cart mutation writes it when the cart is new or another one, and otherwise at most once a day (D-111: every write renders the page again into the action's answer) |
| `sf_cart_lines` | How many lines the cart had when the browser last knew: a plain number, written by the browser (not sealed, not httpOnly), never trusted for anything Magento decides. The cart page's placeholder draws that many lines, or the empty cart for 0 (D-123); the server reads it on a full load, the browser on a client navigation | 30 days from its last write; the browser writes it when the badge's summary (unless it failed) or a cart action gives a new count, never from a Server Action (D-111) |
| `sf_guest_order` | Order number and guest order token, for the confirmation page | 30 minutes |
| `sf_editor` (`Path=/editor`) | CMS editor session (spec 04, section 5): the session token, the store view code and the permission summary | 8 hours |

`lib/session/` is the only code that reads or writes them (rule 2 in spec 00). Holes and route handlers call its functions; they never touch cookies directly.

## 3. Authentication

- Magento customer tokens are JWTs with no refresh token. Lifetime is `webapi/jwtauth/customer_expiration` in minutes (default 60). Set it to the session length, **30 days = 43200 minutes** (the owner, 2026-11-26; D-116), and give `sf_session` the same age: the cookie's `Max-Age` and sealed expiry are the token's own `exp`. The older setting `oauth/access_token_lifetime/customer` has no effect on JWTs. Checked in task P0-7: local `cli/setup` sets 43200 from `CUSTOMER_TOKEN_MINUTES`, and a token from `generateCustomerToken` carries `exp − iat` of exactly 43200 minutes (claims `uid`, `utypid`, `iat`, `exp`; HS256). In 2.4.9 core only the old opaque-token reader (`Integration\Model\OpaqueToken\Reader`) reads the oauth lifetime; the JWT issuer reads only `webapi/jwtauth/customer_expiration`.
- **Login:** `generateCustomerToken` → merge carts and point `sf_cart` at the customer's cart (section 4.3; its `customerCart` read also checks the new token, and a token Magento refuses at once, issued in a revocation's second, is replaced once after 1.5 s; D-128) → write `sf_session` → hard navigation. The Server Action returns `{ ok, next }` and the client calls `location.assign(next)`; a Server Action `redirect()` would be a soft navigation. `next` is accepted only when it begins with `/`, its second character is not `/`, and it contains no backslash and no control characters; `safeNext` in `lib/customer/input.ts` then resolves it against a fixed placeholder origin (`https://storefront.invalid`), requires the origin to stay the same and the resolved path to pass the same checks, and returns that resolved path (so `/a/../b` becomes `/b`); anything else becomes `/account`. It runs after the strict schema, which bounds `next` to 2048 characters.
- **Logout:** `revokeCustomerToken` (this signs the customer out on every device) → delete `sf_session` and `sf_cart` → the action returns `next: "/signed-out"` for the hard navigation. A Server Action cannot set response headers, so `Clear-Site-Data: "cache"` is a static header on the `/signed-out` route (set in `next.config.ts`); that page confirms the sign-out and links home.
- **Expiry:** when Magento answers 401 (a token past its expiry or revoked; 2.4.9 answers both with HTTP 401), the Magento client returns `MagentoUnauthenticated`. In a Server Action: clear the cookies and return a "session expired" result; the client navigates to sign-in. For the cart actions that result is `reason: "expired"`, and the cart store sends the browser to `/sign-in?expired=1&next=<the page>`, which says the visitor was signed out (D-128). In a hole, and also when the hole reads no session although the proxy let the request through (section 2, a cookie that no longer unseals): render the signed-out state and trigger a one-shot `repairSession` action (in `lib/customer/action.ts`) from a client effect.
- **Registration:** `createCustomerV2`, then sign in with the new address and password; if Magento refuses that sign-in (account confirmation is on: `confirmation_status` reads the signed-in customer, so it cannot say this about the account just created), show "check your e-mail" in place of the page's content, with "send the link again" (`resendConfirmationEmail`). `/register` is the sign-in page: the SignIn boards draw sign-in and registration side by side (D-116).
- **Signed-in state:** the header's menu drawer reads the customer's name through the Server Action `loadAccountSummary` when the menu is first pointed at or opened, so no shop page reads the request (D-112, D-116).
- **Password reset:** `requestPasswordResetEmail` (the same answer whether or not an account has the address) → e-mail link → form → `resetPassword`, then sign in with the new password ("Save and sign in"). A token Magento refuses reads as an expired link, with a link to request a new one.
- **Bot protection:** checked inside the Server Action for login, registration, password reset request, the new password, the confirmation e-mail's resend, the contact form (section 7), coupon and place order, with `isHuman(action)` (`lib/platform/bot-check.ts`): Vercel BotID's free basic check (D-111, chosen in P5-1; no account, key or dashboard setting, the deployment's OIDC token). It runs on Vercel only (preview, staging, production) and refuses a request BotID calls a bot or whose check cannot run. Its client half loads only on Vercel and only where a protected form is first used (the coupon field's, an account form's or the contact form's first focus, or its submit), never with the page; one instance per tab (`components/shell/bot-id.ts`). The guest order lookup is also bot-checked. Magento's own reCAPTCHA stays off so there is one check, not two.
- Social login and passkeys are not in the first version. On Open Source they need a custom token-minting module (`exchangeExternalCustomerToken` is Adobe Commerce only).

### E-mail links

Magento builds e-mail links from the store's *link* base URL, which is the storefront domain (spec 08), so they land on the storefront with Magento's paths. Mirror these as thin routes. The ones that act on a GET (confirm e-mail, newsletter confirm and unsubscribe, cancellation confirm) are route handlers that call Magento and then redirect to a normal page; `/customer/account` and every path below it that no other route takes is a route handler that redirects to `/account` without calling Magento; the rest are pages:

| Incoming path | Storefront behaviour |
|---|---|
| `/customer/account/confirm` | Call `confirmEmail` with the link's `email` and `key`, then go to sign-in (`/sign-in?confirmed=1`, also when the account is already active, or `=0` when the link is malformed or Magento refuses the key or cannot answer; sign-in says which) |
| `/customer/account/createPassword` | New-password form; submit with `resetPassword`. The reset e-mail's link carries `email` and `token`, which the form reads in the browser (the page is static, sent with `Referrer-Policy: no-referrer`); the welcome e-mail's link has no e-mail address, so the form asks for it. |
| `/customer/account` and below | Redirect to `/account` |
| `/newsletter/subscriber/confirm/id/<id>/code/<code>/`, `/newsletter/subscriber/unsubscribe/id/<id>/code/<code>/` | Call `confirmNewsletterSubscription` or `unsubscribeNewsletterByCode` (spec 08) with the path's ID and code, read by a strict schema, then go to a static page: `/newsletter/confirmed`, `/newsletter/unsubscribed`, `/newsletter/link-invalid` (Magento refused the link, or the schema did) or `/newsletter/link-failed` (try again later) (D-136) |
| `/sales/guest/view` | Guest order lookup page; when the link carries cancellation parameters, call `confirmCancelOrder` |
| `/shipping/tracking/popup` | Tracking page fed by `shipmentTrackingByHash` (spec 06) |

These paths are code-owned in the proxy and are exempt from case and trailing-slash normalisation (spec 02, section 5). A browser test extracts every link from every transactional e-mail (through the local mail catcher) and requests it: account and newsletter e-mails in Phase 5 (`tests/e2e/magento/email-links.spec.ts`, P5-5), order and shipment e-mails in Phase 6.

## 4. Cart

### 4.1 Reads

- **Cart summary for the header badge:** read by the browser once the page shows, through the Server Action `loadCartSummary` the shop layout hands to the cart provider, so every shop page stays static (D-112); `global-not-found.tsx` (#238) hands the provider a request-memoised promise instead (spec 03, section 2): Magento's `total_quantity` of the cookie's cart, and its number of lines (`itemsV2 { total_count }`, the same request), which the cart page's placeholder draws after a client navigation (D-113, spec 07 section 4.1). No cookie → resolves to empty without calling Magento. A cookie that names no usable cart resolves to empty and `stale`, and the provider calls `repairCart` once.
- **Cart page:** a hole that calls `fetchCart` with the cookie's ID (`readCart`). **Cart drawer:** client state (section 4.2), filled by the actions' answers; it opens on Add to cart (D-087, D-111).
- One cart document shape is used everywhere: lines (with product name, image, options, quantity, row total, stock errors), totals, applied coupons, and the available shipping and payment data once checkout starts.

### 4.2 Mutations

Server Actions in `lib/cart/action.ts`: `addToCart`, `updateLine`, `removeLine`, `applyCoupon`, `removeCoupon`. Each:

1. Validates arguments (strict Zod), reads the session and cart cookie.
2. Creates the cart lazily on first add (`createGuestCart`, or `customerCart` when signed in) and writes `sf_cart`.
3. Calls Magento with the browser context forwarded (`browserContext()` from `lib/session/`; spec 01, section 1.3).
4. Returns the **full cart** plus any user errors. It does not use cache tags, `updateTag` or `refresh`.

Client state (`lib/cart/browser.ts`): the confirmed cart from the server, an optimistic overlay, and a **pending set per line**. While any mutation is in flight, totals read "Updating…" and the checkout button is disabled. Rapid clicks on the same line are coalesced to the last quantity: one request per line at a time, then the last quantity chosen meanwhile. A failed mutation rolls the line back and shows Magento's message inline. Details, and what the cart does not show, in D-111.

### 4.3 Lifecycle rules

| Event | Behaviour |
|---|---|
| First add to cart | Create the cart, set `sf_cart` |
| Login with a guest cart | `mergeCarts(guest → customer)` once, under a Redis lock keyed by customer (`cart-merge:<customer ID>`, expires after 30 s); then `sf_cart` points at the customer cart. A caller that finds the lock held waits for it (up to five tries, 400 ms apart), then merges its own guest cart: a second device's cart is merged too, and a guest cart Magento no longer has (another tab merged it: Magento deactivates a merged guest cart) is skipped quietly; a lock held throughout is logged and the customer cart is used. If Redis is unreachable or the merge fails, sign-in still succeeds with the customer cart and the failure is logged. If the customer cart cannot be read, sign-in still succeeds and the guest cookie stays (with a session it names no cart): `repairCart`, started by the next page's badge read, or the next cart action merges it then. Registration and the new password's sign-in do the same (`takeCartAtSignIn`, D-128). |
| Login without a guest cart | `customerCart` at sign-in, and `sf_cart` points at it, so the badge and the cart page show the customer's cart from the first page (D-128). If Magento cannot answer, sign-in still succeeds, a cart cookie of an earlier session is cleared, and the next cart action finds the cart. |
| Logout | Delete `sf_cart`; the customer's cart stays in Magento |
| A read finds the cart missing or inactive | The hole renders an empty cart and triggers a one-shot `repairCart` action (in `lib/cart/action.ts`) that clears the cookie |
| A mutation finds the cart missing or inactive (for example the reconciler placed the order) | Drop the cookie; for an add, create a new cart and apply the add once; any other mutation answers with an empty cart |
| The cart cookie says `customer` but there is no session cookie (the normal state after the session expired, because the cart cookie is renewed and the session cookie is not) | Treated as no cart; the cookie is cleared by the next action or by `repairCart` |
| Order placed | `sf_cart` is cleared only after `placeOrder` succeeds (spec 06, section 5). Until then the cart cookie stays, so a reload during payment resumes the same cart. |
| Token expired with a customer cart | Session and cart cookies are cleared together: by a cart action, which answers `expired` (the browser goes to sign-in), or by `repairCart` after the badge's read found the token refused (the cart page shows an empty cart meanwhile, never its error) |

Magento's quote-cleanup cron removes abandoned guest carts; the storefront never deletes carts.

### 4.4 Product input

`addToCart` takes one strict input per product type (`addToCartSchema` in `lib/cart/input.ts`, D-144), and one function, `toCartItems`, turns it into Magento's `CartItemInput`s, with a test per type. The wishlist's Add to cart sends the `simple` kind; the wishlist keeps products, not choices, so it does not use `toCartItems` (D-165).

| Kind | Input | `CartItemInput`s |
|---|---|---|
| `simple` (virtual too) | SKU, quantity | one: the SKU and quantity |
| `configurable` | the parent's SKU, the chosen values' uids, quantity | one: the parent's SKU with the uids in `selected_options` (a child's SKU would be added as a plain simple line) |
| `bundle` | the bundle's SKU, 1 to 50 selections (a uid, and a quantity where the shopper sets one), the set's quantity | one: selections without a quantity in `selected_options`, each with one in `entered_options` (its uid and the quantity, which Magento reads as the selection's quantity) |
| `grouped` | 1 to 50 children, each a SKU and a quantity above zero | one per child: its SKU and quantity (Magento has no grouped buy request in `addProductsToCart`) |
| `downloadable` | the SKU, up to 50 link uids, quantity | one: the SKU with the links in `selected_options` (none when links are not bought separately) |

**Custom options (P5-10, D-150).** Every kind but `grouped` takes an optional `custom`: the uids of the values chosen and the text entered for the product's own options (at most 50 of each, a text of 1 to 2,000 characters). `toCartItems` adds them to the one `CartItemInput`, after the type's own uids. Which list an option goes in, read in Magento 2.4.9's `CustomizableOptionDataProvider` (module Quote) and the options' resolvers (module CatalogGraphQl), and checked against local Magento with `E2E-CUSTOM`:

| Option type | Goes in | uid |
|---|---|---|
| Drop-down, radio buttons, checkbox, multiple select | `selected_options`, one uid per chosen value | the value's, base64 of `custom-option/<option id>/<value id>` |
| Text field, text area | `entered_options`: the uid and the text | the option's, base64 of `custom-option/<option id>` |
| Date | `entered_options`: the uid and `YYYY-MM-DD 00:00:00` (Magento's GraphQL date type takes only `Y-m-d H:i:s`; a bare date is refused) | the option's |
| Date and time, time | not offered (D-150): Magento reads a 24-hour time as AM/PM under its default 12-hour time format, so an afternoon time would be stored wrong | |
| File | not offered (D-150): `addProductsToCart` cannot upload a file | |

Magento groups the values by option and checks them: a required option missing or blank is refused ("The product's required option(s) weren't entered…") and adds no line, as is a text longer than its limit or a value of another option; Magento decides whether a uid belongs to the product, and its refusal shows on the form. One gap: two values sent for a single-choice option (only a client bypassing the form can) get Magento's own PHP message, not a sentence of ours. A product with a required option the storefront does not offer is not sold online (spec 03 section 4). The cart line shows Magento's `customizable_options` after the type's own options: a typed option's text, a choice's value labels, a date as Magento formats it.

## 5. Account

Routes under `/account`, all request-time. The proxy redirects to `/sign-in?next=…` when no `sf_session` cookie is present (spec 02, section 5). When the cookie exists but Magento rejects the token, the page's hole renders a sign-in prompt and triggers `repairSession`.

Built by P5-4 (D-132): `/account` (the overview: the newest three orders, the default addresses, the profile and the newsletter switch), `/account/orders` (ten a page, `?page=`), `/account/orders/<number>`, `/account/addresses` with `/account/addresses/new` and `/account/addresses/<id>`, `/account/profile` (the details and the password) and `/account/newsletter`. Each page's static shell is its frame (the trail, the account menu, the heading); what the customer sees is one hole that reads Magento with the session's token (`lib/customer/read.ts`), its placeholder the view's own layout (D-123). The menu is a list from `md` and, on phones, one row that expands (a `<details>`), collapsed by default (D-087). Saved cards (`/account/cards`, P6-8) are in the menu and built by their task; the wishlist (`/account/wishlist`) is built by P5-7 (below).

- **The order's number and the address's ID are the URL's**, never trusted: an order is read with the customer's token (`customer { orders(filter: { number }) }`), so another customer's number finds nothing, and an address is looked up in the customer's own book.
- **Amounts are Magento's** (rule 17): each line's `prices.row_total` and unit `prices.price`, the order's subtotal, shipping, tax, discounts and grand total. An order's status is Magento's label; its badge is drawn from facts Magento gives (every item canceled: canceled; a credit memo: refunded; a shipment: shipped; else open), since GraphQL has no order state.
- **Actions** (`lib/customer/action.ts`, strict schemas, none takes a customer ID): `createAddress`, `updateAddress`, `deleteAddress` (Magento refuses a default address; the page offers Delete only on the others), `saveProfile` (the names; a new e-mail address only with the account's password), `changePassword`, `saveNewsletter` and `reorder`. A session Magento refuses ends (`expired`): both cookies go and the browser goes to `/sign-in?expired=1&next=<page>`. Magento answers a wrong password with the same HTTP 401 as a refused token (local 2.4.9), so the two actions that take a password read the session again to tell them apart (`credentials`). Magento revokes the customer's tokens when the address or the password changes, so the action signs this device in again with the new one, as "Save and sign in" does (D-128's retry included). `reorder` points `sf_cart` at the customer's cart and the browser goes to `/cart` with a hard navigation.
- **The address form is provisional** until P6-5 (spec 06 section 3): React Hook Form (D-121) over Magento's `countries` in the store's locale, its default country and its street line count (one cached read, `config`), the region a list where Magento has one, else a field; the region is optional in the browser, because GraphQL does not say which countries require one, and Magento's refusal is shown.
- **Never in a shared cache:** every account route is a request-time page, which Next.js answers with `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`; a browser test checks each route, as a document and as RSC, for `private` and `no-store` and no `public` or `s-maxage`.
- **Back after signing out** (check 4): a page the browser restores from its back-forward cache loads again (`BackGuard`), so the proxy sends it to sign-in.
- **Not built here:** an order's cancellation (#401), a shipment's progress and a carrier's tracking link (P6-11), and the purchased downloads (#441: Magento's purchased-link download needs its own frontend session, so the list waits for a token-authenticated download endpoint; D-146, spec 03 section 4.1).

| Page | Magento operations |
|---|---|
| Dashboard | `customer` |
| Orders, order detail | `customer { orders }` with items, totals, shipments and tracking; `reorderItems`; `requestGuestOrderCancel` / cancellation where enabled |
| Addresses | `createCustomerAddress`, `updateCustomerAddressV2`, `deleteCustomerAddressV2` (the address form of spec 06) |
| Profile, password | `updateCustomerV2`, `updateCustomerEmail`, `changeCustomerPassword` |
| Saved cards | `customerPaymentTokens`, `deletePaymentToken` (through the payment provider, spec 06) |
| Newsletter | `updateCustomerV2 { is_subscribed }` for a signed-in customer (the code-based confirm and unsubscribe mutations are only for links in e-mails) |
| Wishlist | `customer { wishlists }`, `addProductsToWishlist`, `removeProductsFromWishlist` (the wishlist named `"0"`, the token's own). Guests keep a wishlist in local storage that is merged on sign-in. In the first version (owner, 2026-11-22; built by P5-7, D-165). |

**The wishlist** (P5-7, D-165; the AccountPages boards and the Product boards' heart). Magento Open Source keeps one wishlist per customer, and it holds products, not choices.

- **The heart** (`components/wishlist/wishlist-button.tsx`) sits in the buy box's row after Add to cart, an outline 44 px toggle (`aria-pressed`, "Add to wishlist"; filled when kept). It keeps the page's product as it is: its SKU alone, whatever the buy box has chosen. Once the page has loaded it calls `loadWishlistState`, which answers signed out from the session cookie alone (no Magento call), or the customer's wishlist's SKUs and item IDs (`CustomerWishlistEntries`, those fields alone); the product page reads nothing of the visitor (D-112). The state lives once per page in `WishlistProduct`, which wraps every buy box (a hole's fallback and its content each draw the button), so a page sends one read; until it has answered, or while a customer's wishlist could not be read, the button waits (`aria-disabled`), so a press cannot add a product already kept. Pressed, it calls `addToWishlist({ sku })`, or `removeFromWishlist({ id })` for a kept product; an action answering `signed-out` makes the browser keep or let go of the product instead. A session Magento refuses ends as a cart action's does (`expired`: both cookies go, then sign-in). A refusal is announced (`role="alert"`, visually hidden: the board has no place for it).
- **A guest's wishlist** is up to 50 SKUs in local storage under `sf_wishlist` (`lib/wishlist/browser.ts`), never sent while signed out. Sign-in, registration and the new password's sign-in send it with `mergeGuestWishlist({ skus })` before their hard navigation, waiting at most 3 s; it is emptied once Magento took it (or refused it as a whole, which a retry would not change), and the heart and the wishlist page send what is left. The merge adds only the products not already in the wishlist (Magento would raise the quantity of one added twice) and passes over one Magento no longer sells.
- **The page** `/account/wishlist`: the account frame and the heading in the shell, the list in a hole read with the token (`lib/wishlist/read.ts`): the listing's cards, four across from `md` and two on phones, each with Magento's price and its stock badge, and under it Add to cart (a simple or virtual product in stock with no required custom option: one, through `addToCart`), Choose options (any other product) or View (sold out), and Remove (`removeFromWishlist`, then the page is read again). With none, the empty box with the heart. At most 100 items (Magento's one page).
- **Actions** (`lib/wishlist/action.ts`, strict schemas): `loadWishlistState()`, `addToWishlist({ sku })`, `removeFromWishlist({ id })`, `mergeGuestWishlist({ skus })`. None takes a wishlist or customer ID: the mutations name the token's own wishlist (`"0"`), and Magento refuses an item of another's.

Guest order lookup: `guestOrder` with order number, e-mail and billing last name; the confirmation page uses the short-lived `sf_guest_order` cookie instead.

Not available on Open Source and therefore out of scope: store credit, gift cards, reward points, multiple wishlists, returns (unless a module is added later).

## 6. Acceptance checks

Browser tests against a seeded local Magento:

1. Anonymous browsing of home, category and product pages sets no cookie.
2. Add to cart as a guest, reload: the cart persists; the badge shows the count without a layout shift.
3. Guest cart with two items → sign in to an account that has one item → the cart has three; a second sign-in in another tab does not duplicate lines.
4. Sign out → press Back: no customer data is visible.
5. Expire the token in Magento → the next cart action signs the visitor out cleanly, with no error page.
6. Delete the quote in Magento → the next page load shows an empty cart and the cookie is gone.
7. Click "+" five times quickly: one final quantity, no out-of-order result.
8. Adding more than the available stock shows Magento's message inline and leaves the cart unchanged.
9. A cart action called with an extra, foreign cart ID in its payload is rejected by the strict schema, and no action accepts a cart ID at all: every action operates only on the cookie's cart.
10. Every link in the account and newsletter e-mails opens a working storefront page (order and shipment e-mails are checked in Phase 6).
11. The contact form sends the visitor's message, and Magento's e-mail with it reaches the shop's contact address; the action refuses input its strict schema does not take, with the form's checks bypassed, and a request the bot check refuses (section 7).
12. A product with a required custom option (`E2E-CUSTOM`) is added with its options, which the cart line shows; with the browser's checks bypassed, the action sent without the required option adds nothing (section 4.4).
13. A customer keeps a product with the product page's heart, finds it on the wishlist page and removes it; a guest's heart keeps the product in the browser, and signing in merges it into the account's wishlist (section 5, the wishlist; `tests/e2e/magento/wishlist.spec.ts`, and `fixture-origin/wishlist.spec.ts` with Magento's answers injected).

## 7. Contact form

Built by P5-9 (D-138, D-139; the Contact board). Checked against local Magento 2.4.9 before building: core's GraphQL `contactUs` (`Magento_ContactGraphQl`) works headless.

- **The route** is code-owned: `/contact` (`app/[store]/(shop)/contact/page.tsx`), a reserved first segment in the proxy (spec 02 section 3), fully static: nothing on it reads the request. Not a CMS page with a form block: the form is code (a Server Action, its schema and its bot check), and a block that sends would put an action into every page the editor can build.
- **The page** (the Contact board): the breadcrumb, then the form's column (at most 640 px: the `<h1>`, a line from the message catalogue, the form) beside "Other ways to reach us", a box with the shop's details from the global slot `storefront-contact` (its RichText blocks, through the sanitiser; spec 04 section 4.6). No block, or an empty one, shows no box; a failed read shows nothing, as every global slot. The board's response time ("we answer within [two working days]") is the shop's to say, so it is not in the product's line: a shop writes it in its details. This difference from the board waits for the owner (spec 11 section 1, item 4); the board's test waives the line's text meanwhile.
- **The form** (`components/contact/contact-form.tsx`; D-121): name, e-mail address, an optional phone and the message, React Hook Form over shadcn's Field, the message a `Textarea` primitive (`components/ui/textarea.tsx`, the design system's `nl-input`). The browser's checks come from `lib/contact/limits.ts`: the name 1–255 characters and the address as the account forms', the phone empty or at most 32 characters of digits, spaces and `+ - ( ) .`, the message 1–5000 characters, each trimmed. Sent, the form is emptied and says "Thanks. We received your message." under its button (`role="status"`), and stays for another message. A refusal keeps what was typed.
- **The action** `sendContactMessage` (`lib/contact/action.ts`): a strict schema (`lib/contact/input.ts`) first, then the bot check (`isHuman("sendContactMessage")`, section 3), then `contactUs` with the visitor's browser context. It reads no session and names no customer: the message is the visitor's, signed in or not, and nothing is cached (rule 1). Answers: `ok`; `invalid` with the refused fields; `refused` with Magento's own message, in the store's language (a store whose contact form is off, `contact/contact/enabled`; an address Magento's validator does not take; a mail it could not send: all `graphql-input`); `bot`; `unavailable`.
- **The e-mail** is Magento's: the template `contact_email_email_template` ("Contact Form"), from `contact/email/sender_email_identity` to `contact/email/recipient_email`, with the visitor's address and name as its Reply-To, and the name, address, phone and message, HTML-escaped. Magento sends the visitor nothing. Locally the recipient is Magento's default, `hello@example.com`, and the mail lands in Mailpit.
- **Known limits:** Magento limits nothing about `contactUs`; off Vercel no bot check runs (section 3), so a local or CI deployment's form can be sent by a script. A store with the contact form off still shows the page; the form answers with Magento's refusal. `/contact` is not in the sitemap, which lists Magento's URL space (spec 02 section 9).
- **Tests:** `tests/unit/contact-action.test.ts` (the strict schema with the form's checks bypassed, the bot check, Magento's refusal and outage); `tests/e2e/contact.spec.ts` (the static shell, the route, the browser's checks; both projects); `tests/e2e/fixture-origin/contact.spec.ts` (the sent state and Magento's refusal, its answers injected); `tests/e2e/magento/contact.spec.ts` (the message through local Magento to Mailpit, check 11); the Contact board (spec 11).
