import "server-only";

import { graphql } from "@/lib/graphql/gql";
import { magento } from "@/lib/magento/magento";
import type { BrowserContext } from "@/lib/magento/magento";
import type { StoreContext } from "@/lib/store/request";

import type { CartItemRequest } from "./input";
import { toCart } from "./to-cart";
import type { Cart } from "./types";

// The cart's Magento calls (spec 05, section 4). Every one is a POST outside any cache, with the
// customer token when the cart is a customer's and, on mutations, the visitor's browser context
// (spec 01, section 1.3). Reads accept partial data: Magento answers a cart holding a product it
// has since disabled with an error and a null line (spec 01, section 1.2).

/** Who asks: a guest cart is read by its masked ID alone; a customer's needs the token too. */
export type CartAccess = {
  readonly store: StoreContext;
  readonly token?: string;
  readonly browser?: BrowserContext;
};

export const CART_FIELDS_FRAGMENT = graphql(`
  fragment CartFields on Cart {
    total_quantity
    applied_coupons {
      code
    }
    itemsV2(sort: { field: ITEM_ID, order: DESC }, pageSize: 100) {
      items {
        uid
        quantity
        errors {
          message
        }
        product {
          sku
          name
          url_key
          small_image {
            url
            label
          }
        }
        prices {
          price_including_tax {
            value
          }
          row_total_including_tax {
            value
          }
        }
        ... on ConfigurableCartItem {
          configurable_options {
            configurable_product_option_value_uid
            option_label
            value_label
          }
          configured_variant {
            sku
            small_image {
              url
              label
            }
          }
          customizable_options {
            customizable_option_uid
            label
            type
            values {
              customizable_option_value_uid
              label
              value
            }
          }
        }
        ... on BundleCartItem {
          bundle_options {
            uid
            label
            values {
              uid
              label
              quantity
            }
          }
          customizable_options {
            customizable_option_uid
            label
            type
            values {
              customizable_option_value_uid
              label
              value
            }
          }
        }
        ... on DownloadableCartItem {
          links {
            uid
            title
          }
          product {
            ... on DownloadableProduct {
              links_purchased_separately
            }
          }
          customizable_options {
            customizable_option_uid
            label
            type
            values {
              customizable_option_value_uid
              label
              value
            }
          }
        }
        ... on SimpleCartItem {
          customizable_options {
            customizable_option_uid
            label
            type
            values {
              customizable_option_value_uid
              label
              value
            }
          }
        }
        ... on VirtualCartItem {
          customizable_options {
            customizable_option_uid
            label
            type
            values {
              customizable_option_value_uid
              label
              value
            }
          }
        }
      }
    }
    prices {
      subtotal_including_tax {
        value
      }
      discounts {
        label
        amount {
          value
        }
      }
      grand_total {
        value
      }
    }
  }
`);

const CART_DOCUMENT = graphql(`
  query Cart($cartId: String!) {
    cart(cart_id: $cartId) {
      ...CartFields
    }
  }
`);

const CART_QUANTITY_DOCUMENT = graphql(`
  query CartQuantity($cartId: String!) {
    cart(cart_id: $cartId) {
      total_quantity
      # One item at most: only the count is read, and a larger page would load more items.
      itemsV2(pageSize: 1) {
        total_count
      }
    }
  }
`);

const CUSTOMER_CART_ID_DOCUMENT = graphql(`
  query CustomerCartId {
    customerCart {
      id
    }
  }
`);

const CREATE_GUEST_CART_DOCUMENT = graphql(`
  mutation CreateGuestCart {
    createGuestCart {
      cart {
        id
      }
    }
  }
`);

const MERGE_CARTS_DOCUMENT = graphql(`
  mutation MergeCarts($source: String!, $destination: String!) {
    mergeCarts(source_cart_id: $source, destination_cart_id: $destination) {
      id
    }
  }
`);

const ADD_TO_CART_DOCUMENT = graphql(`
  mutation AddToCart($cartId: String!, $items: [CartItemInput!]!) {
    addProductsToCart(cartId: $cartId, cartItems: $items) {
      user_errors {
        message
      }
      cart {
        ...CartFields
      }
    }
  }
`);

const UPDATE_LINE_DOCUMENT = graphql(`
  mutation UpdateCartLine($cartId: String!, $uid: ID!, $quantity: Float!) {
    updateCartItems(
      input: { cart_id: $cartId, cart_items: [{ cart_item_uid: $uid, quantity: $quantity }] }
    ) {
      cart {
        ...CartFields
      }
    }
  }
`);

// A line's custom options changed in place (#547): Magento's `updateCartItems` takes them by the
// option's ID and a string value (its value IDs, comma-separated, for a choice), and re-adds the
// product with them (`Quote::updateItem`), so the line gets a new UID.
const UPDATE_LINE_OPTIONS_DOCUMENT = graphql(`
  mutation UpdateCartLineOptions(
    $cartId: String!
    $uid: ID!
    $quantity: Float!
    $options: [CustomizableOptionInput]!
  ) {
    updateCartItems(
      input: {
        cart_id: $cartId
        cart_items: [{ cart_item_uid: $uid, quantity: $quantity, customizable_options: $options }]
      }
    ) {
      cart {
        ...CartFields
      }
    }
  }
`);

const REMOVE_LINE_DOCUMENT = graphql(`
  mutation RemoveCartLine($cartId: String!, $uid: ID!) {
    removeItemFromCart(input: { cart_id: $cartId, cart_item_uid: $uid }) {
      cart {
        ...CartFields
      }
    }
  }
`);

const APPLY_COUPON_DOCUMENT = graphql(`
  mutation ApplyCoupon($cartId: String!, $code: String!) {
    applyCouponToCart(input: { cart_id: $cartId, coupon_code: $code }) {
      cart {
        ...CartFields
      }
    }
  }
`);

const REMOVE_COUPON_DOCUMENT = graphql(`
  mutation RemoveCoupon($cartId: String!) {
    removeCouponFromCart(input: { cart_id: $cartId }) {
      cart {
        ...CartFields
      }
    }
  }
`);

/** A mutation's answer: the cart after it, or null when Magento refused it; and its messages. */
export type CartMutation = {
  readonly cart: Cart | null;
  readonly errors: readonly string[];
  /** A line's new choice was added and its old line kept, after a remove failed twice (#547). */
  readonly kept?: true;
  /**
   * The line's quantity stayed raised: Magento took the new choice as the line's own and raised
   * it, and putting the quantity back failed twice (#618's review).
   */
  readonly raised?: true;
  /** The line's product or type is no longer the choice's (#618's review). */
  readonly stale?: true;
};

function messages(errors: ReadonlyArray<{ message: string }>): string[] {
  return errors.map((error) => error.message).filter((message) => message !== "");
}

/** The cart with that masked ID; null when Magento no longer has it, or it is not this visitor's. */
export async function fetchCart(access: CartAccess, cartId: string): Promise<Cart | null> {
  const { data } = await magento(
    CART_DOCUMENT,
    { cartId },
    { store: access.store, method: "POST", token: access.token, acceptPartial: true },
  );
  return data.cart ? toCart(data.cart) : null;
}

/**
 * The cart's count and the number of lines, without the lines (`repairCart`'s check that a cookie
 * still names a cart); null when Magento no longer has the cart.
 */
export async function fetchCartQuantity(
  access: CartAccess,
  cartId: string,
): Promise<{ quantity: number; lines: number } | null> {
  const { data } = await magento(
    CART_QUANTITY_DOCUMENT,
    { cartId },
    { store: access.store, method: "POST", token: access.token, acceptPartial: true },
  );
  if (!data.cart) return null;
  return { quantity: data.cart.total_quantity, lines: data.cart.itemsV2?.total_count ?? 0 };
}

/** The signed-in customer's active cart, created by Magento when there is none. */
export async function fetchCustomerCartId(access: CartAccess & { token: string }): Promise<string> {
  const { data } = await magento(
    CUSTOMER_CART_ID_DOCUMENT,
    {},
    { store: access.store, method: "POST", token: access.token, browser: access.browser },
  );
  return data.customerCart.id;
}

export async function fetchNewGuestCart(access: CartAccess): Promise<string> {
  const { data } = await magento(
    CREATE_GUEST_CART_DOCUMENT,
    {},
    { store: access.store, method: "POST", browser: access.browser },
  );
  const id = data.createGuestCart?.cart?.id;
  if (!id) throw new Error("createGuestCart answered no cart");
  return id;
}

/**
 * Moves the guest cart's lines into the customer's cart (`mergeCarts`); Magento then deactivates the
 * guest cart, so a second merge of it is refused (`graphql-no-such-entity`) and never adds its lines
 * twice.
 */
export async function fetchMergeCarts(
  access: CartAccess & { token: string },
  guestCartId: string,
  customerCartId: string,
): Promise<void> {
  await magento(
    MERGE_CARTS_DOCUMENT,
    { source: guestCartId, destination: customerCartId },
    { store: access.store, method: "POST", token: access.token, browser: access.browser },
  );
}

export async function fetchAddToCart(
  access: CartAccess,
  cartId: string,
  items: readonly CartItemRequest[],
): Promise<CartMutation> {
  const { data, errors } = await magento(
    ADD_TO_CART_DOCUMENT,
    {
      cartId,
      items: items.map((item) => ({
        ...item,
        selected_options: item.selected_options && [...item.selected_options],
        entered_options: item.entered_options && item.entered_options.map((o) => ({ ...o })),
      })),
    },
    {
      store: access.store,
      method: "POST",
      token: access.token,
      browser: access.browser,
    },
  );
  const result = data.addProductsToCart;
  return {
    cart: result?.cart ? toCart(result.cart) : null,
    errors: [
      ...messages(result?.user_errors.flatMap((e) => (e ? [e] : [])) ?? []),
      ...messages(errors),
    ],
  };
}

export async function fetchUpdateLine(
  access: CartAccess,
  cartId: string,
  uid: string,
  quantity: number,
): Promise<CartMutation> {
  const { data, errors } = await magento(
    UPDATE_LINE_DOCUMENT,
    { cartId, uid, quantity },
    {
      store: access.store,
      method: "POST",
      token: access.token,
      browser: access.browser,
    },
  );
  const cart = data.updateCartItems?.cart;
  return { cart: cart ? toCart(cart) : null, errors: messages(errors) };
}

/** One custom option as `updateCartItems` takes it: Magento's option ID and its value. */
export type CustomOptionUpdate = { readonly id: number; readonly value_string: string };

export async function fetchUpdateLineOptions(
  access: CartAccess,
  cartId: string,
  uid: string,
  quantity: number,
  options: readonly CustomOptionUpdate[],
): Promise<CartMutation> {
  const { data, errors } = await magento(
    UPDATE_LINE_OPTIONS_DOCUMENT,
    { cartId, uid, quantity, options: options.map((option) => ({ ...option })) },
    {
      store: access.store,
      method: "POST",
      token: access.token,
      browser: access.browser,
    },
  );
  const cart = data.updateCartItems?.cart;
  return { cart: cart ? toCart(cart) : null, errors: messages(errors) };
}

export async function fetchRemoveLine(
  access: CartAccess,
  cartId: string,
  uid: string,
): Promise<CartMutation> {
  const { data, errors } = await magento(
    REMOVE_LINE_DOCUMENT,
    { cartId, uid },
    {
      store: access.store,
      method: "POST",
      token: access.token,
      browser: access.browser,
    },
  );
  const cart = data.removeItemFromCart?.cart;
  return { cart: cart ? toCart(cart) : null, errors: messages(errors) };
}

export async function fetchApplyCoupon(
  access: CartAccess,
  cartId: string,
  code: string,
): Promise<CartMutation> {
  const { data, errors } = await magento(
    APPLY_COUPON_DOCUMENT,
    { cartId, code },
    {
      store: access.store,
      method: "POST",
      token: access.token,
      browser: access.browser,
    },
  );
  const cart = data.applyCouponToCart?.cart;
  return { cart: cart ? toCart(cart) : null, errors: messages(errors) };
}

export async function fetchRemoveCoupon(access: CartAccess, cartId: string): Promise<CartMutation> {
  const { data, errors } = await magento(
    REMOVE_COUPON_DOCUMENT,
    { cartId },
    {
      store: access.store,
      method: "POST",
      token: access.token,
      browser: access.browser,
    },
  );
  const cart = data.removeCouponFromCart?.cart;
  return { cart: cart ? toCart(cart) : null, errors: messages(errors) };
}
