import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { injectData } from "../support/fixture-origin";
import { setSessionCookie } from "../support/session";
import { loadStaticShell } from "../support/static-shell";
import { customerWishlist, WISHLIST_PAGE } from "../support/wishlist";

const OUT = process.env.MEASURE_OUT;
const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1440, height: 900 },
} as const;

const usd = (value: number) => ({ value, currency: "USD" });
const who = { firstname: "Anna", lastname: "Berg", email: "anna.berg@example.com" };

const address = (id: number, shipping: boolean, billing: boolean) => ({
  uid: Buffer.from(String(id)).toString("base64"),
  id,
  ...{ firstname: "Anna", lastname: "Berg", company: null, telephone: "5035550100" },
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
            ...{ firstname: "Anna", lastname: "Berg", company: null },
            ...{ street: ["24 Harbour Street"], city: "Portland", region: "OR" },
            ...{ postcode: "97204", country_code: "US" },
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
const FORM = (
  JSON.parse(
    readFileSync("tests/fixtures/origin/AddressForm/00381e302c62d310.json", "utf8"),
  ) as { response: { data: unknown } }
).response.data;

type Read = [operation: string, variables: Record<string, unknown>, data: unknown];
const LIST = { pageSize: 10, currentPage: 1 };
const RECENT = { pageSize: 3, currentPage: 1 };
const NUMBER = "000000040";

const STATES: Record<string, { path: string; reads: Read[] }> = {
  "overview-filled": {
    path: "/account",
    reads: [["AccountCustomer", {}, customer(BOOK)], ["AccountOrders", RECENT, orders(2, 1)]],
  },
  "overview-empty": {
    path: "/account",
    reads: [["AccountCustomer", {}, customer([])], ["AccountOrders", RECENT, orders(0, 0)]],
  },
  "orders-four": { path: "/account/orders", reads: [["AccountOrders", LIST, orders(4, 1)]] },
  "orders-one": { path: "/account/orders", reads: [["AccountOrders", LIST, orders(1, 1)]] },
  "orders-paged": { path: "/account/orders", reads: [["AccountOrders", LIST, orders(10, 2)]] },
  "orders-empty": { path: "/account/orders", reads: [["AccountOrders", LIST, orders(0, 0)]] },
  "order-shipped": {
    path: `/account/orders/${NUMBER}`,
    reads: [["AccountOrder", { number: NUMBER }, detail(2, true)]],
  },
  "order-open": {
    path: `/account/orders/${NUMBER}`,
    reads: [["AccountOrder", { number: NUMBER }, detail(1, false)]],
  },
  "addresses-three": { path: "/account/addresses", reads: [["AccountCustomer", {}, customer(BOOK)]] },
  "addresses-one": {
    path: "/account/addresses",
    reads: [["AccountCustomer", {}, customer([address(1, true, true)])]],
  },
  "addresses-empty": { path: "/account/addresses", reads: [["AccountCustomer", {}, customer([])]] },
  "address-edit": {
    path: "/account/addresses/1",
    reads: [["AccountCustomer", {}, customer(BOOK)], ["AddressForm", {}, FORM]],
  },
  "address-new": {
    path: "/account/addresses/new",
    reads: [["AccountCustomer", {}, customer([])], ["AddressForm", {}, FORM]],
  },
  "wishlist-four": {
    path: "/account/wishlist",
    reads: [["CustomerWishlist", WISHLIST_PAGE, wishes(4)]],
  },
  "wishlist-one": {
    path: "/account/wishlist",
    reads: [["CustomerWishlist", WISHLIST_PAGE, wishes(1)]],
  },
  "wishlist-empty": {
    path: "/account/wishlist",
    reads: [["CustomerWishlist", WISHLIST_PAGE, wishes(0)]],
  },
  "downloads-three": {
    path: "/account/downloads",
    reads: [["CustomerDownloads", {}, downloads(3)]],
  },
  "downloads-one": { path: "/account/downloads", reads: [["CustomerDownloads", {}, downloads(1)]] },
  "downloads-empty": {
    path: "/account/downloads",
    reads: [["CustomerDownloads", {}, downloads(0)]],
  },
  "newsletter-on": {
    path: "/account/newsletter",
    reads: [["AccountCustomer", {}, customer([], true)]],
  },
  "newsletter-off": {
    path: "/account/newsletter",
    reads: [["AccountCustomer", {}, customer([], false)]],
  },
  profile: { path: "/account/profile", reads: [["CustomerProfile", {}, { customer: who }]] },
};

const boxes = (page: Page) =>
  page.evaluate(() => {
    const box = (e: Element) => {
      const r = e.getBoundingClientRect();
      return [r.x, r.y + scrollY, r.width, r.height].map((n) => Math.round(n * 10) / 10);
    };
    const footer = document.querySelector('[data-slot="footer"]')!;
    return {
      footer: box(footer)[1],
      painted: getComputedStyle(footer).visibility === "visible",
      main: [...document.querySelectorAll("main [data-slot]:not([data-slot=placeholder])")]
        .filter((e) => (e as HTMLElement).offsetParent)
        .map((e) => [(e as HTMLElement).dataset.slot, ...box(e)].join(" ")),
    };
  });

async function context(browser: Browser, state: string, viewport: object, js: boolean) {
  const token = randomUUID();
  const made = await browser.newContext({ viewport: viewport as never, javaScriptEnabled: js });
  await setSessionCookie(made, undefined, token);
  for (const [operation, variables, data] of [
    ["CustomerProfile", {}, { customer: who }] as Read,
    ...STATES[state]!.reads,
  ])
    await injectData(operation, variables, data, 20, token);
  return made;
}

for (const state of Object.keys(STATES)) {
  for (const [device, viewport] of Object.entries(VIEWPORTS)) {
    test(`${state} ${device}`, async ({ browser }) => {
      const path = STATES[state]!.path;
      const shell = await context(browser, state, viewport, false);
      const held = await shell.newPage();
      await loadStaticShell(held, shell.request, path, { warm: true });
      await held.evaluate(() => document.fonts.ready);
      const before = await boxes(held);
      const live = await context(browser, state, viewport, true);
      const page = await live.newPage();
      await page.addInitScript(() => {
        const sum = { value: 0 };
        (window as unknown as { __cls: typeof sum }).__cls = sum;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as (PerformanceEntry & { value: number })[])
            sum.value += e.value;
        }).observe({ type: "layout-shift", buffered: true });
      });
      await page.goto(path);
      await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(700);
      const after = await boxes(page);
      const cls = await page.evaluate(
        () => (window as unknown as { __cls: { value: number } }).__cls.value,
      );
      if (OUT) {
        mkdirSync(OUT, { recursive: true });
        await held.screenshot({ path: `${OUT}/${state}-${device}-held.png` });
        await page.screenshot({ path: `${OUT}/${state}-${device}-loaded.png` });
        writeFileSync(
          `${OUT}/${state}-${device}.json`,
          JSON.stringify({ before, after, cls }, null, 1),
        );
      }
      await shell.close();
      await live.close();
    });
  }
}
