import type { BrowserContext } from "@playwright/test";

import { injectData, removeInjection } from "./fixture-origin";
import { setGuestOrderCookie } from "./session";

// The Confirmation boards' order (P6-9) as Magento's `guestOrderByToken` answers it, for the design
// state and the fixture-origin tests: Anna Berg's three lines, WELCOME10, free shipping. A guest's
// reads are never recorded (D-057): the fixture origin answers them from this injection, for the
// token the sealed `sf_guest_order` cookie holds. The board's number is a placeholder,
// `[000000042]`: the number here takes the same width in the figures' mono font (eleven
// characters), its glyphs masked in the manifest. The address's region is the board's `OR`, where
// Magento keeps an order's region by its name.

export const BOARD_ORDER_NUMBER = "00000000042";
export const BOARD_ORDER_TOKEN = "0:3:e2e-board-order-token";

const usd = (value: number) => ({ value, currency: "USD" });

const ADDRESS = {
  firstname: "Anna",
  lastname: "Berg",
  company: null,
  street: ["24 Harbour Street"],
  city: "Portland",
  region: "OR",
  postcode: "97204",
  country_code: "US",
};

function line(id: string, name: string, options: string[], quantity: number, total: number) {
  return {
    id,
    product_name: name,
    product_sku: `BOARD-${id}`,
    product_url_key: null,
    quantity_ordered: quantity,
    quantity_canceled: 0,
    selected_options: options.map((value, index) => ({ label: `Option ${index + 1}`, value })),
    prices: { price: usd(total / quantity), row_total: usd(total) },
    product: { sku: `BOARD-${id}`, thumbnail: null },
  };
}

/**
 * The board's payment paragraph, as the method's name: the board draws a card payment (part 2 of
 * #69) with a note on the other methods, and the manifest masks that paragraph's text and pixels,
 * so the test's paragraph takes the board's lines and its box is compared.
 */
const BOARD_PAYMENT =
  'Paid by card. With bank transfer this panel shows the instructions; with an order-first provider, "Awaiting payment" until the provider confirms it.';

/** The board's order; `payment` names the method. */
export function boardOrder(payment = { name: BOARD_PAYMENT, type: "card" }) {
  return {
    number: BOARD_ORDER_NUMBER,
    order_date: "20/12/2026 10:00:00",
    status: "Pending",
    available_actions: [],
    email: "anna.berg@example.com",
    is_virtual: false,
    payment_instructions: null,
    payment_methods: [payment],
    shipping_method: "Free shipping",
    shipping_address: ADDRESS,
    billing_address: ADDRESS,
    shipments: [],
    credit_memos: [],
    items: [
      line("1", "Linen Wrap Dress", ["Olive", "S"], 1, 129),
      line("2", "Wool Mini Skirt", ["Charcoal", "M"], 1, 79),
      line("3", "Merino Hiking Socks", ["One size"], 2, 36),
    ],
    total: {
      grand_total: usd(219.6),
      subtotal_excl_tax: usd(244),
      total_shipping: usd(0),
      total_tax: usd(0),
      discounts: [{ label: "WELCOME10", amount: usd(24.4) }],
    },
  };
}

/**
 * The guest's cookie for the board's order, and Magento's answer for its token. A spec that runs
 * beside another that holds this order gives a `token` of its own, so neither takes the other's.
 */
export async function holdBoardOrder(
  context: BrowserContext,
  order: { readonly number: string } & Record<string, unknown> = boardOrder(),
  times = 20,
  token = BOARD_ORDER_TOKEN,
): Promise<void> {
  await setGuestOrderCookie(context, { number: order.number, token });
  const variables = { token };
  await removeInjection("GuestOrderByToken", variables);
  await injectData("GuestOrderByToken", variables, { guestOrderByToken: order }, times);
}

/**
 * Magento's cancellation link for the Account-cancel boards' order (D-208), under its own names;
 * the design manifest's route carries the same values.
 */
export const CANCELLATION_LINK = {
  order_id: "NDI=",
  confirmation_key: "E2EcancellationKey00000000000000",
  orderRef: "0:3:e2e-cancel-order-token",
};
/** The boards write the number out, so the test's order has it. */
export const CANCELLATION_NUMBER = "000000042";
type CancellationLink = typeof CANCELLATION_LINK;

/** `confirmCancelOrder`'s variables for a link. */
export const cancellationInput = (link: CancellationLink) => ({
  input: { order_id: link.order_id, confirmation_key: link.confirmation_key },
});
export const CANCELLATION_INPUT = cancellationInput(CANCELLATION_LINK);

/** A link's address, as Magento writes it into the e-mail. */
export const cancellationPath = (link: CancellationLink) =>
  `/sales/guest/view/?${new URLSearchParams({ ...link, action: "cancel" })}`;
export const CANCELLATION_PATH = cancellationPath(CANCELLATION_LINK);

/** Another link, for a spec that runs beside guest-order.spec.ts: an order ID and token of its own. */
export const ownCancellationLink = (id: number): CancellationLink => ({
  order_id: Buffer.from(String(id)).toString("base64"),
  confirmation_key: CANCELLATION_LINK.confirmation_key,
  orderRef: `0:3:e2e-cancel-order-${id}`,
});

/** Magento's answer for the link's order: it can be canceled, is canceled, or has shipped. */
export async function offerCancellation(
  state: "open" | "canceled" | "shipped",
  times = 20,
  link = CANCELLATION_LINK,
): Promise<void> {
  const base = boardOrder();
  const order = {
    ...base,
    id: link.order_id,
    number: CANCELLATION_NUMBER,
    available_actions: state === "open" ? ["CANCEL"] : [],
    status: { open: "Pending", canceled: "Canceled", shipped: "Complete" }[state],
    items: base.items.map((item) => ({
      ...item,
      quantity_canceled: state === "canceled" ? item.quantity_ordered : 0,
    })),
    shipments: state === "shipped" ? [{ number: "000000007", tracking: [] }] : [],
  };
  const variables = { token: link.orderRef };
  await removeInjection("GuestCancellationOrder", variables);
  await injectData("GuestCancellationOrder", variables, { guestOrderByToken: order }, times);
}
