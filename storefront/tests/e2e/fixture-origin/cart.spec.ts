import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";
import { injectCouponRefusal } from "../support/fixture-origin";
import { fixtures, recording } from "../support/magento";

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
/** How long the add's answer is held: Magento's add took 370–498 ms on staging (#546). */
const ANSWER_HELD_MS = 800;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };

type Shift = { value: number; sources: string[] };
type Box = { x: number; y: number; width: number; height: number };

/**
 * The drawer's first add on a page that has not read the cart (#584), its answer held: the coupon's
 * and the first line's boxes while it waits and once it has answered, the height of a held line,
 * and the layout shifts. `before` is the line count the page's summary gives.
 */
async function firstAdd(
  browser: Browser,
  options: typeof PHONE,
  before: number,
): Promise<{
  coupon: [Box | null, Box | null];
  first: [Box | null, Box | null];
  held: Box | null;
  shifts: Shift[];
}> {
  const context = await browser.newContext(options);
  try {
    await setCartCookie(context, "e2e-board-drawer");
    const page = await context.newPage();
    // The recording of the board cart's summary counts three lines and four items (#589): the
    // cart after the dress was added. `before` 2 answers with the cart before it.
    await page.route("**/*", async (route) => {
      const request = route.request();
      if (request.method() !== "POST" || !request.headers()["next-action"]) return route.fallback();
      const response = await route.fetch();
      const body = await response.text();
      await route.fulfill({
        response,
        body:
          before === 2 && body.includes('"lineCount":3')
            ? body
                .replace('"itemCount":4', '"itemCount":3')
                .replace('"lineCount":3', '"lineCount":2')
            : body,
      });
    });
    // The "Added to cart" notice's own push is #546's (a toast takes it out of the flow): it is
    // taken out of the flow here, so this measures only the cart's arrival.
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent =
          '[data-slot="cart-announcement"] { position: absolute !important; visibility: hidden !important; }';
        document.head.append(style);
      });
    });
    await page.goto(DRESS);
    await page.waitForLoadState("networkidle");
    // The summary has answered: from here, only the add.
    await page.route("**/*", async (route) => {
      const request = route.request();
      if (request.method() === "POST" && request.headers()["next-action"]) {
        await new Promise((resolve) => setTimeout(resolve, ANSWER_HELD_MS));
      }
      await route.fallback();
    });
    await page.evaluate(() => {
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
    const coupon = drawer(page).locator('[data-slot="coupon"]');
    const first = lines(page).first();
    const held = drawer(page).locator('[data-slot="cart-line-placeholder"]');
    await page.locator('[data-slot="add-to-cart"]:visible').click();
    await expect(first).toHaveAttribute("data-pending", "true");
    await expect(held).toHaveCount(before);
    const couponWaiting = await coupon.boundingBox();
    const firstWaiting = await first.boundingBox();
    const heldBox = await held.first().boundingBox();
    await expect(drawer(page).locator('[data-slot="cart-line"][data-pending]')).toHaveCount(0);
    await expect(lines(page)).toHaveCount(3);
    await expect(held).toHaveCount(0);
    // Two frames, so a shift of the answer's frame has been reported.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const couponAnswered = await coupon.boundingBox();
    const firstAnswered = await first.boundingBox();
    const shifts = await page.evaluate(() => (window as unknown as { __shifts: Shift[] }).__shifts);
    return {
      coupon: [couponWaiting, couponAnswered],
      first: [firstWaiting, firstAnswered],
      held: heldBox,
      shifts,
    };
  } finally {
    await context.close();
  }
}

for (const [name, options] of [
  ["a phone", PHONE],
  ["the desktop", DESKTOP],
] as const) {
  test(`Magento's answer to the drawer's first add brings the cart without moving it, on ${name} (#584)`, async ({
    browser,
  }) => {
    const { coupon, shifts } = await firstAdd(browser, options, 2);
    expect(coupon[0], "the coupon has a box while the add waits").not.toBeNull();
    expect(coupon[1], "the coupon has a box once it has answered").not.toBeNull();
    expect.soft(coupon[1]?.y, "the coupon under the lines stays where it was").toBe(coupon[0]?.y);
    const total = shifts.reduce((sum, entry) => sum + entry.value, 0);
    expect(total, `layout shifts: ${JSON.stringify(shifts)}`).toBeLessThanOrEqual(SHIFT_BUDGET);
  });
}

test("an add into a line the cart has leaves one held line too many, and only the gap closes (#584)", async ({
  browser,
}) => {
  // The summary counts the line the add goes to (the recording as it is, #589), so the page holds
  // as many boxes as the cart has, the answer brings one line fewer than the drawer drew: before
  // the cart is read, nothing tells an add into a line from a new one. What is below the lines
  // moves up by one held line, and nothing above them moves.
  const { coupon, first, held } = await firstAdd(browser, PHONE, 3);
  expect(held, "a held line has a box").not.toBeNull();
  expect(coupon[0] && coupon[1], "the coupon has its boxes").toBeTruthy();
  expect(first[0] && first[1], "the first line has its boxes").toBeTruthy();
  expect(first[1]!.y, "the line being added stays where it was").toBe(first[0]!.y);
  expect(coupon[0]!.y - coupon[1]!.y, "the coupon moves up by one held line").toBeCloseTo(
    held!.height,
    0,
  );
});
