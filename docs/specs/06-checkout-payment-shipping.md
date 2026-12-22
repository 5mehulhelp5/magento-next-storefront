# 06 — Checkout: address form, shipping, payment

Decisions: D-036 (market-neutral checkout: Magento's built-in methods behind payment and shipping adapters, plus one global payment service provider), D-012 (the checkout is built last; its choice of Flitt and Quickshipper is superseded by D-036), D-025, D-037 (analytics in a unscheduled pack), D-042 (Vercel Hobby: no Skew Protection; live payments are a unscheduled pack), D-206 (the order confirmation and guest orders). Research: `research/06-cart-checkout-auth.md`, `research/10-integration-gaps.md` (G7, G8, G16), `research/14-magento-headless-modules.md`.

Shop context: any country, currency and language that Magento's store configuration sets. Nothing in this spec is specific to one shop: a shop's countries, payment methods and carriers come from Magento and from the adapters registered in the build. English only at launch (D-036).

**Which global payment service provider (PSP) is used is not decided.** The candidates are Stripe and Flitt (owner, P6-0, 2026-11-22); the demo shop's built-in methods are bank transfer and cash on delivery, and its shipping methods flat rate and free shipping above an order total. The owner picks the PSP in task P6-0, after task P6-14 checks that its Magento module works headless on Magento 2.4.9 through GraphQL. Every statement below about the PSP module (its GraphQL support, its 3-D Secure flow, wallets, saved cards, webhook paths, whether it pays before or after the order is placed) is **to be verified by P6-14**.

Shop-specific integrations plug into the adapter interfaces of sections 4 and 5. The first such pack, for Georgia (Flitt, Quickshipper, a Georgian address profile), is backlog: `backlog/georgia-integration-pack.md`.

## 1. What Magento provides, and what the storefront adds

Magento's standard GraphQL checkout provides, with no custom module: guest and customer carts, the address, shipping-method and payment-method mutations, `available_shipping_methods` and `available_payment_methods` on the cart, `placeOrder`, checkout agreements, the directory data (countries and regions), the offline payment methods (`checkmo`, `banktransfer`, `cashondelivery`, `purchaseorder`, and `free` for a zero total), the built-in carriers (`flatrate`, `tablerate`, `freeshipping`), shipment tracks on orders, and the stored-card list of the vault (`customerPaymentTokens`, `deletePaymentToken`).

The storefront adds:

- one checkout page and its Server Actions (section 2);
- an address form driven by Magento's directory data (section 3);
- a **shipping adapter interface**, with a built-in adapter for Magento's own carriers (section 4);
- a **payment adapter interface**, with an offline adapter and the global PSP adapter (section 5);
- one order-placement state machine with a lock, shared by every payment adapter (section 5.2);
- `orderByCartId` from `Shubo_HeadlessGraphQl` (spec 08, section 5), so an order whose placement timed out can be found.

A PSP module that lacks something the storefront needs through GraphQL gets a small companion module that calls the module's existing services; the PSP module itself stays untouched. Whether one is needed is recorded by P6-14.

## 2. Checkout flow

Route `/checkout`: one page, three steps that open in order. All state lives on the Magento quote, none in React beyond form drafts, so a reload or a deploy mid-checkout loses nothing. On Hobby nothing pins an open checkout to its deployment (D-042): when a step's Server Action fails because a new deployment does not know it, the page reloads and continues from the quote; only an unsubmitted form draft is lost. A placement action that failed this way never ran, so the state machine (section 5.2) is unchanged and the shopper presses Place order again; for a pay-first adapter the payment stays confirmed and is not taken twice (section 8, case 3). Like every route it has a static shell; the steps render inside a Suspense hole (spec 02, section 2). The page has the reduced header (the shop's name and "Back to cart") and no footer. The proxy sends a visitor without a cart cookie to `/cart`; a cart that turns out empty or dead sends the visitor to `/cart` from the hole, where the Cart boards' empty cart shows and the cart provider repairs the cookie (spec 05 section 4.3). Until an empty state for the checkout is drawn, the checkout draws none of its own.

| Step | Magento calls |
|---|---|
| 1. Contact and address | `setGuestEmailOnCart` (guests), `setShippingAddressesOnCart` (its response selects `available_shipping_methods`), `setBillingAddressOnCart` (same as shipping by default) |
| 2. Delivery | `setShippingMethodsOnCart` |
| 3. Payment | read `available_payment_methods`; the payment adapter's session step, if it has one; `setPaymentMethodOnCart`; `placeOrder` |

- Guest checkout is the default; signing in is offered, never required: the offer opens the sign-in card in step 1, in place of the guest's form, and a sign-in merges the guest cart and loads the checkout again.
- A cart with only virtual or downloadable items has no shipping address and no delivery step: the flow goes from contact and billing address straight to payment.
- Totals always come from Magento (`cart { prices }`), in the cart's currency. The storefront computes no totals.
- **Terms:** `checkoutAgreements` are listed before the pay or place-order button with a required checkbox (section 5.3).
- **Analytics context** (backlog Analytics pack, D-037)**:** at checkout start the storefront calls the tracking module's mutation so Magento stores the visitor's analytics identifiers on the quote (spec 08, section 6). Without it, an order completed on the Magento side after the browser closed (by a PSP webhook or reconciler) reports no purchase. The call is added in backlog task P6-10.
- Cached reference data the checkout needs (countries and regions, checkout agreements, payment adapter configuration from Magento) lives in a `server.ts`, tagged with `tagConfig`: the address form's in `lib/store/server.ts` (section 3), the rest in `lib/settings/server.ts`. `lib/checkout/` itself never caches (rule 3 of spec 00).

## 3. Address form

- **Fields follow Magento's directory data and address configuration** for the store: the allowed countries, each country's regions, whether a region is required, whether the postcode is optional, the number of street lines, and which optional fields (company, VAT number) are shown. The country select lists only the allowed countries and preselects the store's default country; a country with only one allowed value shows no select.
- **Where the settings come from** (checked in P6-5 against local and staging Magento 2.4.9). Core GraphQL gives `countries` (each country's `available_regions`), `storeConfig.countries_with_required_region` (`general/region/state_required`), `storeConfig.optional_zip_countries` (`general/country/optional_zip_countries`), and `customAttributeMetadataV2` for the address attributes `street` (`multiline_count`, `customer/address/street_lines`) and `telephone` (`is_required`, `customer/address/telephone_show`). Core GraphQL doesn't expose whether the company and the VAT number are shown or required: `attributesForm` lists both whatever the setting. `Shubo_HeadlessGraphQl` adds `storeConfig.storefront_address_fields { company vat_id }` (`HIDDEN`, `OPTIONAL`, `REQUIRED`), read from `customer/address/company_show` and `customer/create_account/vat_frontend_visibility` (the VAT number is never required); it is read-only and changes nothing Magento does. It reads the configuration value: a value set without the configuration's backend model (in `env.php`, for example) can differ from the attribute's own `is_visible` and `is_required`, which Magento's backend model keeps in step with the setting. The data is read in one cached document, `getAddressForm(store)` in `lib/store/server.ts` (tagged `tagConfig`).
- **Company and VAT number:** shown and required wherever Magento requires them; an optional one shows in the address book and not in the checkout, as the Checkout boards draw it (the owner, 2026-12-19, #67).
- **Region:** a select when Magento has regions for the country (sent as `region_id`), a free-text field otherwise. Required only where Magento's configuration requires it. Where it is optional the form does not ask for it, and keeps one an address already has: the account's address form board's note, "Germany has no region field" (`Account-addressform-mobile`).
- **Postcode:** required unless the country is in Magento's "postcode optional for" list, whose field then reads "Postcode (optional)".
- **Phone:** required or optional as Magento's address configuration says. The core form checks only length and allowed characters; country-specific formats belong to an address profile in a market pack.
- **Street lines:** as many as Magento takes, in every form (and any more an address already has); line 2 reads "Apartment, suite, etc. (optional)", as the Checkout boards draw it.
- **Layout:** the locality reads city, state, ZIP code for the United States (the Checkout boards) and postcode, city, region for every other country (the account's board): `lib/address/layout.ts`. A market pack's address profile may replace a country's.
- **Validation runs in the Server Action** with a strict Zod schema (rule 13 of spec 00; `lib/address/input.ts`). The schema's shape is fixed; the country-dependent rules (region required and of the country, postcode required, phone required, the country allowed) are checked against the cached directory data after the parse (`lib/address/rules.ts`), by `setCheckoutAddress` and the address book's `createAddress` and `updateAddress`. The form runs the same rules in the browser, a convenience only.
- **Address profiles:** a market pack may supply a profile for one country that replaces that country's field rules (labels, hints, a city list, a phone format). The form, the action and the schema stay the same.
- The same form component is used for the account address book.

## 4. Shipping

- **Rates come from Magento.** `setShippingAddressesOnCart` runs the carriers, and its response selects `available_shipping_methods`. The storefront sets the shipping address when the shopper presses "Continue" with a valid address, then shows the methods. It never computes a rate.
- **The delivery step** (P6-5's Continue opens it; P6-6, D-204): only the methods Magento marks `available`, each with Magento's amount; when the address is set and the quote has no method Magento still offers, Magento's first (its carriers' sort order) is set on the quote, as the Checkout boards draw the step with its first method chosen. A choice is set on the quote at once (`setCheckoutShippingMethod`, which reads the quote and refuses a method Magento does not offer for it), so the summary's shipping and total are always Magento's; with the arrow keys, once the keys rest; "Continue to payment" closes the step, and asks for a choice inline when none is made. While the page reads the methods after step 1, the step shows "Finding delivery options for this address…"; with no method, "No delivery to this address." with step 1's Change above it (section 8, case 6). A cart with only virtual or downloadable items has no delivery step: step 1 is "Contact and billing address" and payment is step 2 (the owner, #67).
- **Built-in carriers first.** The built-in adapter covers `flatrate`, `tablerate` and `freeshipping`: title, carrier title and price from Magento, no extra UI.
- **Payment methods can depend on shipping** (for example cash on delivery limited to some methods). The storefront re-reads `available_payment_methods` after the shipping method changes.
- **Tracking** uses Magento's shipment tracks: core GraphQL returns title, carrier and number per track on `customer { orders { shipments } }` and on the guest order. The order page shows them. The tracking link in Magento's shipment e-mail opens `/shipping/tracking/popup` (spec 05, section 3); core GraphQL has no query for that hash, so `Shubo_HeadlessGraphQl` adds `shipmentTrackingByHash(hash)` returning the same track fields.

### 4.1 Shipping adapter interface

A shipping adapter adds carrier-specific behaviour on top of what Magento returns. Each lives in `lib/checkout/shipping/<adapter id>/` (the interface in `lib/checkout/shipping/types.ts`) and is registered in `lib/checkout/shipping/registry.ts`:

| Part | What it is |
|---|---|
| `manifest.ts` | Plain data with no imports, exported as `manifest`: `id`, the Magento carrier codes it handles (`carrierCodes`), the image hosts it adds to the Content Security Policy (`imageHosts`, for example carrier logos), and the webhook path prefixes it declares (`webhookPrefixes`, section 6). |
| Extra method fields | An optional GraphQL fragment on `AvailableShippingMethod` for fields its companion module adds (for example a logo URL). |
| Method label | An optional server component that renders one method (logo, delivery estimate). Default: Magento's carrier and method titles. |
| Rate timeout | An optional timeout for `setShippingAddressesOnCart` when the carrier prices slowly (for example by geocoding the address). The delivery step shows a pending state while it runs; the checkout routes allow 60 s (spec 09, section 6). |
| Tracking link | An optional function from a track (carrier code and number) to a tracking URL and a delivery status. Without it the order page shows the number only. |

The optional parts are fields of the adapter's object in its `adapter.ts` (`methodFields`, `MethodLabel`, `rateTimeoutMs`, `trackingLink`). A carrier code Magento returns with no registered adapter falls back to the built-in adapter's plain rendering (`shippingAdapterFor`). The built-in adapter (`builtin`) has none of the optional parts and declares no host and no prefix.

## 5. Payment

Every payment method the shopper sees is a method Magento returns in `available_payment_methods`, rendered by the adapter registered for its code. A method Magento returns with no registered adapter is not shown, and an error is logged. Adapters are registered in code in `lib/checkout/payment/`; Magento's configuration decides which of their methods are active for a store.

Payment adapters are of three kinds, by when money moves:

- **No payment step** (offline methods): `setPaymentMethodOnCart` with the code, then `placeOrder`.
- **Pay first:** the shopper pays (an authorisation is held) in the PSP's form, then the order is placed. An order exists only once money is held.
- **Order first:** the order is placed, then the shopper completes the payment (for example a 3-D Secure challenge), and the PSP module updates the order. The order exists before it is paid.

Which kind the global PSP's module is, is to be verified by P6-14.

### 5.1 Payment adapter interface and session rules

Each adapter lives in `lib/checkout/payment/<adapter id>/` (the interface in `lib/checkout/payment/types.ts`) and is registered in `lib/checkout/payment/registry.ts`; `paymentAdapterFor(code)` answers null for a code no adapter handles:

| Part | Runs | What it is |
|---|---|---|
| `manifest.ts` | build and server | Plain data with no imports, exported as `manifest`: `id`; the Magento payment method codes it handles (`methodCodes`); its `kind` (`none`, `pay-first`, `order-first`); the hosts it adds to the Content Security Policy on `/checkout`, per directive (`cspHosts`: `script-src`, `frame-src`, `connect-src`, `img-src`); the callback path prefixes it declares (`callbackPrefixes`, section 6). |
| Session step | server, `operations.ts` | Create or refresh the PSP session or token for a cart. Returns the data the client form needs (never a secret) and the amount and currency it was made for; or the payment state when a session of this cart is already paid. The storefront holds no PSP secret key: sessions are created by Magento, through the PSP module's GraphQL or a companion module. |
| Payment state | server, `operations.ts`, optional | Ask Magento for the PSP's state of the cart's payment: `none`, `unpaid`, `paid`, `blocked`, `unknown`. Used to resume after a reload and by the state machine (section 5.2). |
| Result schema and mapping | server, `adapter.ts` | A strict Zod schema for what the client form reports (rule 13 of spec 00), exported by name so the checkout's placement action (`lib/checkout/action.ts`, P6-7) builds its own schema from the adapters' and `check:rules` can follow it, and a function that maps the parsed result to Magento's `PaymentMethodInput` for `setPaymentMethodOnCart`. Not in an `action.ts`: every export of a `'use server'` file is a Server Action. The registry parses a result with the adapter's schema again before mapping it. |
| After placement | server, optional | For an order-first adapter: what the client must still do after `placeOrder` (for example a challenge), and how a payment that fails after placement is handled. |
| Payment form | client, `'use client'` | A component that mounts the PSP's form or wallet button in the PSP's own frame. Props: the session data, the method code, a disabled flag, and callbacks for a result or an error. It never imports Magento code (rule 12 of spec 00). Card data never touches storefront scripts. |
| Test fixtures | tests | The names of the test-mode credentials in `.env.example` or Magento's test configuration, and the test cards: a success, a 3-D Secure challenge, a decline. Used by the browser tests of sections 8 and 9. |

The first adapters:

1. **Offline** (`offline`: `checkmo`, `banktransfer`, `cashondelivery`, `purchaseorder`, `free`): no session step, no payment state, no callback, no hosts; the only client form is `purchaseorder`'s PO number input, sent as `purchase_order_number` in the payment input (the result schema takes it, at most 32 characters after trimming; the input itself is drawn by the payment step, P6-7, after the Checkout boards). Instructions, as P6-15 read them in the committed `schema.graphql`: core GraphQL exposes the check / money order's "make payable to" and "send check to" on `storeConfig` (`check_money_order_make_check_payable_to`, `check_money_order_send_check_to`), and no bank transfer or cash on delivery instructions anywhere (`AvailablePaymentMethod` has only `code`, `title` and `is_deferred`). So the payment step (P6-7) shows the check / money order's two fields from `storeConfig`; bank transfer and cash on delivery instructions would need a field of our own in `Shubo_HeadlessGraphQl`, and are not shown until one is asked for. The step (P6-7, `components/checkout/payment-step.tsx`) draws each method as the Checkout boards do: Magento's title, the boards' line under bank transfer ("Pay after ordering; we ship once the payment arrives") and cash on delivery ("Pay the courier") from the message catalogue, and the check / money order's two fields in its card under its title; it opens on the quote's method, else Magento's first. The demo's offline methods and its agreement are `Shubo_DemoContent`'s (D-205).
2. **Global PSP**: one adapter for the provider chosen in P6-0. Its session step, payment state, kind, hosts, callback prefixes and test cards are filled in from what P6-14 records.

Session rules, for adapters that have a session step:

1. **Never create a new session while the payment state is `paid`.** Show "Payment confirmed" and go to order placement.
2. The session must match the cart's final totals. Request it when the payment step opens and whenever totals change in this tab (shipping method, coupon). Changes made elsewhere (another tab) are caught twice: the client re-requests the session when the tab regains focus and just before enabling the pay button, and the placement action compares the cart's grand total with the amount the session was made for before calling `placeOrder`.
3. A declined payment keeps the same form retryable. A reload after a decline gets a new session.
4. Switching between methods of the same adapter (card, wallet, saved card) reuses the session when the PSP allows it.

### 5.2 Order placement: one state machine

The placement Server Action is the only code that calls `placeOrder`, for every payment adapter. It records a state per cart in Redis (24 h): `placing`, `placed`, `failed`, `unknown`.

| From | Event | To | What the shopper sees |
|---|---|---|---|
| (none) or `failed` | Shopper presses "Place order" (or a pay-first form reports success); the action takes the Redis lock for this cart (expires after 90 s) | `placing` | Progress indicator |
| `placing` | Magento returns the order | `placed` | Redirect to the confirmation page; for an order-first adapter, its after-placement step first |
| `placing` | Magento returns a definite error (for example an item went out of stock) | `failed` | The error; if the payment state is `paid`, "Your payment is safe; it will be released if the order cannot be completed", and "Place order" is available again |
| `placing` | Timeout (40 s, inside a function allowed 60 s) or transport error | `unknown` | "We are confirming your order" |
| `unknown` | `orderByCartId` answers `PLACED` (polled every few seconds while the page is open, and on every later visit) | `placed` | Redirect to the confirmation page |
| `unknown` | The adapter's payment state reports the session is no longer `paid` (the hold was released) and `orderByCartId` answers `NOT_PLACED` | `failed` | "The order was not completed and your payment was released" |
| `placed` | any | `placed` | Confirmation page |

Rules:

- **`placeOrder` is never retried automatically and is never sent while the outcome of an earlier call is unknown** (rule 16 of spec 00). A new call happens only from `(none)` or `failed`, only on the shopper's action, and only under the lock.
- A second caller that finds the lock held (double click, second tab) does not call Magento; it reads the state and waits for it to settle.
- **A tab whose cart another tab has ordered** shows the same confirmation (the owner, #71 point 6; D-207). The order clears `sf_cart`, so the page keeps the cart it was drawn from as a sealed value (`lib/checkout/tab.ts`, 24 h) and hands it to the two placement actions. When it is no longer the cookie's cart, they send nothing to place and only settle that cart's placement: placed, the page goes to its confirmation; in progress or unknown, it waits; otherwise it reads the visitor's cart again. A customer's cart counts only with that customer's session. `sf_cart` is left alone, and a guest's `sf_guest_order` is written only by the call that finds the order of a lost answer.
- While the state is `unknown`, nothing in the storefront calls `placeOrder`. Either the storefront finds the order, or the Magento side settles it: for a pay-first PSP, its module places the order or releases the hold (through its webhook or a reconciler; which one is to be verified by P6-14).
- The `unknown` → `failed` row needs the adapter's payment state. For an adapter without one (offline methods, or a PSP without such a query), `unknown` resolves only through `orderByCartId`: it becomes `failed` after 30 minutes of `NOT_PLACED` answers while the cart is still active.
- **If Redis is unreachable, order placement is refused** with a "try again in a moment" message, and an alert is raised. Without the lock and the state record the single-placement guarantee cannot be kept.
- Placement, and only placement, ends in a redirect (post/redirect/get): to `/checkout/confirmation/[number]` on success.
- **As built** (P6-7, D-205): `lib/checkout/placement.ts` holds the state machine, `lib/checkout/placement-store.ts` its Redis store; the action `placeCheckoutOrder` is the one caller of `placeOrder`, and `checkoutPlacementStatus` (its only input the page's sealed cart, D-207) is what the page asks every 3 s while an attempt is in progress or unknown, and on a later visit: it settles `unknown` through `orderByCartId` and never sends `placeOrder`. A refusal from `placeOrder` is recorded `failed` only once `orderByCartId` finds no order for the cart (Magento can answer an error after it saved the order). A guest cart whose placement is placing, unknown or placed is not merged at sign-in. A placed order leaves the page with a full load to the confirmation. The checkout page reads the cart's placement before its quote, so a reload during placement, or after a lost answer, shows the placement's note and waits for the order instead of the steps.
- **Order first, payment fails after placement:** Magento has deactivated the cart. Whether the shopper retries payment on the existing order, or the order is cancelled and the cart restored, depends on the PSP module and is to be verified by P6-14. The storefront never places a second order for the same cart to work around it.

### 5.3 Further requirements

- **Agreements before paying:** for a pay-first adapter, acceptance is required before the payment form or wallet button is enabled, and is re-checked in the session action; for the others, before the order is sent: "Place order" stays enabled, as the Checkout boards draw it, and pressing it with an agreement unticked shows "Accept the terms to place the order." under the box and sends nothing (the owner, 2026-12-20, #69 point 1); the placement action refuses it too. Each agreement's checkbox shows Magento's checkbox text, with the agreement's name in it a link to the shop's page of that name, in the same tab: the CMS page whose URL key is the name in lower case with its words joined by hyphens ("Terms and conditions" → `/terms-and-conditions`; the owner, #69 point 2). Whether core GraphQL validates agreement IDs at `placeOrder` is checked in P6-14; the storefront does not rely on it.
- **Bot check:** the placement action runs the bot check before anything else (spec 05, section 3).
- **Content Security Policy:** the site-wide static policy (spec 10, section 4) additionally allows, on `/checkout`, the union of the hosts declared by the registered payment and shipping adapters. It is built from the manifests at build time (`checkoutCspHosts(directive)` in `lib/checkout/adapters.ts`, which imports only the manifests, through `lib/checkout/manifests.ts`, so a build-time reader loads no adapter code: the payment adapters' hosts for the directive, and the shipping adapters' `imageHosts` for `img-src`; `callbackPrefixes()` beside it is the union of section 6). Each host is an `https://host` origin in lower case (a port allowed; a TLD of letters or in punycode), with no wildcard, scheme alone, path, keyword or separator; `check:rules` (rule 28) refuses any other in a manifest. There is no nonce (D-025). A document keeps the policy it was loaded with, so the first adapter that declares a host also makes every way into `/checkout` a full page load (today the cart's links are client navigations); a unit test holds this (D-212).
- **Wallets and saved cards** come through the PSP, as methods of the PSP adapter, if its module supports them through GraphQL (to be verified by P6-14). Saved cards are listed and deleted through core GraphQL (`customerPaymentTokens`, `deletePaymentToken`) when the PSP module stores them in Magento's vault; saving one needs a consent checkbox, unticked by default. A wallet may need the storefront domain registered with the PSP or the wallet provider, and a domain-association file served by the storefront under `/.well-known/`; what exactly is recorded by P6-14.
- **Branding:** whatever the PSP's terms require while its method is selected (a "processed by" note, card scheme logos) is part of the adapter's payment form.
- **Local development:** the storefront runs on a real hostname locally (`shop.test` in `/etc/hosts`), because some PSP forms and wallets refuse `localhost` and IP addresses. PSP test mode is used everywhere, including the demo's production deployment on Vercel Hobby; live mode only for a paying shop (backlog task P7-12, D-042).
- **Hosted payment page** (the shopper leaves for the PSP's page and comes back) is a fallback for an adapter, not the plan. It would need a mutation returning the hosted-page URL and a storefront return handler that accepts the PSP's cross-site return without cookies and passes the signed fields to Magento for verification (research G8).

## 6. Callback and webhook addresses

Payment and carrier callbacks are built by their Magento modules from the store's link base URL, which is the storefront domain. So:

- Each adapter declares the path prefixes its callbacks use, in its `manifest.ts`. No path is hard-coded anywhere else. A prefix is one or more path segments, each followed by a slash (`/psp/notify/`; no segment of dots alone), and is written in the manifest as a string literal. No two manifests declare the same prefix, and no declared prefix lies inside another (`/psp/` and `/psp/notify/`). A prefix's first segment is never one the storefront serves itself: `check:rules` derives those from the route folders under `app/`, the proxy's `CODE_OWNED`, `INTERNAL_PREFIXES`, `EMAIL_LINK_PREFIXES` and `DESIGN_PREVIEW_PATH`, the matcher's own exclusions and the store codes in `lib/store/request.ts`.
- The proxy matcher's exclusion is written as **literals** in `proxy.ts` (a Next.js `config.matcher` is read statically, and `proxy.ts` may not import the adapters: spec 00, section 3). `check:rules` (rule 28 of spec 00) compares those literals, the platform rewrite in `vercel.ts` and the firewall bypass list in spec 09 section 6 with the union of the prefixes in the adapters' manifests, and fails on any difference in either direction (task P6-15). How it reads each: the matcher's callback exclusions are the alternatives of each matcher entry's `(?!…)` group (only a group that starts the entry, `/((?!…)…)`, excludes from the root; an object entry is read by its `source`; any other entry must be an exact path or have a literal head no callback prefix lies under, such as `/checkout` or `/checkout/:path*`) other than the proxy's own exclusions of spec 02 section 5 step 1 (listed in the script as `MATCHER_OWN_EXCLUSIONS`), each a prefix without its leading slash; every entry of `rewrites` in `vercel.ts` is a pass-through whose literal source is `<prefix>:path*` or `<prefix>(.*)`, as a `routes.rewrite(...)` call or a `{ source }` object (its destination is the same prefix and the captured rest on the Magento origin: where the destination is a string or a template literal, the script checks that it ends in the prefix and the rest as the source captures it: `:path*` for a `:path*` source, `$1` for a `(.*)` source; the origin, and the path of a destination that is neither, are **review** items); the bypass list is the lines `` - `<prefix>` ``, each once, between the markers `callback-prefixes:begin` and `callback-prefixes:end`. The fixture `tests/fixtures/rules/rule-28-script/` shows each difference caught. Spec 09, section 4; spec 02, section 5. The firewall bypass rule cannot be expressed in the config file (spec 09, section 4): it is set from the same list, and updated whenever the list changes.
- Match by prefix, never by exact path. A pass-through check records each provider's exact path.
- These callers cannot add a header, so the environment they call must be publicly reachable: production, and the staging environment, which is a deployment-protection exception for this reason (spec 09, section 5).
- The provider's signature or key check, inside its Magento module, remains the real authentication of those calls.
- The global PSP's webhook path is to be verified by P6-14. Offline methods and the built-in carriers declare no prefix.

## 7. Order confirmation

- Route: `/checkout/confirmation/[number]` (P6-9, D-206; the Confirmation boards).
- Both success paths (`placeOrder` returning the order, and recovery through `orderByCartId`) clear `sf_cart` and, for guests, write the short-lived `sf_guest_order` cookie (30 minutes) holding the order number and Magento's order token (the encrypted number, e-mail and billing last name).
- The URL's number only says which order: the order is read at request time inside the page's hole, never cached (spec 00 rule 1), with what the visitor's cookies hold. A guest whose `sf_guest_order` holds that number sees the order (`guestOrderByToken` with the cookie's token). Otherwise a signed-in customer's order is loaded by number through `customer { orders }`. Without either (the cookie expired, another device, another visitor's number) the page shows only the number, "Thank you.", and the way to "Find a guest order" (spec 05 section 3).
- The order: "Thank you, <billing first name>.", the number and the address Magento sent its e-mail to; a payment panel with the method's name as the shop calls it and, under it, the instructions Magento stored on the order (`CustomerOrder.payment_instructions` of `Shubo_HeadlessGraphQl`: bank transfer's and cash on delivery's "Instructions" setting at placement), or, without any, the payment step's line for that method; Delivery (the method's title and the shipping address), Billing ("Same as delivery", or the billing address) and "What happens next"; the lines with their option values, quantities and Magento's row totals; Magento's totals (subtotal, discounts, shipping, tax when not zero, grand total); "Continue shopping". An order with nothing to ship (`is_virtual`) has no Delivery column, and "What happens next" says the shop e-mails when the order is ready.
- The boards' "Save your details for next time" (an account offered to a guest) is #226's.
- For an order-first adapter, the page shows the order's payment status from Magento ("awaiting payment" until the PSP module marks it paid).
- With the Analytics pack (D-037), the purchase analytics event is de-duplicated by order number, and matches the ID the Meta module uses server-side (`purchase-<order number>`). The GA4 purchase is never sent from the browser; Magento sends it.

## 8. Edge cases to cover with tests

The full list is in `research/06-cart-checkout-auth.md`, section 9. The ones specific to this stack:

1. Totals change after the payment session was created (coupon applied in another tab) → new session, the form remounts, no stale amount; if it slips through, the placement action refuses on the amount mismatch.
2. Placement fails after paying (for example an item went out of stock; forced in the test) → state `failed`, the payment state reports `paid`, the shopper sees the message in section 5.2, and the PSP module releases the hold.
3. Reload after paying, before placement → "Payment confirmed" and a working "Place order"; no second charge.
4. Browser closed after paying → the Magento side completes the order (the PSP module's webhook or reconciler); the customer gets the confirmation e-mail; the storefront later shows the order.
5. Double click on pay or place order / two tabs → one order.
6. No shipping method is available for the address → a clear message, the address form stays editable, no dead end.
7. Wallet payment through the PSP (for example Google Pay or Apple Pay in test mode) → one order, paid; switching between card and wallet creates no second session where the PSP allows reuse.
8. Saved-card payment through the PSP (signed-in customer) → one order, paid; a card saved only with consent; a deleted card is no longer offered.
9. Guest checkout with an e-mail that belongs to an existing account → allowed, no forced login.
10. Deploy during checkout → the next step's action reaches the new deployment; if it is rejected, the page reloads and continues from the quote, and the order is placed once (on Pro with Skew Protection, backlog task VP-2, the open checkout stays on the old deployment instead).
11. `placeOrder` times out but Magento placed the order → state `unknown`, then `placed` through `orderByCartId`; no second `placeOrder` is sent.
12. Redis unreachable at placement → placement is refused with the message; nothing is sent to Magento.
13. Offline method on a cart whose total changed in another tab → the order is placed with Magento's current total; the confirmation shows it.
14. Order-first adapter, payment declined or challenge abandoned after placement → no second order for the cart; the shopper sees what to do next, as P6-14 records for the module.

Cases 2–4 and 7 assume a pay-first PSP. If P6-14 finds the chosen module is order-first, their wording is adjusted at the same numbers in the same change that records the finding.

## 9. Acceptance checks for the phase

With the PSP's test mode, on staging (callbacks cannot reach a laptop):

1. A guest places an order paid with a test card in the PSP's test mode, including a 3-D Secure challenge; the order is invoiced in Magento, and a shipment is created for it.
2. A guest places an order with an offline method (`checkmo` or `cashondelivery`) and a built-in carrier; the order appears in Magento with the chosen method and rate, and on the confirmation page.
3. A tracking number added to the shipment in Magento appears on the order page and on the tracking-link page from the shipment e-mail.
4. A PSP webhook (and a carrier webhook, if a registered shipping adapter declares one) reaches Magento through the staging storefront domain unchanged, and is accepted.
5. Each edge case in section 8 has a passing browser test or a written manual test result.
