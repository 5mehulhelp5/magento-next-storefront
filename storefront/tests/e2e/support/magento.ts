import { requiredTestEnv, testEnv } from "./env";

// Shubo_E2eFixtures' control routes (spec 10, section 1) and plain GraphQL reads, through edge and
// Varnish like the storefront's own requests. Only for the "magento" project.

export type FixtureProduct = {
  sku: string;
  id: number;
  url_key: string;
  price: number | null;
  qty: number;
  is_in_stock: boolean;
};

export type CacheBridgeStatus = {
  enabled: boolean;
  pending: number;
  targets: {
    code: string;
    state: string;
    queued: number;
    failures: number;
    last_success: string;
    last_error: string;
  }[];
};

function origin(): string {
  // While recording (pnpm fixtures:record), MAGENTO_ORIGIN is the fixture origin's; the control
  // routes are local Magento's own.
  const recording = process.env.E2E_RECORD_MAGENTO_ORIGIN;
  return (recording || requiredTestEnv("MAGENTO_ORIGIN")).replace(/\/$/, "");
}

/** Whether this run records the fixture origin's answers from local Magento. */
export function recording(): boolean {
  return Boolean(process.env.E2E_RECORD_MAGENTO_ORIGIN);
}

/** Sends one control request; `token: null` leaves the header out. */
export async function controlRequest(
  method: "GET" | "POST" | "PUT",
  route: string,
  body?: unknown,
  token: string | null = requiredTestEnv("E2E_CONTROL_TOKEN"),
): Promise<Response> {
  const headers: Record<string, string> = {
    "X-Origin-Secret": requiredTestEnv("ORIGIN_SECRET"),
    "Content-Type": "application/json",
  };
  if (token !== null) headers["X-E2E-Token"] = token;
  const init: RequestInit = { method, headers };
  if (body !== undefined) init.body = JSON.stringify(body);
  return fetch(`${origin()}/rest/V1/shubo-e2e/${route}`, init);
}

async function control<T>(
  method: "GET" | "POST" | "PUT",
  route: string,
  body?: unknown,
): Promise<T> {
  const response = await controlRequest(method, route, body);
  if (!response.ok)
    throw new Error(`${method} ${route}: ${response.status} ${await response.text()}`);
  return (await response.json()) as T;
}

export const fixtures = {
  reset: () => control<string[]>("POST", "reset"),
  product: (sku: string) => control<FixtureProduct>("GET", `products/${encodeURIComponent(sku)}`),
  setPrice: (sku: string, price: number) =>
    control<FixtureProduct>("PUT", `products/${encodeURIComponent(sku)}/price`, { price }),
  setStock: (sku: string, qty: number) =>
    control<FixtureProduct>("PUT", `products/${encodeURIComponent(sku)}/stock`, { qty }),
  setStatus: (sku: string, enabled: boolean) =>
    control<FixtureProduct>("PUT", `products/${encodeURIComponent(sku)}/status`, { enabled }),
  save: (sku: string) =>
    control<FixtureProduct>("POST", `products/${encodeURIComponent(sku)}/save`),
  cacheBridge: () => control<CacheBridgeStatus>("GET", "cache-bridge"),
  /** #234: while on, `products(search: "e2e-graphql-fault")` answers 200 with errors[]. Not part of `reset`. */
  graphqlFault: (enabled: boolean) => control<boolean>("PUT", "graphql-fault", { enabled }),
  /**
   * #258: the cache bridge's primary target is its configured URL on `port` for ten minutes (0 puts
   * it back), and its back-off is cleared. Compare-and-set: refused unless the port in force is
   * `expected` (0 for none), so parallel runs neither take nor release each other's (#159). Not part
   * of `reset`: the spec that sets it clears it.
   */
  cacheBridgePort: (port: number, expected: number) =>
    control<number>("PUT", "cache-bridge/port", { port, expected }),
  /** P5-1: the board carts (`e2e-board-cart`, …) written again as their definition says. */
  /** Writes the board carts again: those named (a spec's own, so a parallel spec's stay), or all. */
  resetCarts: (cartIds: string[] = []) => control<string[]>("POST", "carts/reset", { cartIds }),
  /** P5-1: a fixture customer's token, as `generateCustomerToken` makes one. */
  customerToken: (email: string) => control<string>("POST", "customers/token", { email }),
  /**
   * P5-3: every token of a test customer (`e2e-…@example.com`) issued so far is refused from now on,
   * as Magento refuses one past its expiry (spec 05 check 5).
   */
  expireCustomerTokens: (email: string) =>
    control<boolean>("POST", "customers/token/expire", { email }),
  /**
   * P5-4: places, invoices and ships an order with a tracking number for a test customer
   * (`e2e-…@example.com`); answers its number. `shipped` false (#401) places it only: pending, not
   * invoiced, not shipped, an order Magento can still cancel; with `paid` too, invoiced and not
   * shipped, which Magento cancels by a refund.
   */
  placeOrder: (email: string, shipped = true, paid = false) =>
    control<string>("POST", "orders/place", { email, shipped, paid }),
  /**
   * #441: places an order of E2E-DOWNLOAD for a test customer; `invoiced` makes its link available,
   * else it stays pending; `downloads` above 0 limits it to that many. Answers its number.
   */
  placeDownloadOrder: (email: string, invoiced: boolean, downloads: number) =>
    control<string>("POST", "orders/place-download", { email, invoiced, downloads }),
  /** P5-3: deletes a cart by its masked ID (spec 05 check 6); answers whether there was one. */
  deleteCart: (cartId: string) => control<boolean>("POST", "carts/delete", { cartId }),
  /**
   * #360: Magento asks new customers to confirm their address while on (ten minutes at most).
   * Compare-and-set against `expected`, its state now; refused (400) otherwise. Not part of `reset`.
   */
  accountConfirmation: (enabled: boolean, expected: boolean) =>
    control<boolean>("PUT", "account-confirmation", { enabled, expected }),
  /**
   * #401: customers may cancel their orders while on (ten minutes at most), as with
   * `sales/cancellation/enabled` set. Compare-and-set as `accountConfirmation`. Not part of `reset`.
   */
  orderCancellation: (enabled: boolean, expected: boolean) =>
    control<boolean>("PUT", "order-cancellation", { enabled, expected }),
  /**
   * P5-5: a test address (`e2e-…@example.com`) is subscribed as a guest who has to confirm, and
   * Magento sends its confirmation request e-mail; answers the subscriber's ID. No setting changes.
   */
  newsletterConfirmationRequest: (email: string) =>
    control<number>("POST", "newsletter/confirmation-request", { email }),
  /**
   * #69: the next order placed from that cart (its masked ID) is placed, then its answer waits
   * `seconds` (at most 60; 0 removes it): the storefront's placement runs out of time on an order
   * Magento has (spec 06 section 8, case 11). Only that cart, once.
   */
  slowPlacement: (cartId: string, seconds: number) =>
    control<number>("PUT", "slow-placement", { cartId, seconds }),
  /** P5-5: a test address's subscriber gets one newsletter with Magento's unsubscribe link. */
  newsletterIssue: (email: string) => control<boolean>("POST", "newsletter/issue", { email }),
};

/** How long the account-confirmation switch holds at most (`ConfirmationSwitch::TTL`). */
export const ACCOUNT_CONFIRMATION_TTL_MS = 600_000;
/** How long the order-cancellation switch holds at most (`CancellationSwitch::TTL`). */
export const ORDER_CANCELLATION_TTL_MS = 600_000;
/** How long the no-delivery switch holds at most (`DeliverySwitch::TTL`). */
export const NO_DELIVERY_TTL_MS = 600_000;

/**
 * Runs `during` with one of the control routes' timed switches on, then switches it off, also when
 * `during` fails. Another run in a parallel worktree may hold the switch, or a run that stopped
 * halfway left it on: this waits for it to be switched off or to lapse (ten minutes at most, so a
 * caller's timeout allows for that), and never switches off another run's. A switch-off that fails
 * (it lapsed meanwhile) is logged, so `during`'s own error is the one reported.
 */
async function withSwitch(
  path: "account-confirmation" | "order-cancellation" | "no-delivery",
  ttl: number,
  during: () => Promise<void>,
): Promise<void> {
  const deadline = Date.now() + ttl + 30_000;
  for (;;) {
    const response = await controlRequest("PUT", path, { enabled: true, expected: false });
    if (response.ok) break;
    if (response.status !== 400 || Date.now() > deadline) {
      throw new Error(`${path}: ${response.status} ${await response.text()}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  try {
    await during();
  } finally {
    await control<boolean>("PUT", path, { enabled: false, expected: true }).catch(
      (error: unknown) => {
        console.warn(`${path}: the switch-off failed`, error);
      },
    );
  }
}

/** Runs `during` with Magento asking new customers to confirm their address (#360). */
export function withAccountConfirmation(during: () => Promise<void>): Promise<void> {
  return withSwitch("account-confirmation", ACCOUNT_CONFIRMATION_TTL_MS, during);
}

/** Runs `during` with customers allowed to cancel their orders (#401). */
export function withOrderCancellation(during: () => Promise<void>): Promise<void> {
  return withSwitch("order-cancellation", ORDER_CANCELLATION_TTL_MS, during);
}

/** Runs `during` with Magento finding no shipping method for any address (#68). */
export function withNoDelivery(during: () => Promise<void>): Promise<void> {
  return withSwitch("no-delivery", NO_DELIVERY_TTL_MS, during);
}

/**
 * A GraphQL POST to Magento, as the storefront sends a cart read (no Varnish); `headers` adds a
 * customer's `Authorization` or a visitor's `X-Forwarded-For`.
 */
export async function graphqlPost<T>(
  query: string,
  variables: Record<string, unknown> = {},
  headers: Record<string, string> = {},
): Promise<T> {
  const response = await postGraphql(query, variables, headers);
  const body = (await response.json()) as { data?: T; errors?: { message: string }[] };
  if (!response.ok || body.errors?.length || !body.data) {
    throw new Error(`GraphQL ${response.status}: ${JSON.stringify(body.errors ?? body)}`);
  }
  return body.data;
}

/** The errors Magento refuses a query with: each one's message and category. */
export async function graphqlPostErrors(
  query: string,
  variables: Record<string, unknown>,
): Promise<{ message: string; category: string | null }[]> {
  const response = await postGraphql(query, variables);
  const body = (await response.json()) as {
    errors?: { message: string; extensions?: { category?: string } }[];
  };
  return (body.errors ?? []).map((error) => ({
    message: error.message,
    category: error.extensions?.category ?? null,
  }));
}

function postGraphql(
  query: string,
  variables: Record<string, unknown>,
  headers: Record<string, string> = {},
): Promise<Response> {
  return fetch(requiredTestEnv("MAGENTO_GRAPHQL_URL"), {
    method: "POST",
    headers: {
      ...headers,
      Store: "default",
      "Content-Currency": testEnv("STORE_CURRENCY", "USD"),
      "Content-Type": "application/json",
      "X-Origin-Secret": requiredTestEnv("ORIGIN_SECRET"),
    },
    body: JSON.stringify({ query, variables }),
  });
}

/** A GraphQL GET through edge and Varnish, as the storefront sends it, answered as it is. */
export async function graphqlGetResponse(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<Response> {
  const url = new URL(requiredTestEnv("MAGENTO_GRAPHQL_URL"));
  url.searchParams.set("query", query);
  url.searchParams.set("variables", JSON.stringify(variables));
  return fetch(url, {
    headers: {
      Store: "default",
      "Content-Currency": testEnv("STORE_CURRENCY", "USD"),
      "X-Origin-Secret": requiredTestEnv("ORIGIN_SECRET"),
    },
  });
}

/** A GraphQL GET through Varnish, as the storefront sends it (spec 01, section 1). */
export async function graphqlGet<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  const response = await graphqlGetResponse(query, variables);
  const body = (await response.json()) as { data?: T; errors?: { message: string }[] };
  if (!response.ok || body.errors?.length || !body.data) {
    throw new Error(`GraphQL ${response.status}: ${JSON.stringify(body.errors ?? body)}`);
  }
  return body.data;
}
