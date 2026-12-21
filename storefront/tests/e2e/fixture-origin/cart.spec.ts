import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";
import { failOnCspViolations } from "../support/csp";
import { injectCouponRefusal, injectData, injectErrors } from "../support/fixture-origin";
import { fixtures, recording } from "../support/magento";

const watchContext = failOnCspViolations(test);

// The cart's states as the Cart boards draw them (P5-1), against the fixture origin's recordings of
// Shubo_E2eFixtures' board carts: each has a fixed masked ID, so the recordings are the same from
// run to run. These are also the states the design tests load (design/manifest.ts). While recording,
// the board carts are put back first, since the drawer's tests add to them.

test.beforeAll(async () => {
  if (recording()) {
    // Its own carts only: the type specs beside it add to theirs.
    await fixtures.resetCarts([
      "e2e-board-cart",
      "e2e-board-cart-nocoupon",
      "e2e-board-updating",
      "e2e-board-drawer",
    ]);
  }
});

const drawer = (page: Page) => page.locator('[data-slot="cart-drawer"]');
const lines = (page: Page) => page.locator('[data-slot="cart-line"]');
/** The cart's three board lines, newest first. */
const BOARD_LINES = ["Linen Wrap Dress", "Wool Mini Skirt", "E2E Low stock"];
/** The Linen Wrap Dress with Olive and S chosen (the demo catalogue's option IDs). */
const DRESS = "/linen-wrap-dress?color=10&size=31";

async function addFromBuyBox(page: Page) {
  const button = page.locator('[data-slot="add-to-cart"]:visible');
  await expect(button).toBeEnabled();
  await button.click();
  await expect(drawer(page).locator('[data-slot="cart-announcement"]')).toBeVisible();
  await expect(drawer(page).locator('[data-slot="cart-line"][data-pending]')).toHaveCount(0);
}

test("the cart page shows Magento's lines, a line that needs attention and the coupon", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  await page.goto("/cart");
  await expect(lines(page)).toHaveCount(3);
  for (const [index, name] of BOARD_LINES.entries()) {
    await expect(lines(page).nth(index)).toContainText(name);
  }
  await expect(lines(page).first()).toContainText("Colour: Olive");
  await expect(lines(page).first()).toContainText("$129.00 each");
  await expect(page.locator('[data-slot="cart-attention"]')).toHaveText(en.cart.attention);
  await expect(lines(page).nth(2).getByRole("alert")).toHaveText("Not enough items for sale");
  await expect(page.getByRole("button", { name: en.cart.checkout })).toBeDisabled();
  await expect(page.getByText(en.cart.checkoutBlocked)).toBeVisible();
  const summary = page.locator('[data-slot="cart-summary"]');
  await expect(
    summary.getByRole("button", { name: en.cart.removeCode.replace("{code}", "WELCOME10") }),
  ).toBeVisible();
  await expect(summary.locator('[data-slot="cart-totals"]')).toContainText("$244.00");
  await expect(summary.locator('[data-slot="cart-totals"]')).toContainText("−$24.40");
  await expect(page.locator('[data-slot="cart-total"]')).toHaveText("$219.60");
  await expect(page.locator('[data-slot="cart-count"]')).toHaveText("4");
});

test("a refused coupon shows Magento's message under the field", async ({ page, context }) => {
  await setCartCookie(context, "e2e-board-cart-nocoupon");
  await page.goto("/cart");
  await injectCouponRefusal("e2e-board-cart-nocoupon", "SUMMER15");
  const form = page.locator('[data-slot="coupon-form"]');
  await form.getByRole("textbox").fill("SUMMER15");
  await form.getByRole("button", { name: en.cart.apply }).click();
  await expect(form.getByRole("alert")).toHaveText(
    "The coupon code isn't valid. Verify the code and try again.",
  );
  await expect(form.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator('[data-slot="cart-total"]')).toHaveText("$244.00");
});

test("an empty discount code says so under the field and sends nothing (#348)", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart-nocoupon");
  await page.goto("/cart");
  // Counted from here: the page's own cart summary action runs once it has loaded.
  await page.waitForLoadState("networkidle");
  const form = page.locator('[data-slot="coupon-form"]');
  const actions: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.headers()["next-action"])
      actions.push(request.url());
  });
  const field = form.getByRole("textbox", { name: en.cart.discountCode });
  await form.getByRole("button", { name: en.cart.apply }).click();
  await expect(form.getByRole("alert")).toHaveText(en.cart.codeRequired);
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeFocused();
  await field.fill("SUMMER15");
  await expect(form.getByRole("alert")).toHaveCount(0);
  await expect(field).not.toHaveAttribute("aria-invalid");
  expect(actions).toEqual([]);
});

test("the buy box's quantity stepper takes buttons, arrow keys and a typed quantity (#348)", async ({
  page,
}) => {
  // A product with no "only n left", so the stepper can go above 2.
  await page.goto("/e2e-simple");
  const stepper = page.locator('[data-slot="buy-box"]:visible [data-slot="quantity-stepper"]');
  const field = stepper.getByRole("textbox", { name: en.product.quantity });
  const decrease = stepper.getByRole("button", { name: en.cart.decrease });
  const increase = stepper.getByRole("button", { name: en.cart.increase });
  await expect(page.locator('[data-slot="add-to-cart"]:visible')).toBeEnabled();
  await expect(field).toHaveValue("1");
  await expect(decrease).toBeDisabled();
  await increase.click();
  await expect(field).toHaveValue("2");
  await expect(decrease).toBeEnabled();
  await field.focus();
  await page.keyboard.press("ArrowUp");
  await expect(field).toHaveValue("3");
  await page.keyboard.press("ArrowDown");
  await expect(field).toHaveValue("2");
  await field.fill("5");
  await page.keyboard.press("Enter");
  await expect(field).toHaveValue("5");
  // An empty field puts the quantity back when it loses focus.
  await field.fill("");
  await page.keyboard.press("Tab");
  await expect(field).toHaveValue("5");
  // The buttons stay in the tab order, as before the stepper moved onto NumberField.
  await expect(increase).toBeFocused();
});

test("an empty cart shows the categories and new products", async ({ page }) => {
  await page.goto("/cart");
  // Only the visible copy: the streamed one can still sit in React's hidden segment (#361).
  const empty = page.locator('[data-slot="cart-empty"]:visible');
  await expect(empty.getByRole("heading", { level: 2, name: en.cart.empty })).toBeVisible();
  await expect(empty.getByRole("navigation", { name: en.cart.categories })).toBeVisible();
  await expect(empty.locator('[data-slot="product-card"]')).toHaveCount(4);
  await expect(page.locator('[data-slot="cart-count"]')).toHaveText("0");
});

test("Add to cart opens the drawer with the line, Magento's totals and the coupon (D-087)", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-drawer");
  await page.goto(DRESS);
  await addFromBuyBox(page);
  await expect(drawer(page).locator('[data-slot="cart-announcement"]')).toHaveText(
    en.cart.added.replace("{product}", "Linen Wrap Dress, S, Olive"),
  );
  await expect(lines(page)).toHaveCount(3);
  await expect(lines(page).first()).toHaveAttribute("data-added", "true");
  await expect(drawer(page).locator('[data-slot="cart-drawer-count"]')).toHaveText("4 items");
  await expect(page.locator('[data-slot="cart-total"]')).toHaveText("$219.60");
  await expect(page.locator('[data-slot="cart-count"]')).toHaveText("4");
});

test("while a change is on its way the totals read Updating… and Checkout waits", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-updating");
  await page.goto(DRESS);
  await addFromBuyBox(page);
  await expect(lines(page).nth(2).getByRole("alert")).toHaveText("Not enough items for sale");
  await page.route("**/*", (route) =>
    route.request().method() === "POST" && route.request().headers()["next-action"]
      ? new Promise(() => {})
      : route.fallback(),
  );
  const second = lines(page).nth(1);
  await second.getByRole("button", { name: en.cart.increase }).click();
  await second.getByRole("button", { name: en.cart.increase }).click();
  await expect(second.locator('[data-slot="quantity-value"]')).toHaveValue("3");
  await expect(second.locator('[data-slot="cart-line-total"]')).toHaveText(en.cart.updatingFigure);
  await expect(second.getByRole("status", { name: en.cart.updating })).toBeVisible();
  await expect(page.locator('[data-slot="cart-total"]')).toHaveText(en.cart.updatingFigure);
  await expect(drawer(page).getByRole("button", { name: en.cart.checkout })).toBeDisabled();
});

test("removing the last line leaves the empty drawer", async ({ page }) => {
  await page.goto("/e2e-simple");
  await addFromBuyBox(page);
  await drawer(page)
    .getByRole("button", { name: en.cart.removeLine.replace("{name}", "E2E Simple") })
    .click();
  await expect(drawer(page).locator('[data-slot="cart-drawer-empty"]')).toBeVisible();
  await expect(drawer(page).getByRole("heading", { name: en.cart.empty })).toBeVisible();
  await expect(drawer(page).locator('[data-slot="cart-drawer-count"]')).toHaveText("0 items");
});

/** The layout-shift budget (spec 07 section 7). */
const SHIFT_BUDGET = 0.01;
/** How long the add's answer is held: Magento's add took 370–517 ms on staging (#546, #584). */
const ANSWER_HELD_MS = 800;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };

type Shift = { value: number; sources: string[] };

/**
 * A page of the board cart with its Server Actions held: the page's own read of the cart
 * (`readMs`) and every later one, the add (`addMs`). Layout shifts are collected from the moment
 * the page is loaded. The drawer draws no notice for an add (#546, version A: the line's tint and
 * the count say it), so what is measured is the whole drawer as the shopper sees it.
 */
async function heldPage(
  browser: Browser,
  options: typeof PHONE,
  { readMs, addMs }: { readMs: number; addMs: number },
) {
  // While recording, the board cart is Magento's, and the drawer tests before this one added to
  // it: each starts from the cart's own two lines again, as the recordings have it.
  if (recording()) await fixtures.resetCarts(["e2e-board-drawer"]);
  const context = await browser.newContext(options);
  await watchContext(context);
  await setCartCookie(context, "e2e-board-drawer");
  const page = await context.newPage();
  let first = true;
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || !request.headers()["next-action"]) return route.fallback();
    const held = first ? readMs : addMs;
    first = false;
    await new Promise((resolve) => setTimeout(resolve, held));
    await route.fallback();
  });
  await page.addInitScript(() => {
    const shifts: Shift[] = [];
    Object.assign(window, { __shifts: shifts });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        sources: { node: Node | null }[];
      }[]) {
        shifts.push({
          value: entry.value,
          sources: entry.sources.map((source) =>
            source.node instanceof Element
              ? (source.node.closest("[data-slot]")?.getAttribute("data-slot") ?? "?")
              : "?",
          ),
        });
      }
    }).observe({ type: "layout-shift" });
  });
  return { context, page };
}

/** The layout shifts since the drawer opened, once two more frames have reported theirs. */
async function shiftsSince(page: Page, from: number): Promise<Shift[]> {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const shifts = await page.evaluate(() => (window as unknown as { __shifts: Shift[] }).__shifts);
  return shifts.slice(from);
}

for (const [name, options] of [
  ["a phone", PHONE],
  ["the desktop", DESKTOP],
] as const) {
  test(`the drawer opens on Add to cart with the cart's lines, and Magento's answer moves nothing, on ${name} (#584)`, async ({
    browser,
  }) => {
    const { context, page } = await heldPage(browser, options, {
      readMs: 0,
      addMs: ANSWER_HELD_MS,
    });
    try {
      await page.goto(DRESS);
      // The page's own read has answered: the badge shows the cart's count.
      await expect(page.locator('[data-slot="cart-count"]').first()).toHaveText("3");
      await page.locator('[data-slot="add-to-cart"]:visible').click();
      // At once: the line being added on top of the cart's two, its figures "Updating…".
      await expect(lines(page)).toHaveCount(3);
      await expect(lines(page).first()).toHaveAttribute("data-pending", "true");
      await expect(page.locator('[data-slot="cart-total"]')).toHaveText(en.cart.updatingFigure);
      const before = await drawer(page).locator('[data-slot="coupon"]').boundingBox();
      const opened = (await shiftsSince(page, 0)).length;
      await expect(drawer(page).locator('[data-slot="cart-line"][data-pending]')).toHaveCount(0);
      await expect(page.locator('[data-slot="cart-total"]')).toHaveText("$219.60");
      const after = await drawer(page).locator('[data-slot="coupon"]').boundingBox();
      expect(before, "the coupon has a box while the add waits").not.toBeNull();
      expect(after, "the coupon has a box once it has answered").not.toBeNull();
      expect.soft(after?.y, "the coupon under the lines stays where it was").toBe(before?.y);
      const shifts = await shiftsSince(page, opened);
      const total = shifts.reduce((sum, entry) => sum + entry.value, 0);
      expect(total, `layout shifts: ${JSON.stringify(shifts)}`).toBeLessThanOrEqual(SHIFT_BUDGET);
    } finally {
      await context.close();
    }
  });
}

/** The board cart's add of the dress (Olive, S), as the buy box sends it. */
const DRESS_ADD = {
  cartId: "e2e-board-drawer",
  items: [
    {
      sku: "W-DRS-01",
      quantity: 1,
      selected_options: ["Y29uZmlndXJhYmxlLzEzOC8zMQ==", "Y29uZmlndXJhYmxlLzkzLzEw"],
    },
  ],
};

/** Magento's refusal of the dress's add for stock, the board cart as it was (a refusal is never recorded). */
async function injectAddRefusal() {
  const recorded = path.resolve("tests/fixtures/origin/Cart/b4aaaf2f022ef7f2.json");
  const { cart } = (
    JSON.parse(readFileSync(recorded, "utf8")) as { response: { data: { cart: unknown } } }
  ).response.data;
  await injectData("AddToCart", DRESS_ADD, {
    addProductsToCart: {
      user_errors: [{ code: "INSUFFICIENT_STOCK", message: "The requested qty is not available" }],
      cart,
    },
  });
}

for (const [name, options] of [
  ["a phone", PHONE],
  ["the desktop", DESKTOP],
] as const) {
  test(`a refused add keeps its line's place with Magento's message until Dismiss, within the shift budget, on ${name} (#546)`, async ({
    browser,
  }) => {
    const { context, page } = await heldPage(browser, options, {
      readMs: 0,
      addMs: ANSWER_HELD_MS,
    });
    try {
      await injectAddRefusal();
      await page.goto(DRESS);
      await expect(page.locator('[data-slot="cart-count"]').first()).toHaveText("3");
      await page.locator('[data-slot="add-to-cart"]:visible').click();
      await expect(lines(page).first()).toHaveAttribute("data-pending", "true");
      const opened = (await shiftsSince(page, 0)).length;
      const refused = drawer(page).locator('[data-slot="cart-line-refused"]');
      await expect(refused.getByRole("alert")).toHaveText(
        en.cart.notAdded.replace("{message}", "The requested qty is not available"),
      );
      // The cart's own lines follow, unchanged; no "Added" is said.
      await expect(lines(page)).toHaveCount(2);
      await expect(drawer(page).locator('[data-slot="cart-announcement"]')).toHaveCount(0);
      await expect(page.locator('[data-slot="cart-count"]').first()).toHaveText("3");
      // The board's refused line is 12 px taller than the pending one (its Dismiss row), so what is
      // under it moves by that much: inside the budget for unexpected shifts (#584), measured below.
      const shifts = await shiftsSince(page, opened);
      const total = shifts.reduce((sum, entry) => sum + entry.value, 0);
      console.log(`refused add, layout shift ${total.toFixed(4)}`);
      expect(total, `layout shifts: ${JSON.stringify(shifts)}`).toBeLessThanOrEqual(SHIFT_BUDGET);
      await refused
        .getByRole("button", { name: en.cart.dismissLine.replace("{name}", "Linen Wrap Dress") })
        .click();
      await expect(refused).toHaveCount(0);
      await expect(lines(page)).toHaveCount(2);
      // Dismiss went with its line: focus is on the drawer, not on the page behind it.
      await expect(drawer(page)).toBeFocused();
    } finally {
      await context.close();
    }
  });
}

test("a refused add before the page has read the cart shows its line and View cart, not an empty cart (#546)", async ({
  browser,
}) => {
  if (recording()) await fixtures.resetCarts(["e2e-board-drawer"]);
  const context = await browser.newContext(DESKTOP);
  await watchContext(context);
  await setCartCookie(context, "e2e-board-drawer");
  const page = await context.newPage();
  // The page's own read of the cart fails; the add then reaches a Magento that errs.
  let first = true;
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || !request.headers()["next-action"]) return route.fallback();
    if (first) {
      first = false;
      return route.abort();
    }
    return route.fallback();
  });
  try {
    await injectErrors("AddToCart", DRESS_ADD, [{ message: "Internal server error" }]);
    await page.goto(DRESS);
    await page.locator('[data-slot="add-to-cart"]:visible').click();
    const unknown = drawer(page).locator('[data-slot="cart-drawer-unknown"]');
    await expect(unknown.locator('[data-slot="cart-line-refused"]').getByRole("alert")).toHaveText(
      en.cart.notAdded.replace("{message}", en.cart.unavailable),
    );
    await expect(drawer(page).getByRole("link", { name: en.cart.viewCart })).toBeVisible();
    await expect(drawer(page).locator('[data-slot="cart-drawer-empty"]')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("Add to cart pressed before the page has read the cart shows its spinner, and the drawer opens with the cart (#584)", async ({
  browser,
}) => {
  const { context, page } = await heldPage(browser, PHONE, { readMs: 1500, addMs: 0 });
  try {
    await page.goto(DRESS);
    const button = page.locator('[data-slot="add-to-cart"]:visible');
    await expect(button).toBeEnabled();
    await button.click();
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute("aria-busy", "true");
    await expect(button.locator('[data-slot="spinner"]')).toBeVisible();
    // Well inside the read's 1.5 s: long enough for the drawer's chunk to have drawn an open
    // drawer (about 0.3 s after a press), so its absence shows the store held it.
    await page.waitForTimeout(800);
    await expect(drawer(page)).toHaveCount(0);
    // Once the read has answered (and the add, which waited behind it): the whole cart.
    await expect(drawer(page)).toBeVisible();
    await expect(lines(page)).toHaveCount(3);
    await expect(drawer(page).locator('[data-slot="cart-line"][data-pending]')).toHaveCount(0);
    await expect(button.locator('[data-slot="spinner"]')).toHaveCount(0);
    await expect(button).not.toHaveAttribute("aria-busy");
    const shifts = await shiftsSince(page, 0);
    const inDrawer = shifts.filter((entry) =>
      entry.sources.some((source) => source.startsWith("cart-") || source === "coupon"),
    );
    expect(inDrawer, `layout shifts in the drawer: ${JSON.stringify(inDrawer)}`).toEqual([]);
  } finally {
    await context.close();
  }
});
