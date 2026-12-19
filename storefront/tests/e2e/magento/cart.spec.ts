import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { cartCount, setCartCookie } from "../support/cart";
import { fixtures } from "../support/magento";

// The cart (P5-1) against local Magento: spec 05 checks 2, 7, 8 and 9, the coupon, the repair of a
// stale cookie and the 404 page's badge (#238). Each test starts with no cookie, so each has its own
// guest cart. E2E-SIMPLE has 100 in stock; E2E-LOWSTOCK has 1 (Shubo_E2eFixtures).

test.beforeAll(async () => {
  await fixtures.reset();
});

const drawer = (page: Page) => page.locator('[data-slot="cart-drawer"]');
/** The buy box's button once stock is read (the hole's fallback is replaced, not hidden at once). */
const addButton = (page: Page) => page.locator('[data-slot="add-to-cart"]:visible');
const lines = (page: Page) => page.locator('[data-slot="cart-line"]');
/**
 * The empty cart as shown. For a moment the page shows one copy while React's streamed copy still
 * sits in the hidden `<div hidden id="S:0">` it writes out of place (D-112), so both match; only
 * the visible one is the page's (#361), as with the buy box in `stock.spec.ts`.
 */
const emptyCart = (page: Page) => page.locator('[data-slot="cart-empty"]:visible');

/** Adds the product at `path` from its buy box, once stock is read, and waits for Magento's answer. */
async function addFromProductPage(page: Page, path: string) {
  await page.goto(path);
  const button = addButton(page);
  await expect(button).toBeEnabled();
  await button.click();
  await expect(drawer(page)).toBeVisible();
  await expect(drawer(page).locator('[data-slot="cart-announcement"]')).toBeVisible();
}

async function cartCookie(page: Page) {
  return (await page.context().cookies()).find((cookie) => cookie.name === "sf_cart");
}

test("a guest's cart survives a reload, and the badge shows its count without a shift (spec 05 check 2)", async ({
  page,
}) => {
  await addFromProductPage(page, "/e2e-simple");
  const added = drawer(page).locator('[data-slot="cart-announcement"]');
  await expect(added).toHaveText(en.cart.added.replace("{product}", "E2E Simple"));
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page).first()).toHaveAttribute("data-added", "true");
  await expect(cartCount(page)).toHaveText("1");
  expect(await cartCookie(page)).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });

  // Layout shifts during the reload, by whether they moved the cart link.
  await page.addInitScript(() => {
    const shifts: string[] = [];
    (window as unknown as { __shifts: string[] }).__shifts = shifts;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        sources?: { node?: Node | null }[];
      })[]) {
        for (const source of entry.sources ?? []) {
          const node = source.node;
          if (node instanceof Element && node.closest('[data-slot="cart-link"]')) {
            shifts.push(node.outerHTML.slice(0, 80));
          }
        }
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.reload();
  await expect(cartCount(page)).toHaveText("1");
  await expect(cartCount(page)).not.toHaveClass(/bg-muted/);
  expect(await page.evaluate(() => (window as unknown as { __shifts: string[] }).__shifts)).toEqual(
    [],
  );

  await page.goto("/cart");
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page).first()).toContainText("E2E Simple");
  await expect(lines(page).first()).toContainText("$25.00 each");
});

test("five quick clicks on + end on one quantity, in order (spec 05 check 7)", async ({ page }) => {
  await addFromProductPage(page, "/e2e-simple");
  await page.goto("/cart");
  const line = lines(page).first();
  const increase = line.getByRole("button", { name: en.cart.increase });
  const quantity = line.locator('[data-slot="quantity-value"]');
  await expect(quantity).toHaveValue("1");

  const updates: number[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.headers()["next-action"]) {
      const body = request.postData() ?? "";
      const match = /"quantity":(\d+)/.exec(body);
      if (match) updates.push(Number(match[1]));
    }
  });
  for (let click = 0; click < 5; click += 1) await increase.click({ delay: 0 });
  // The field shows the last quantity at once, the total waits for Magento.
  await expect(quantity).toHaveValue("6");
  await expect(line).not.toHaveAttribute("data-pending");
  await expect(line.locator('[data-slot="cart-line-total"]')).toHaveText("$150.00");
  await expect(page.locator('[data-slot="cart-total"]')).not.toHaveText(en.cart.updatingFigure);

  // Never more than one quantity per click, the last one last, and nothing sent out of order.
  expect(updates.length).toBeLessThanOrEqual(5);
  expect(updates.at(-1)).toBe(6);
  expect(updates).toEqual([...updates].sort((a, b) => a - b));

  await page.reload();
  await expect(lines(page).first().locator('[data-slot="quantity-value"]')).toHaveValue("6");
  await expect(cartCount(page)).toHaveText("6");
});

test("more than the stock shows Magento's message and leaves the cart unchanged (spec 05 check 8)", async ({
  page,
}) => {
  await addFromProductPage(page, "/e2e-lowstock");
  await expect(cartCount(page)).toHaveText("1");

  // Adding the same product again asks Magento for two of one.
  await page.keyboard.press("Escape");
  await addButton(page).click();
  // The refused add keeps its line's place, with Magento's message (#546).
  const refused = drawer(page).locator('[data-slot="cart-line-refused"]');
  await expect(refused.getByRole("alert")).toHaveText(
    en.cart.notAdded.replace("{message}", "Not enough items for sale"),
  );
  await expect(lines(page)).toHaveCount(1);
  await expect(lines(page).first().locator('[data-slot="quantity-value"]')).toHaveValue("1");
  await expect(cartCount(page)).toHaveText("1");

  // On the cart page, "+" is refused on the line, which keeps its quantity.
  await page.goto("/cart");
  const line = lines(page).first();
  await line.getByRole("button", { name: en.cart.increase }).click();
  await expect(line.getByRole("alert")).toHaveText("Not enough items for sale");
  await expect(line.locator('[data-slot="quantity-value"]')).toHaveValue("1");
  await page.reload();
  await expect(lines(page).first().locator('[data-slot="quantity-value"]')).toHaveValue("1");
});

test("an action given a cart ID is refused, and no cart is made (spec 05 check 9)", async ({
  page,
}) => {
  // The fixtures' board cart is someone else's cart, by ID.
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || !request.headers()["next-action"]) {
      return route.continue();
    }
    const body = JSON.parse(request.postData() ?? "[]") as Record<string, unknown>[];
    body[0] = { ...body[0], cartId: "e2e-board-cart" };
    return route.continue({ postData: JSON.stringify(body) });
  });
  await page.goto("/e2e-simple");
  const button = addButton(page);
  await expect(button).toBeEnabled();
  await button.click();
  await expect(
    drawer(page).locator('[data-slot="cart-line-refused"]').getByRole("alert"),
  ).toHaveText(en.cart.notAdded.replace("{message}", en.cart.unavailable));
  await expect(lines(page)).toHaveCount(0);
  expect(await cartCookie(page)).toBeUndefined();
  await page.unrouteAll();
  await page.reload();
  await expect(cartCount(page)).toHaveText("0");
});

test("a coupon is applied, a wrong one shows Magento's message, and the code is removed", async ({
  page,
}) => {
  await addFromProductPage(page, "/e2e-simple");
  await page.goto("/cart");
  const summary = page.locator('[data-slot="cart-summary"]');
  const field = summary.getByRole("textbox", { name: en.cart.discountCode });
  await field.fill("NO-SUCH-CODE");
  await summary.getByRole("button", { name: en.cart.apply }).click();
  await expect(summary.getByRole("alert")).toContainText("isn't valid");
  await expect(field).toHaveAttribute("aria-invalid", "true");

  await field.fill("E2E10");
  await summary.getByRole("button", { name: en.cart.apply }).click();
  const chip = summary.getByRole("button", {
    name: en.cart.removeCode.replace("{code}", "E2E10"),
  });
  await expect(chip).toBeVisible();
  await expect(summary.getByRole("alert")).toHaveCount(0);
  await expect(summary.locator('[data-slot="cart-totals"]')).toContainText("−$2.50");
  await expect(page.locator('[data-slot="cart-total"]')).toHaveText("$22.50");

  await chip.click();
  await expect(chip).toHaveCount(0);
  await expect(page.locator('[data-slot="cart-total"]')).toHaveText("$25.00");
});

test("a cookie naming a cart Magento does not have shows an empty cart and is cleared", async ({
  page,
  context,
  baseURL,
}) => {
  await setCartCookie(context, "e2e-no-such-cart-0000000000000000", baseURL!);
  await page.goto("/cart");
  await expect(emptyCart(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: en.cart.empty })).toBeVisible();
  await expect(cartCount(page)).toHaveText("0");
  await expect.poll(() => cartCookie(page)).toBeUndefined();
});

test("the 404 page's badge shows the cart's count, and the page still answers 404 (#238)", async ({
  page,
}) => {
  await addFromProductPage(page, "/e2e-simple");
  const response = await page.goto("/e2e-no-such-page");
  expect(response?.status()).toBe(404);
  await expect(cartCount(page)).toHaveText("1");
});
