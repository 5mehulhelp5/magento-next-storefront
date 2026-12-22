import type { BrowserContext } from "@playwright/test";

import { injectData, removeInjection } from "../../e2e/support/fixture-origin";
import { holdBoardOrder, offerCancellation } from "../../e2e/support/guest-order";
import { setSessionCookie } from "../../e2e/support/session";
import { customerWishlist, WISHLIST_PAGE } from "../../e2e/support/wishlist";
import type { WishlistProduct } from "../../e2e/support/wishlist";

// The signed-in states of the Account boards (P5-4): a sealed session cookie, and the customer's
// reads answered by the fixture origin with the boards' own data (Anna Berg's orders and addresses),
// injected before the page loads. Magento's answers to a customer token are never recorded (D-057).
// Bracketed values on the boards ([000000031], [12 Nov 2026], [$198.00]) are the canvas's
// placeholders, their glyphs masked in the manifest; their boxes are still compared, and in a table
// every column follows its content. So the data here takes the same width in the figures' mono font:
// eleven-character order numbers, the board's own date text (which the shop shows as given when it
// is not a date), and amounts whose formatting has as many characters (`$1,198.00` for `[$198.00]`,
// `CA$89.00` for `[$89.00]`).

const EMAIL = "anna.berg@example.com";
/** Enough for the page, its hole's re-reads and a setup's actions. */
const TIMES = 20;
/** The states' own customer token: no spec running beside them takes their answers. */
export const ACCOUNT_STATE_TOKEN = "e2e-account-state-token";

const usd = (value: number) => ({ value, currency: "USD" });
const cad = (value: number) => ({ value, currency: "CAD" });

type Address = {
  id: number;
  street: string[];
  city: string;
  region: { region_code: string | null; region: string | null; region_id: number } | null;
  postcode: string;
  country_code: string;
  default_shipping: boolean;
  default_billing: boolean;
};

function address(entry: Address) {
  return {
    uid: Buffer.from(String(entry.id)).toString("base64"),
    firstname: "Anna",
    lastname: "Berg",
    company: null,
    telephone: "5035550100",
    ...entry,
  };
}

const HARBOUR = address({
  id: 1,
  street: ["24 Harbour Street"],
  city: "Portland",
  region: { region_code: "OR", region: "Oregon", region_id: 49 },
  postcode: "97204",
  country_code: "US",
  default_shipping: true,
  default_billing: false,
});

const LINDEN = address({
  id: 2,
  street: ["Lindenstraße 12"],
  city: "Berlin",
  region: null,
  postcode: "10969",
  country_code: "DE",
  default_shipping: false,
  default_billing: true,
});

const THIRD = address({
  id: 3,
  street: ["8 Marlowe Road"],
  city: "London",
  region: null,
  postcode: "E17 3AJ",
  country_code: "GB",
  default_shipping: false,
  default_billing: false,
});

function customer(addresses: ReturnType<typeof address>[]) {
  return {
    customer: {
      firstname: "Anna",
      lastname: "Berg",
      email: EMAIL,
      is_subscribed: true,
      addresses,
    },
  };
}

type Order = {
  number: string;
  date: string;
  status: string;
  total: { value: number; currency: string };
  shipped?: boolean;
  refunded?: boolean;
  /** Magento offers Reorder (`available_actions`); the overview's refunded order does not. */
  reorder?: boolean;
  /** Every item canceled. */
  canceled?: boolean;
  items: number;
};

function summary(order: Order) {
  return {
    number: order.number,
    order_date: order.date,
    status: order.status,
    available_actions: order.reorder === false ? [] : ["REORDER"],
    total: { grand_total: order.total },
    shipping_address: { firstname: "Anna", lastname: "Berg" },
    shipments: order.shipped
      ? [
          {
            number: "1",
            tracking: [{ title: "[Carrier title]", number: "[1Z 999 AA1 01 2345 6784]" }],
          },
        ]
      : [],
    credit_memos: order.refunded ? [{ number: "1" }] : [],
    items: Array.from({ length: order.items }, (_, index) => ({
      id: String(index + 1),
      product_name: `Item ${index + 1}`,
      quantity_ordered: 1,
      quantity_canceled: order.canceled ? 1 : 0,
      product: { sku: `SKU-${index + 1}`, thumbnail: null },
    })),
  };
}

const SHIPPED: Order = {
  number: "00000000031",
  date: "[12 Nov 2026]",
  status: "Shipped",
  total: usd(1198),
  shipped: true,
  items: 2,
};
const REFUNDED: Order = {
  number: "00000000027",
  date: "[3 Oct 2026]",
  status: "Refunded",
  total: cad(89),
  refunded: true,
  items: 1,
};

/** The overview draws the refunded order with View, not Reorder. */
const REFUNDED_VIEW: Order = { ...REFUNDED, reorder: false };

function orders(list: Order[], totalPages: number) {
  return {
    customer: {
      orders: {
        items: list.map(summary),
        page_info: { current_page: 1, total_pages: totalPages },
      },
    },
  };
}

function detail() {
  const order = summary(SHIPPED);
  return {
    customer: {
      orders: {
        items: [
          {
            ...order,
            // The board draws Request cancellation beside Reorder (#401): Magento's `CANCEL`.
            available_actions: ["REORDER", "CANCEL"],
            shipping_method: "Flat rate",
            payment_methods: [{ name: "Bank transfer" }],
            shipping_address: {
              firstname: "Anna",
              lastname: "Berg",
              company: null,
              street: ["24 Harbour Street"],
              city: "Portland",
              region: "OR",
              postcode: "97204",
              country_code: "US",
            },
            items: [
              {
                id: "1",
                product_name: "Fisherman Jumper",
                product_sku: "W-KNT-05-IVORY-M",
                product_url_key: "fisherman-jumper",
                quantity_ordered: 1,
                selected_options: [
                  { label: "Colour", value: "Ivory" },
                  { label: "Size", value: "M" },
                ],
                prices: { price: usd(1149), row_total: usd(1149) },
                product: { sku: "W-KNT-05", thumbnail: null },
              },
              {
                id: "2",
                product_name: "Woven Belt",
                product_sku: "ACC-BLT-02-M",
                product_url_key: "woven-belt",
                quantity_ordered: 1,
                selected_options: [{ label: "Size", value: "M" }],
                prices: { price: usd(39), row_total: usd(39) },
                product: { sku: "ACC-BLT-02", thumbnail: null },
              },
            ],
            total: {
              grand_total: usd(1198),
              subtotal_excl_tax: usd(1188),
              total_shipping: cad(10),
              total_tax: usd(0),
              discounts: [],
            },
          },
        ],
      },
    },
  };
}

async function inject(operation: string, variables: Record<string, unknown>, data: unknown) {
  await removeInjection(operation, variables, ACCOUNT_STATE_TOKEN);
  await injectData(operation, variables, data, TIMES, undefined, ACCOUNT_STATE_TOKEN);
}

async function signedIn(context: BrowserContext) {
  await setSessionCookie(context, undefined, ACCOUNT_STATE_TOKEN);
  await inject(
    "CustomerProfile",
    {},
    { customer: { firstname: "Anna", lastname: "Berg", email: EMAIL } },
  );
}

/** The Account-wishlist board's four products, in its order (P5-7). */
const WISHLIST: WishlistProduct[] = [
  {
    id: "11",
    sku: "W-DRS-01",
    name: "Linen Wrap Dress",
    urlKey: "linen-wrap-dress",
    type: "ConfigurableProduct",
    price: 129,
    maximum: 149,
    attributes: [
      ["material", "Material", "Linen"],
      ["fit", "Fit", "Relaxed fit"],
    ],
  },
  {
    id: "12",
    sku: "ACC-BAG-01",
    name: "Leather Tote",
    urlKey: "leather-tote",
    price: 189,
    attributes: [["material", "Material", "Leather"]],
  },
  {
    id: "13",
    sku: "ACC-EAR-01",
    name: "Arc Earrings",
    urlKey: "arc-earrings",
    price: 59,
    soldOut: true,
  },
  {
    id: "14",
    sku: "ACC-BAG-02",
    name: "Mini Crossbody Bag",
    urlKey: "mini-crossbody-bag",
    price: 59.4,
    regular: 99,
    onlyLeft: 3,
  },
];

export const ACCOUNT_STATES: Record<string, (context: BrowserContext) => Promise<void>> = {
  /** "Order confirmation" (P6-9): a guest whose cookie holds the board's order. */
  "guest-confirmation": async (context) => {
    await holdBoardOrder(context);
  },
  /** "Guest order cancellation" (P6-9, D-208): the link's order can be canceled, … */
  "guest-cancellation": async () => {
    await offerCancellation("open");
  },
  /** … is canceled, … */
  "guest-cancellation-canceled": async () => {
    await offerCancellation("canceled");
  },
  /** … or has shipped. */
  "guest-cancellation-closed": async () => {
    await offerCancellation("shipped");
  },
  /** "Account · overview": two recent orders, the two default addresses, subscribed. */
  overview: async (context) => {
    await signedIn(context);
    await inject("AccountCustomer", {}, customer([HARBOUR, LINDEN]));
    await inject(
      "AccountOrders",
      { pageSize: 3, currentPage: 1 },
      orders([SHIPPED, REFUNDED_VIEW], 1),
    );
  },
  /** "Account · orders": four orders, page 1 of 2. */
  orders: async (context) => {
    await signedIn(context);
    await inject(
      "AccountOrders",
      { pageSize: 10, currentPage: 1 },
      orders(
        [
          {
            number: "00000000042",
            date: "[22 Nov 2026]",
            status: "Processing",
            total: usd(1219.6),
            items: 1,
          },
          SHIPPED,
          { ...REFUNDED, total: cad(89) },
          {
            number: "00000000019",
            date: "[2 Sep 2026]",
            status: "Canceled",
            total: cad(45),
            canceled: true,
            items: 1,
          },
        ],
        2,
      ),
    );
  },
  /** "Account · orders, empty". */
  "orders-empty": async (context) => {
    await signedIn(context);
    await inject("AccountOrders", { pageSize: 10, currentPage: 1 }, orders([], 0));
  },
  /** "Account · order detail": the shipped order. */
  order: async (context) => {
    await signedIn(context);
    await inject("AccountOrder", { number: SHIPPED.number }, detail());
    // The store's reasons, which Magento 2.4.9 has by default (read for an order offering `CANCEL`).
    await inject(
      "OrderCancellationReasons",
      {},
      {
        storeConfig: {
          order_cancellation_reasons: [
            { description: "The item(s) are no longer needed" },
            { description: "The order was placed by mistake" },
            { description: "Other" },
          ],
        },
      },
    );
  },
  /** "Account · addresses": three, the first two the defaults. */
  addresses: async (context) => {
    await signedIn(context);
    await inject("AccountCustomer", {}, customer([HARBOUR, LINDEN, THIRD]));
  },
  /** "Account · addresses, empty". */
  "addresses-empty": async (context) => {
    await signedIn(context);
    await inject("AccountCustomer", {}, customer([]));
  },
  /** "Account · wishlist": four products, one to choose options for, one sold out. */
  wishlist: async (context) => {
    await signedIn(context);
    await inject("CustomerWishlist", WISHLIST_PAGE, customerWishlist(WISHLIST));
  },
  /** "Account · wishlist, empty": the customer has no wishlist yet. */
  "wishlist-empty": async (context) => {
    await signedIn(context);
    await inject("CustomerWishlist", WISHLIST_PAGE, customerWishlist(null));
  },
  /** "Account · profile and password": the profile read. */
  profile: signedIn,
};
