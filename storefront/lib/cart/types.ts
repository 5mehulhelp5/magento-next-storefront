// Cart domain types. Pages and components use these, never GraphQL result types.

/**
 * The visitor's cart as the page reads it once it shows: the header badge's item quantity, and the
 * cart itself for the drawer.
 */
export type CartSummary = {
  readonly itemCount: number;
  /**
   * How many lines the cart has: the cart page's placeholder draws that many while the cart is read
   * (D-113).
   */
  readonly lineCount: number;
  /**
   * The summary could not be read (Magento failed): the badge shows an empty cart, but the counts
   * are not Magento's, so the cart page's placeholder does not claim an empty cart (D-123).
   */
  readonly failed?: boolean;
  /**
   * The cookie names a cart Magento no longer has (or a customer's cart without a session): the
   * badge shows an empty cart and the provider clears the cookie once (spec 05, section 4.3).
   */
  readonly stale?: boolean;
  /**
   * The cookie names a cart Magento has, empty or not: the browser may then write a hint of 0 for
   * the cart page's placeholder, which it never does for a visitor with no cart (D-181).
   */
  readonly cart?: true;
  /**
   * The cart itself, as Magento answers it to every cart view (#584): the cart store takes it in,
   * so the drawer opens on Add to cart with the cart's lines. Only when the cookie names a cart.
   */
  readonly contents?: Cart;
  /**
   * Which cart the cookie names, when Magento has it (`cartKey`, a hash, never the ID): the
   * browser's memory of the cart's lines starts again when it changes (#562).
   */
  readonly cartKey?: string;
};

export const EMPTY_CART_SUMMARY: CartSummary = { itemCount: 0, lineCount: 0 };

/** One of a line's chosen options, as Magento labels it ("Colour", "Olive"). */
export type CartLineOption = {
  readonly label: string;
  readonly value: string;
};

/**
 * What a line holds of its product's options, by Magento's UIDs (#547): what the line's editor
 * starts from. A configurable line's chosen values; a bundle line's selections per bundle option
 * (Magento's `SelectedBundleOption.uid`), each with its quantity; a downloadable line's links; and
 * the product's custom options as the product form keeps them, a typed option's text or a choice's
 * value UIDs by the option's UID. Empty lists for what the line's type does not have.
 */
export type LineChoice = {
  readonly selected: readonly string[];
  readonly bundle: readonly {
    readonly option: string;
    readonly values: readonly { readonly uid: string; readonly quantity: number }[];
  }[];
  readonly links: readonly string[];
  readonly custom: Readonly<Record<string, string | readonly string[]>>;
};

export const NO_CHOICE: LineChoice = { selected: [], bundle: [], links: [], custom: {} };

/** A line's product type, as far as the line's editor needs it (#547). */
export type LineKind = "simple" | "configurable" | "bundle" | "downloadable";

/**
 * One line of the cart, as Magento answers it. Prices are Magento's figures: the storefront never
 * multiplies or adds them (spec 00 rule 5).
 */
export type CartLine = {
  /** Magento's `cart_item_uid`. */
  readonly uid: string;
  /** The product's SKU (a configurable line's parent). */
  readonly sku: string;
  /** A configurable line's chosen child; null for other types. */
  readonly variantSku: string | null;
  readonly name: string;
  readonly urlKey: string | null;
  readonly image: { readonly url: string; readonly label: string } | null;
  readonly options: readonly CartLineOption[];
  /** Its product type: a grouped product's child is a simple line. */
  readonly kind: LineKind;
  /** What it holds of its product's options, by Magento's UIDs (#547). */
  readonly choice: LineChoice;
  readonly quantity: number;
  /** Magento's unit price, tax as the store displays it. */
  readonly unitPrice: number;
  readonly rowTotal: number;
  /** Magento's messages about this line (not enough stock, no longer for sale). */
  readonly errors: readonly string[];
};

export type CartDiscount = {
  readonly label: string;
  /** Positive: Magento's amount taken off. */
  readonly amount: number;
};

/** The cart document every cart view reads (spec 05, section 4.1). */
export type Cart = {
  /** Magento's `total_quantity`: the badge's count. */
  readonly quantity: number;
  /** Newest first, as Magento sorts them on request (`ITEM_ID` descending). */
  readonly lines: readonly CartLine[];
  readonly coupons: readonly string[];
  readonly subtotal: number | null;
  readonly discounts: readonly CartDiscount[];
  readonly total: number | null;
};

export const EMPTY_CART: Cart = {
  quantity: 0,
  lines: [],
  coupons: [],
  subtotal: null,
  discounts: [],
  total: null,
};

/**
 * The cart page's read (`read.ts`): the cart, which cart it is (`cartKey`, null when the cookie
 * names no usable cart) and an id for each read that orders it (`read`), so the browser compares
 * each read once and never an older one (#562).
 */
export type CartPageRead = {
  readonly cart: Cart;
  readonly cartKey: string | null;
  readonly read: string;
};

/**
 * What a cart action answers (spec 05, section 4.2): the full cart and Magento's messages, or why
 * nothing was done. `cart` is the cart as it is after the action; null when it could not be read.
 * `cartKey` names the cart it answered from and `at` is the server's time of the answer (#562),
 * when there was a cart.
 */
export type CartActionResult = { readonly cartKey?: string; readonly at?: number } & (
  | { readonly ok: true; readonly cart: Cart; readonly errors: readonly string[] }
  | {
      readonly ok: false;
      /**
       * `refused`: Magento refused the change (its message in `errors`, the cart unchanged);
       * `unavailable`: Magento could not be reached; `invalid`: the input failed the schema;
       * `bot`: the bot check failed; `expired`: Magento refused the customer's token, so the
       * session and cart cookies were cleared and the browser goes to sign-in (spec 05 section 3);
       * `kept`: a line's new choice was added but its old line could not be removed, so the cart
       * holds both (#547), and says so; `raised`: Magento took a line's new choice as its own and
       * its raised quantity could not be put back; `stale`: the line's product or type is no longer
       * the editor's.
       */
      readonly reason:
        | "refused"
        | "unavailable"
        | "invalid"
        | "bot"
        | "expired"
        | "kept"
        | "raised"
        | "stale";
      readonly cart: Cart | null;
      readonly errors: readonly string[];
    }
);

/** What the buy box knows about the product it adds, for the line shown before Magento answers. */
export type AddedProduct = {
  readonly sku: string;
  /** A configurable product's chosen child. */
  readonly variantSku: string | null;
  readonly name: string;
  readonly urlKey: string;
  readonly image: { readonly url: string; readonly label: string } | null;
  readonly options: readonly CartLineOption[];
  /**
   * The product has custom options (D-150), filled in or not: its lines are not told apart by SKU
   * and variant alone, so an add never raises an existing line before Magento answers.
   */
  readonly customOptions?: true;
};

/** A bundle selection as the buy box adds it: a quantity only where the shopper sets one. */
export type BuySelection = { readonly uid: string; readonly quantity?: number };

/**
 * What the buy box adds, as the action takes it (`addToCartSchema`) without the line's quantity,
 * which is the stepper's. A grouped product has no stepper: each child carries its own quantity.
 */
export type BuyInput =
  | { readonly kind: "simple"; readonly sku: string }
  | { readonly kind: "configurable"; readonly sku: string; readonly selected: readonly string[] }
  | { readonly kind: "bundle"; readonly sku: string; readonly selections: readonly BuySelection[] }
  | { readonly kind: "downloadable"; readonly sku: string; readonly links: readonly string[] }
  | {
      readonly kind: "grouped";
      readonly children: readonly { readonly sku: string; readonly quantity: number }[];
    };

/**
 * A product's own options (Magento's custom options) as an add carries them (D-150): the chosen
 * values' UIDs, and the typed values by their option's UID.
 */
export type CustomOptionsInput = {
  readonly selected: readonly string[];
  readonly entered: readonly { readonly uid: string; readonly value: string }[];
};

/** The longest typed custom option value the action takes (Magento checks the option's own limit). */
export const MAX_ENTERED_LENGTH = 2000;

/** What the buy box adds, and what the line shows until Magento answers. */
export type BuyItem = {
  readonly input: BuyInput;
  readonly product: AddedProduct;
};

/** The most of one line a shopper may ask for in one go (Magento checks its own limits too). */
export const MAX_LINE_QUANTITY = 999;

/** The longest discount code `applyCoupon` takes; the coupon form's own check shares it (D-121). */
export const MAX_COUPON_CODE_LENGTH = 255;
