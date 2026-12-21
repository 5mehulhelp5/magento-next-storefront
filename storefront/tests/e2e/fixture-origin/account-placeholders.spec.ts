import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";
import type { Browser, Page, ViewportSize } from "@playwright/test";

import { en } from "@/messages/en";

import { injectData, removeInjection } from "../support/fixture-origin";
import { setSessionCookie } from "../support/session";
import { loadStaticShell } from "../support/static-shell";
import { customerWishlist, WISHLIST_PAGE } from "../support/wishlist";

// The account pages' loading states against what they turn into (#554; research 19 section 3.5,
// spec 11 section 5.3.1): every page in every state a customer can have, on a full load. The static
// shell is the response held before Magento has answered, so its placeholder shows; the loaded page
// is the same URL once it has. What stands under the placeholder is the footer: it must be where it
// was, be out of view in both, or not be painted while the placeholder is up (D-189), and the
// layout-shift sum of the load must stay within spec 07's 0.01 budget. On the instant fixture origin
// the reveal often comes before first paint, so the boxes are the check that always holds the
// response. Magento's answers to a customer token are never recorded (D-057): each test signs in with
// a token of its own and injects its answers for that token alone. The address form's countries are
// the store's own cached read, answered by its recording.

const TOLERANCE = 1;
const CLS_BUDGET = 0.01;
const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
} as const;

const usd = (value: number) => ({ value, currency: "USD" });
const who = { firstname: "Anna", lastname: "Berg", email: "anna.berg@example.com" };

const address = (id: number, shipping: boolean, billing: boolean) => ({
  uid: Buffer.from(String(id)).toString("base64"),
  id,
  firstname: "Anna",
  lastname: "Berg",
  company: null,
  telephone: "5035550100",
  street: ["24 Harbour Street"],
  city: "Portland",
  region: { region_code: "OR", region: "Oregon", region_id: 49 },
  postcode: "97204",
  country_code: "US",
  default_shipping: shipping,
  default_billing: billing,
});
const BOOK = [address(1, true, false), address(2, false, true), address(3, false, false)];

const order = (index: number) => ({
  number: `0000000${40 - index}`,
  order_date: `2026-11-${20 - index} 10:00:00`,
  status: index === 0 ? "Complete" : "Processing",
  available_actions: ["REORDER"],
  total: { grand_total: usd(119.6) },
  shipping_address: { firstname: "Anna", lastname: "Berg" },
  shipments:
    index === 0
      ? [{ number: "1", tracking: [{ title: "Flat rate", number: "1Z 999 AA1 01 2345 6784" }] }]
      : [],
  credit_memos: [],
  items: [
    {
      id: "1",
      product_name: "Item",
      quantity_ordered: 1,
      quantity_canceled: 0,
      product: { sku: "SKU-1", thumbnail: null },
    },
  ],
});
const orders = (count: number, pages: number) => ({
  customer: {
    orders: {
      items: Array.from({ length: count }, (_, index) => order(index)),
      page_info: { current_page: 1, total_pages: pages },
    },
  },
});
const detail = (items: number, shipped: boolean) => ({
  customer: {
    orders: {
      items: [
        {
          ...order(shipped ? 0 : 1),
          number: "000000040",
          shipping_method: "Flat rate",
          payment_methods: [{ name: "Check / Money order" }],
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
          items: Array.from({ length: items }, (_, index) => ({
            id: String(index),
            product_name: "Fisherman Jumper",
            product_sku: "W-KNT-05-IVORY-M",
            product_url_key: null,
            quantity_ordered: 1,
            selected_options: [{ label: "Size", value: "M" }],
            prices: { price: usd(149), row_total: usd(149) },
            product: { sku: "W-KNT-05", thumbnail: null },
          })),
          total: {
            grand_total: usd(159),
            subtotal_excl_tax: usd(149),
            total_shipping: usd(10),
            total_tax: usd(0),
            discounts: [],
          },
        },
      ],
    },
  },
});
const customer = (addresses: ReturnType<typeof address>[], subscribed = true) => ({
  customer: { ...who, is_subscribed: subscribed, addresses },
});
const downloads = (count: number) => ({
  customerDownloadableProducts: {
    items: Array.from({ length: count }, (_, index) => ({
      order_increment_id: `0000000${40 - index}`,
      date: "2026-11-20 10:00:00",
      status: "available",
      remaining_downloads: "Unlimited",
      title: "Pattern Book",
      link_title: "PDF",
      link_hash: `hash${index}`,
    })),
  },
});
const wishes = (count: number) =>
  customerWishlist(
    count === 0
      ? null
      : Array.from({ length: count }, (_, index) => ({
          id: String(index + 11),
          sku: `W-${index}`,
          name: "Leather Tote",
          urlKey: `leather-tote-${index}`,
          price: 189,
          attributes: [["material", "Material", "Leather"]] as const,
        })),
  );
type Read = [operation: string, variables: Record<string, unknown>, data: unknown];
/** A page in one of its states: its reads' answers, and an element only that state shows. */
type State = { path: string; shows: string; reads: Read[] };
const LIST = { pageSize: 10, currentPage: 1 };
const RECENT = { pageSize: 3, currentPage: 1 };
const NUMBER = "000000040";

const STATES: Record<string, State> = {
  "overview-filled": {
    path: "/account",
    shows: '[data-slot="order-row"]',
    reads: [
      ["AccountCustomer", {}, customer(BOOK)],
      ["AccountOrders", RECENT, orders(2, 1)],
    ],
  },
  "overview-empty": {
    path: "/account",
    shows: '[data-slot="recent-orders"]:not(:has(li))',
    reads: [
      ["AccountCustomer", {}, customer([])],
      ["AccountOrders", RECENT, orders(0, 0)],
    ],
  },
  "orders-four": {
    path: "/account/orders",
    shows: '[data-slot="order-row"]',
    reads: [["AccountOrders", LIST, orders(4, 1)]],
  },
  "orders-one": {
    path: "/account/orders",
    shows: '[data-slot="order-row"]',
    reads: [["AccountOrders", LIST, orders(1, 1)]],
  },
  "orders-paged": {
    path: "/account/orders",
    shows: '[data-slot="order-row"]',
    reads: [["AccountOrders", LIST, orders(10, 2)]],
  },
  "orders-empty": {
    path: "/account/orders",
    shows: '[data-slot="orders-empty"]',
    reads: [["AccountOrders", LIST, orders(0, 0)]],
  },
  "order-shipped": {
    path: `/account/orders/${NUMBER}`,
    shows: '[data-slot="order-shipment"]',
    reads: [["AccountOrder", { number: NUMBER }, detail(2, true)]],
  },
  "order-open": {
    path: `/account/orders/${NUMBER}`,
    shows: '[data-slot="order"]:not(:has([data-slot="order-shipment"]))',
    reads: [["AccountOrder", { number: NUMBER }, detail(1, false)]],
  },
  "addresses-three": {
    path: "/account/addresses",
    shows: '[data-slot="address-card"]',
    reads: [["AccountCustomer", {}, customer(BOOK)]],
  },
  "addresses-one": {
    path: "/account/addresses",
    shows: '[data-slot="address-card"]',
    reads: [["AccountCustomer", {}, customer([address(1, true, true)])]],
  },
  "addresses-empty": {
    path: "/account/addresses",
    shows: '[data-slot="addresses-empty"]',
    reads: [["AccountCustomer", {}, customer([])]],
  },
  "address-edit": {
    path: "/account/addresses/1",
    shows: '[data-slot="address-form"]:not([aria-busy])',
    reads: [["AccountCustomer", {}, customer(BOOK)]],
  },
  "address-new": {
    path: "/account/addresses/new",
    shows: '[data-slot="address-form"]:not([aria-busy])',
    reads: [["AccountCustomer", {}, customer([])]],
  },
  "wishlist-four": {
    path: "/account/wishlist",
    shows: '[data-slot="wishlist-item"]',
    reads: [["CustomerWishlist", WISHLIST_PAGE, wishes(4)]],
  },
  "wishlist-one": {
    path: "/account/wishlist",
    shows: '[data-slot="wishlist-item"]',
    reads: [["CustomerWishlist", WISHLIST_PAGE, wishes(1)]],
  },
  "wishlist-empty": {
    path: "/account/wishlist",
    shows: '[data-slot="wishlist-empty"]',
    reads: [["CustomerWishlist", WISHLIST_PAGE, wishes(0)]],
  },
  "downloads-three": {
    path: "/account/downloads",
    shows: '[data-slot="download-row"]',
    reads: [["CustomerDownloads", {}, downloads(3)]],
  },
  "downloads-one": {
    path: "/account/downloads",
    shows: '[data-slot="download-row"]',
    reads: [["CustomerDownloads", {}, downloads(1)]],
  },
  "downloads-empty": {
    path: "/account/downloads",
    shows: '[data-slot="downloads-empty"]',
    reads: [["CustomerDownloads", {}, downloads(0)]],
  },
  "newsletter-on": {
    path: "/account/newsletter",
    shows: '[data-slot="newsletter"] [aria-checked="true"]',
    reads: [["AccountCustomer", {}, customer([], true)]],
  },
  "newsletter-off": {
    path: "/account/newsletter",
    shows: '[data-slot="newsletter"]:not([aria-busy]) [aria-checked="false"]',
    reads: [["AccountCustomer", {}, customer([], false)]],
  },
  profile: {
    path: "/account/profile",
    shows: "form",
    reads: [["CustomerProfile", {}, { customer: who }]],
  },
};

/** The footer's top in page coordinates, and whether it is painted. */
const footer = (page: Page) =>
  page.locator('[data-slot="footer"]').evaluate((element) => ({
    top: element.getBoundingClientRect().top + scrollY,
    painted: getComputedStyle(element).visibility === "visible",
  }));

/** What this test's customers were given, taken back after it. */
let given: [operation: string, variables: Record<string, unknown>, token: string][] = [];

test.afterEach(async () => {
  for (const injection of given) await removeInjection(...injection);
  given = [];
});

/** A customer of this test's own, signed in, with the state's answers. */
async function signedIn(
  browser: Browser,
  reads: readonly Read[],
  viewport: ViewportSize,
  javaScriptEnabled: boolean,
) {
  const token = randomUUID();
  const context = await browser.newContext({ viewport, javaScriptEnabled });
  await setSessionCookie(context, undefined, token);
  const profile: Read = ["CustomerProfile", {}, { customer: who }];
  for (const [operation, variables, data] of [profile, ...reads]) {
    given.push([operation, variables, token]);
    await injectData(operation, variables, data, 20, undefined, token);
  }
  return context;
}

async function held(browser: Browser, state: State, viewport: ViewportSize) {
  const context = await signedIn(browser, state.reads, viewport, false);
  const page = await context.newPage();
  await loadStaticShell(page, context.request, state.path, { warm: true });
  await expect(page.locator('main [aria-busy="true"]').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const box = await footer(page);
  await context.close();
  return box;
}

async function loaded(browser: Browser, state: State, viewport: ViewportSize) {
  const context = await signedIn(browser, state.reads, viewport, true);
  const page = await context.newPage();
  await page.addInitScript(() => {
    const sum = { value: 0 };
    (window as unknown as { __cls: typeof sum }).__cls = sum;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!entry.hadRecentInput) sum.value += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(state.path);
  // The state itself, not its placeholder and not another page (sign-in, "order not found").
  await expect(page.locator(`main ${state.shows}`).first()).toBeVisible();
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const box = await footer(page);
  const cls = await page.evaluate(
    () => (window as unknown as { __cls: { value: number } }).__cls.value,
  );
  await context.close();
  return { box, cls };
}

for (const [device, viewport] of Object.entries(VIEWPORTS)) {
  for (const [name, state] of Object.entries(STATES)) {
    test(`a full load of ${name} moves nothing in view (${device})`, async ({ browser }) => {
      const before = await held(browser, state, viewport);
      const after = await loaded(browser, state, viewport);
      expect.soft(after.box.painted, "the loaded page's footer is painted").toBe(true);
      const inView = Math.min(before.top, after.box.top) < viewport.height;
      const moved = before.painted && inView ? Math.abs(before.top - after.box.top) : 0;
      const where = `the footer's top: ${Math.round(before.top)} px held (${before.painted ? "painted" : "not painted"}), ${Math.round(after.box.top)} px loaded, viewport ${viewport.height} px`;
      expect.soft(moved, where).toBeLessThanOrEqual(TOLERANCE);
      expect.soft(after.cls, "the full load's layout-shift sum").toBeLessThanOrEqual(CLS_BUDGET);
    });
  }
}

test("the address form's placeholder has the fields of the store's form", async ({ browser }) => {
  // The recorded store allows many countries and requires a state for its default one, so both
  // selects show (#554: the placeholder's one blank country read as a store with one country).
  const state = STATES["address-new"]!;
  const labels = (page: Page) =>
    page.locator('[data-slot="address-form"] [data-slot="field-label"]').allTextContents();
  const shell = await signedIn(browser, state.reads, VIEWPORTS.phone, false);
  const placeholder = await shell.newPage();
  await loadStaticShell(placeholder, shell.request, state.path, { warm: true });
  const drawn = await labels(placeholder);
  await shell.close();
  const live = await signedIn(browser, state.reads, VIEWPORTS.phone, true);
  const page = await live.newPage();
  await page.goto(state.path);
  await expect(page.locator('[data-slot="address-form"]:not([aria-busy])')).toBeVisible();
  expect(drawn).toEqual(await labels(page));
  expect(drawn).toEqual(expect.arrayContaining([en.address.country, en.address.state]));
  await live.close();
});

test("the newsletter's switch is neither on nor off while the choice is read", async ({
  browser,
}) => {
  const state = STATES["newsletter-on"]!;
  const context = await signedIn(browser, state.reads, VIEWPORTS.phone, false);
  const page = await context.newPage();
  await loadStaticShell(page, context.request, state.path, { warm: true });
  const newsletter = page.locator('[data-slot="newsletter"]');
  await expect(newsletter).toHaveAttribute("aria-busy", "true");
  await expect(newsletter.locator('[role="switch"], [aria-checked]')).toHaveCount(0);
  await expect(newsletter.getByText(en.account.newsletter)).toBeVisible();
  await context.close();
});

test("leaving an account page while it is read leaves the next page's footer painted", async ({
  browser,
}) => {
  // The router keeps the page left behind mounted and hidden, its placeholder still drawn.
  const state = STATES["orders-four"]!;
  const context = await signedIn(browser, state.reads, VIEWPORTS.desktop, true);
  const page = await context.newPage();
  await page.goto("/account/profile");
  await expect(page.locator('[data-slot="footer"]')).toBeVisible();
  // The navigation's own request never answers; its prefetch does, so the placeholder shows.
  let release = () => {};
  const never = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (url) => url.pathname === state.path,
    async (route) => {
      if (!route.request().headers()["next-router-prefetch"]) await never;
      await route.continue().catch(() => {});
    },
  );
  const link = page.locator(`[data-slot="account-menu"]:visible a[href="${state.path}"]`);
  // The page's own segment, which holds the placeholder; the route tree comes before it.
  const prefetched = page.waitForResponse(
    (response) =>
      response.url().includes(state.path) &&
      (response.request().headers()["next-router-segment-prefetch"] ?? "").endsWith("__PAGE__"),
  );
  await link.hover();
  await prefetched;
  await link.click();
  await expect(page.locator("main:visible [data-footer-waits]")).toBeVisible();
  await expect(page.locator('[data-slot="footer"]')).not.toBeVisible();

  await page.locator('[data-slot="account-menu"]:visible a[href="/account/profile"]').click();
  await expect(page).toHaveURL(/\/account\/profile$/);
  await expect(page.locator('main[data-account="profile"]')).toBeVisible();
  // Still in the document, or this test proves nothing.
  await expect(page.locator("main [data-footer-waits]")).toHaveCount(1);
  await expect(page.locator('[data-slot="footer"]')).toBeVisible();
  release();
  await context.close();
});
