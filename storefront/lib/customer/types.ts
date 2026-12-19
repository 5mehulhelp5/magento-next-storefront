// The customer flows' results (spec 05, section 3). Sign-in, sign-out, registration and the new
// password answer `{ ok, next }`: the browser then navigates with `location.assign(next)`, a hard
// navigation, and no action calls `redirect()` (spec 00 rule 18).

/** Why an action did nothing: its input failed the schema, the bot check refused it, or Magento failed. */
export type AccountFailure = "invalid" | "bot" | "unavailable";

/** An action's refusal: for `invalid`, the fields the schema refused, which the form highlights. */
export type Failure =
  | { readonly ok: false; readonly reason: "invalid"; readonly fields: readonly string[] }
  | { readonly ok: false; readonly reason: "bot" | "unavailable" };

export type SignInResult =
  | { readonly ok: true; readonly next: string }
  | Failure
  | { readonly ok: false; readonly reason: "credentials" };

/**
 * Registration signs in at once (`next`), or, when Magento asks the customer to confirm the e-mail
 * address first, answers `checkEmail` with no navigation. When the account was created but the
 * sign-in after it failed, `next` is sign-in, which says so. Magento's refusal (the address is
 * taken, the password breaks its rules) comes with Magento's message.
 */
export type RegisterResult =
  | { readonly ok: true; readonly next: string; readonly checkEmail: false }
  | { readonly ok: true; readonly next: null; readonly checkEmail: true }
  | Failure
  | { readonly ok: false; readonly reason: "refused"; readonly message: string };

/** The same answer whether or not an account has that address. */
export type SendLinkResult = { readonly ok: true } | Failure;

/**
 * The password set and signed in (`next`: the account), or set but the sign-in after it refused or
 * failed (`next`: sign-in, which says the password is set). A link Magento no longer takes is
 * `expired`; a password it refuses comes with its message.
 */
export type NewPasswordResult =
  | { readonly ok: true; readonly next: string }
  | Failure
  | { readonly ok: false; readonly reason: "expired" }
  | { readonly ok: false; readonly reason: "refused"; readonly message: string };

export type SignOutResult = { readonly ok: true; readonly next: string };

/** What the menu drawer's foot shows: the customer's name when signed in. */
export type AccountSummary =
  | { readonly signedIn: false }
  | { readonly signedIn: true; readonly name: string };

/** The account page's greeting (P5-4 builds the dashboard). */
export type CustomerProfile = {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
};

// ---- The account pages (spec 05 section 5, P5-4) ------------------------------------------------

/** An amount as Magento states it; the storefront formats it and never computes one (rule 17). */
export type AccountMoney = { readonly value: number; readonly currency: string };

/** A region of an address: Magento's code, name and ID (none for a country without a list). */
export type AddressRegion = {
  readonly code: string | null;
  readonly name: string | null;
  readonly id: number | null;
};

/** An address in the customer's address book. */
export type AccountAddress = {
  /** Magento's numeric ID, the edit page's address. */
  readonly id: number;
  /** Magento's `uid`, which the mutations take. */
  readonly uid: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly company: string | null;
  readonly street: readonly string[];
  readonly city: string;
  readonly region: AddressRegion | null;
  readonly postcode: string | null;
  readonly countryCode: string;
  readonly telephone: string | null;
  readonly vatId: string | null;
  readonly defaultShipping: boolean;
  readonly defaultBilling: boolean;
};

/** The signed-in customer, as the dashboard, the address book and the profile read them. */
export type AccountCustomer = {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly subscribed: boolean;
  readonly addresses: readonly AccountAddress[];
};

/**
 * How an order's status is drawn, from facts in Magento's answer: canceled (every item's ordered
 * quantity canceled), refunded (a credit memo exists), shipped (a shipment exists), or open.
 * Magento names the status itself (its label, which a shop can change); GraphQL has no order state.
 */
export type OrderTone = "shipped" | "refunded" | "canceled" | "open";

export type OrderImage = { readonly url: string; readonly label: string };

export type OrderTracking = {
  readonly title: string;
  readonly number: string | null;
};

/** An order in the list and on the dashboard. */
export type OrderSummary = {
  readonly number: string;
  /** Magento's order date as `YYYY-MM-DD`. */
  readonly date: string;
  readonly status: string;
  readonly tone: OrderTone;
  readonly total: AccountMoney | null;
  /** The name on its shipping address, if it has one. */
  readonly shipTo: string | null;
  /** One per item, null for an item without an image (its box is drawn empty). */
  readonly images: readonly (OrderImage | null)[];
  /** The first shipment's first tracking number. */
  readonly tracking: OrderTracking | null;
  readonly canReorder: boolean;
};

export type OrderPage = {
  readonly orders: readonly OrderSummary[];
  readonly currentPage: number;
  readonly totalPages: number;
};

/** An address on an order, as Magento kept it (the region is its name). */
export type OrderAddress = {
  readonly firstName: string;
  readonly lastName: string;
  readonly company: string | null;
  readonly street: readonly string[];
  readonly city: string;
  readonly region: string | null;
  readonly postcode: string | null;
  readonly countryCode: string | null;
};

export type OrderLine = {
  readonly id: string;
  readonly name: string;
  readonly sku: string;
  readonly urlKey: string | null;
  readonly options: readonly { readonly label: string; readonly value: string }[];
  readonly quantity: number;
  readonly unitPrice: AccountMoney | null;
  readonly rowTotal: AccountMoney | null;
  readonly image: OrderImage | null;
};

export type OrderShipment = {
  readonly number: string;
  readonly tracking: readonly OrderTracking[];
};

/** One order with everything the order detail shows. */
export type OrderDetail = OrderSummary & {
  /** Magento offers the customer this order's cancellation (`available_actions` holds `CANCEL`). */
  readonly canCancel: boolean;
  /** The store's reasons for a cancellation, in Magento's order; empty when it is not offered. */
  readonly cancellationReasons: readonly string[];
  readonly lines: readonly OrderLine[];
  readonly shipments: readonly OrderShipment[];
  readonly shippingAddress: OrderAddress | null;
  readonly shippingMethod: string | null;
  readonly paymentMethods: readonly string[];
  readonly totals: {
    readonly subtotal: AccountMoney | null;
    readonly shipping: AccountMoney | null;
    readonly tax: AccountMoney | null;
    readonly discounts: readonly { readonly label: string; readonly amount: AccountMoney }[];
    readonly grandTotal: AccountMoney | null;
  };
};

/** The account pages' Server Actions' answers. */
export type AccountSaveResult =
  | { readonly ok: true }
  | Failure
  | { readonly ok: false; readonly reason: "expired" }
  /** The password given with the change is not the account's. */
  | { readonly ok: false; readonly reason: "credentials" }
  | { readonly ok: false; readonly reason: "refused"; readonly message: string };

/**
 * The profile's save: besides an account change's answers, the names saved but the new e-mail
 * address not (`partial`, with Magento's refusal when it gave one), or the address changed and
 * this device signed out, to sign in with the new address (`signInAgain`).
 */
export type ProfileSaveResult =
  | AccountSaveResult
  | { readonly ok: false; readonly reason: "partial"; readonly message: string | null }
  | { readonly ok: false; readonly reason: "signInAgain" };

/** Reorder puts the order's lines in the cart, and the browser goes there. */
export type ReorderResult =
  | { readonly ok: true; readonly next: string }
  | Failure
  | { readonly ok: false; readonly reason: "expired" };

/**
 * An order's cancellation: Magento canceled it, and the browser goes to the order's page again
 * (`next`); or Magento refused it, with its own message (`refused`).
 */
export type CancelOrderResult =
  | { readonly ok: true; readonly next: string }
  | Failure
  | { readonly ok: false; readonly reason: "expired" }
  | { readonly ok: false; readonly reason: "refused"; readonly message: string };
