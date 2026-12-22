import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

import { ACCOUNT_STATES } from "../../design/interactions/account-states";
import { lookupNotFound, SETUP } from "../../design/interactions/setup";
import { setCartCookie } from "../support/cart";
import { injectData, injectErrors, removeInjection } from "../support/fixture-origin";
import {
  boardOrder,
  cancellationInput,
  cancellationPath,
  holdBoardOrder,
  offerCancellation,
  ownCancellationLink,
} from "../support/guest-order";
import { hydrated } from "../support/hydration";
import { setSessionCookie } from "../support/session";

// Spec 07 section 10, checks 1 and 2 (P7-8, #82): every page template, in light and dark, at 360, 768 and 1280 px. axe on the whole page (the design tests run it per region of a
// board's own state), the heading outline, and no sideways scroll, with the page's own text and with
// every text longer.

const WIDTHS = [360, 768, 1280];
const DOWNLOADS_TOKEN = "e2e-templates-downloads-token";

type Template = {
  name: string;
  route: string;
  prepare?: (context: BrowserContext) => Promise<void>;
  /** Shown once the page's request-time parts have arrived. */
  ready?: string;
  /** The design tests' steps that bring the page into the state (`interactions/setup.ts`). */
  setup?: string[];
  /** The same, for a state whose answers are this file's own. */
  steps?: (page: Page) => Promise<void>;
  /** A test page of a board's panels, which is no page of its own: no `h1` to ask for. */
  panels?: true;
};

const account = (state: string) => (context: BrowserContext) => ACCOUNT_STATES[state]!(context);

async function downloads(context: BrowserContext) {
  await setSessionCookie(context, undefined, DOWNLOADS_TOKEN);
  await removeInjection("CustomerDownloads", {}, DOWNLOADS_TOKEN);
  const item = {
    order_increment_id: "000000041",
    date: "2026-12-01 10:00:00",
    status: "available",
    remaining_downloads: "3",
    title: "Linen pattern",
    link_title: "Sizes 34-40",
    link_hash: "MC4xMjM0NTYgMTcwMDAwMDAwMDEyMzQ1Ng,,",
  };
  await injectData(
    "CustomerDownloads",
    {},
    { customerDownloadableProducts: { items: [item] } },
    20,
    undefined,
    DOWNLOADS_TOKEN,
  );
}

const TEMPLATES: Template[] = [
  { name: "home", route: "/" },
  { name: "category", route: "/women/clothing", ready: '[data-slot="product-card"]' },
  { name: "refined category", route: "/women/clothing?color=4" },
  { name: "category, nothing matches", route: "/women/clothing?category_uid=OQ%3D%3D&color=22" },
  { name: "configurable product", route: "/linen-wrap-dress?size=31&color=10" },
  { name: "sold out product", route: "/e2e-soldout" },
  { name: "bundle", route: "/weekend-capsule-set" },
  { name: "downloadable", route: "/chore-jacket-sewing-pattern" },
  { name: "grouped", route: "/sock-trio" },
  { name: "virtual", route: "/alterations-service" },
  { name: "search", route: "/search" },
  { name: "search results", route: "/search?q=linen" },
  { name: "search, no results", route: "/search?q=qqzzxx" },
  {
    name: "cart",
    route: "/cart",
    prepare: (context) => setCartCookie(context, "e2e-board-cart"),
    ready: 'main [data-slot="cart-line"]',
  },
  { name: "empty cart", route: "/cart", ready: '[data-slot="cart-empty"]' },
  { name: "CMS page", route: "/terms-and-conditions" },
  { name: "CMS blocks", route: "/default/e2e/cms-acceptance.test" },
  { name: "contact", route: "/contact" },
  { name: "not found", route: "/e2e-no-such-page" },
  { name: "error", route: "/default/e2e/error-board.test" },
  { name: "sign in", route: "/sign-in" },
  { name: "register", route: "/register" },
  { name: "forgot password", route: "/forgot-password" },
  { name: "new password", route: "/customer/account/createPassword/" },
  { name: "signed out", route: "/signed-out" },
  { name: "newsletter confirmed", route: "/newsletter/confirmed" },
  { name: "newsletter link failed", route: "/newsletter/link-failed" },
  { name: "newsletter link invalid", route: "/newsletter/link-invalid" },
  { name: "newsletter unsubscribed", route: "/newsletter/unsubscribed" },
  { name: "account", route: "/account", prepare: account("overview") },
  {
    name: "orders",
    route: "/account/orders",
    prepare: account("orders"),
    ready: '[data-slot="orders"]:not([aria-busy])',
  },
  { name: "no orders", route: "/account/orders", prepare: account("orders-empty") },
  { name: "order", route: "/account/orders/00000000031", prepare: account("order") },
  { name: "addresses", route: "/account/addresses", prepare: account("addresses") },
  { name: "address form", route: "/account/addresses/2", prepare: account("addresses") },
  { name: "new address", route: "/account/addresses/new", prepare: account("addresses") },
  { name: "profile", route: "/account/profile", prepare: account("profile") },
  { name: "newsletter settings", route: "/account/newsletter", prepare: account("profile") },
  {
    name: "wishlist",
    route: "/account/wishlist",
    prepare: account("wishlist"),
    ready: '[data-slot="wishlist"]:not([aria-busy])',
  },
  {
    name: "downloads",
    route: "/account/downloads",
    prepare: downloads,
    ready: '[data-slot="downloads"]:not([aria-busy])',
  },
];

// guest-order.spec.ts runs beside this file, and holds the board's order and looks it up too.
const guestOrder = (context: BrowserContext) =>
  holdBoardOrder(context, boardOrder(), 20, "0:3:e2e-templates-order-token");
const lookupRefused = (page: Page) =>
  lookupNotFound(page, {
    number: "000000043",
    email: "templates@example.com",
    lastname: "Berg",
  });

const ASKED = ownCancellationLink(8201);
const CANCELED = ownCancellationLink(8202);
const UNANSWERED = ownCancellationLink(8203);
const cancellation = '[data-slot="guest-cancellation"]:not([aria-busy])';

const boardQuote = (context: BrowserContext) => setCartCookie(context, "e2e-board-cart");

const CHECKOUT_TEMPLATES: Template[] = [
  {
    name: "checkout, contact with a refused field",
    route: "/checkout",
    prepare: boardQuote,
    setup: ["fill-checkout-address"],
  },
  {
    name: "checkout, delivery",
    route: "/checkout",
    prepare: boardQuote,
    setup: ["open-checkout-delivery"],
  },
  {
    name: "checkout, payment",
    route: "/checkout",
    prepare: boardQuote,
    setup: ["open-checkout-payment"],
  },
  {
    name: "checkout, step 1 states",
    route: "/default/e2e/checkout-states.test",
    setup: ["open-checkout-sign-in-refused"],
    panels: true,
  },
  {
    name: "checkout, delivery and payment states",
    route: "/default/e2e/checkout-delivery-states.test",
    panels: true,
  },
  {
    name: "checkout, placement states",
    route: "/default/e2e/checkout-placement-states.test",
    panels: true,
  },
  {
    name: "confirmation",
    route: "/checkout/confirmation/00000000042",
    prepare: guestOrder,
    ready: '[data-slot="confirmation"]:not([aria-busy])',
  },
  {
    name: "confirmation without the order's cookie",
    route: "/checkout/confirmation/00000000043",
    ready: '[data-slot="confirmation-find"]',
  },
  { name: "guest order lookup", route: "/sales/guest/view", steps: lookupRefused },
  {
    name: "guest order",
    route: "/sales/guest/view?order=00000000042",
    prepare: guestOrder,
    ready: '[data-slot="order"]:not([aria-busy])',
  },
  {
    name: "guest cancellation",
    route: cancellationPath(ASKED),
    prepare: () => offerCancellation("open", 20, ASKED),
    ready: cancellation,
  },
  {
    name: "guest cancellation, no answer",
    route: cancellationPath(UNANSWERED),
    prepare: () => offerCancellation("open", 20, UNANSWERED),
    ready: cancellation,
    steps: async (page) => {
      await injectErrors("ConfirmGuestOrderCancel", cancellationInput(UNANSWERED), [
        { message: "Internal server error" },
      ]);
      const button = page.locator(cancellation).getByRole("button");
      await hydrated(button);
      await button.click();
      await page.locator(cancellation).getByRole("alert").waitFor();
    },
  },
  {
    name: "guest cancellation, canceled",
    route: cancellationPath(CANCELED),
    prepare: () => offerCancellation("canceled", 20, CANCELED),
    ready: `${cancellation} [role="status"]`,
  },
  {
    name: "guest cancellation, a link that no longer works",
    route: "/sales/guest/view/?action=cancel",
    ready: `${cancellation} [role="alert"]`,
  },
];

async function open(context: BrowserContext, template: Template): Promise<Page> {
  // As in the design tests: a prefetch asks for pages the fixture origin has no recording of.
  await context.route("**/*", (route) =>
    route.request().headers()["next-router-prefetch"] ? route.abort() : route.fallback(),
  );
  await template.prepare?.(context);
  const page = await context.newPage();
  await page.goto(template.route);
  if (template.ready)
    await page.locator(template.ready).filter({ visible: true }).first().waitFor();
  await page.waitForLoadState("networkidle");
  for (const step of template.setup ?? []) await SETUP[step]!(page);
  await template.steps?.(page);
  // A colour still in transition when the scheme changes reads as a contrast failure.
  await page.addStyleTag({ content: "*, ::before, ::after { transition: none !important }" });
  return page;
}

/** The panels of a test page are no page's outline, so its heading order is not asked for. */
async function axeFailures(page: Page, outline: boolean): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter(
      ({ id, impact }) =>
        impact === "serious" || impact === "critical" || (outline && id === "heading-order"),
    )
    .flatMap(({ id, nodes }) => nodes.map((node) => `${id}: ${node.target.join(" ")}`));
}

/** How far the page scrolls sideways, and what sticks out of it. */
const sideways = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    if (scrollWidth <= clientWidth) return [];
    const wide = [...document.querySelectorAll("body *")]
      .filter((element) => element.getBoundingClientRect().right > clientWidth + 1)
      .slice(-4)
      .map((element) => `${element.tagName} "${element.textContent!.trim().slice(0, 40)}"`);
    return [`${scrollWidth - clientWidth} px`, ...wide];
  });

/** Every text as a longer language writes it: a short label twice over, a longer one by 40 %. */
const lengthen = (page: Page) =>
  page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    while (walker.nextNode()) texts.push(walker.currentNode as Text);
    for (const text of texts) {
      const value = text.data.trim();
      if (!/[a-z]{3}/i.test(value) || text.parentElement?.closest("script, style, svg")) continue;
      const more = value.length <= 12 ? value : value.slice(0, Math.ceil(value.length * 0.4));
      text.data = `${text.data} ${more}`;
    }
  });

for (const template of [...TEMPLATES, ...CHECKOUT_TEMPLATES]) {
  test(`${template.name}: axe, headings and no sideways scroll`, async ({ context }) => {
    test.slow();
    const page = await open(context, template);
    if (!template.panels) {
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    }
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        expect
          .soft(await axeFailures(page, !template.panels), `axe, ${width} px, ${colorScheme}`)
          .toEqual([]);
      }
      expect.soft(await sideways(page), `sideways scroll, ${width} px`).toEqual([]);
    }
    await lengthen(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      expect.soft(await sideways(page), `longer text, ${width} px`).toEqual([]);
    }
  });
}
