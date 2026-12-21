import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";
import { injectData, removeInjection } from "../support/fixture-origin";
import { hydrated } from "../support/hydration";

// Spec 07 section 10, check 3 (P7-8, #82): from the product page's options to the checkout with the
// keyboard alone. No click, and no focus() call: every control is reached with Tab.

const CART = "e2e-board-drawer";

/** Tab (or Shift+Tab) until the element has the focus; fails when it is not reached. */
async function tabTo(page: Page, target: Locator, key = "Tab", limit = 80) {
  for (let step = 0; step < limit; step++) {
    await page.keyboard.press(key);
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error(`${target} was not reached in ${limit} presses of ${key}`);
}

/** The focused element shows it: an outline or a ring of its own, or of the control it stands in. */
const focusShown = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement!;
    const style = getComputedStyle(element);
    return (
      element.matches(":focus-visible") &&
      ((style.outlineStyle !== "none" && style.outlineWidth !== "0px") ||
        style.boxShadow !== "none")
    );
  });

for (const [label, viewport] of [
  ["desktop", { width: 1280, height: 900 }],
  ["phone", { width: 360, height: 800 }],
] as const) {
  test(`add to cart, the drawer and the checkout by keyboard alone (${label})`, async ({
    page,
    context,
  }) => {
    test.slow();
    // As in the design tests: a prefetch asks for pages the fixture origin has no recording of.
    await context.route("**/*", (route) =>
      route.request().headers()["next-router-prefetch"] ? route.abort() : route.fallback(),
    );
    const recording = path.resolve("tests/fixtures/origin/CheckoutCart/8f4ccb9bf2047be2.json");
    const { response } = JSON.parse(readFileSync(recording, "utf8")) as {
      response: { data: unknown };
    };
    await removeInjection("CheckoutCart", { cartId: CART });
    await injectData("CheckoutCart", { cartId: CART }, response.data, 10);
    await setCartCookie(context, CART);
    await page.setViewportSize(viewport);
    await page.goto("/linen-wrap-dress?color=10&size=31");

    const add = page.locator('[data-slot="add-to-cart"]:visible');
    await hydrated(add);
    await expect(add).toBeEnabled();
    await tabTo(page, add);
    expect(await focusShown(page)).toBe(true);
    await page.keyboard.press("Enter");

    const drawer = page.getByRole("dialog", { name: en.cart.title });
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('[data-slot="cart-line"]')).toHaveCount(3);
    await expect(drawer.locator('[data-slot="cart-line"][data-pending]')).toHaveCount(0);
    const inside = () => drawer.evaluate((element) => element.contains(document.activeElement));
    await expect.poll(inside).toBe(true);

    // The focus stays in the drawer all the way round, both ways.
    const checkout = drawer.getByRole("link", { name: en.cart.checkout, exact: true });
    await tabTo(page, checkout);
    for (const key of ["Tab", "Shift+Tab"]) {
      for (let step = 0; step < 30; step++) {
        await page.keyboard.press(key);
        await expect.poll(inside, `${key}, press ${step + 1}`).toBe(true);
      }
    }

    // Escape closes it and gives the focus back to what opened it.
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(add).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(drawer).toBeVisible();
    await expect(drawer.locator('[data-slot="cart-line"][data-pending]')).toHaveCount(0);
    await tabTo(page, checkout);
    expect(await focusShown(page)).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/checkout$/);
    await expect(
      page.getByRole("heading", { level: 1, name: en.checkout.pageTitle }),
    ).toBeVisible();
  });
}

for (const place of ["the cart page", "the drawer"] as const) {
  test(`Cancel in a line's editor gives the focus back to its Edit button, in ${place}`, async ({
    page,
    context,
  }) => {
    await context.route("**/*", (route) =>
      route.request().headers()["next-router-prefetch"] ? route.abort() : route.fallback(),
    );
    let lines = page.locator('main [data-slot="cart-line"]');
    if (place === "the cart page") {
      await setCartCookie(context, "e2e-board-cart");
      await page.goto("/cart");
    } else {
      await setCartCookie(context, CART);
      await page.goto("/linen-wrap-dress?color=10&size=31");
      await page.locator('[data-slot="add-to-cart"]:visible').click();
      lines = page.locator('[data-slot="cart-drawer"] [data-slot="cart-line"]');
      await expect(lines).toHaveCount(3);
    }
    const edit = lines.first().getByRole("button", { name: /^Edit / });
    await expect(edit).toBeEnabled();
    await hydrated(edit);
    await tabTo(page, edit);
    await page.keyboard.press("Enter");
    const editor = page.locator('[data-slot="cart-line-editor"]');
    const cancel = editor.getByRole("button", { name: en.cart.cancel });
    await expect(cancel).toBeEnabled();
    await tabTo(page, cancel);
    await page.keyboard.press("Enter");
    await expect(editor).toHaveCount(0);
    await expect(edit).toBeFocused();
  });
}

for (const [name, route] of [
  ["a category", "/women/clothing"],
  ["the 404 page", "/e2e-no-such-page"],
] as const) {
  test(`the first Tab on ${name} offers "Skip to content", past the header`, async ({
    page,
    context,
  }) => {
    await context.route("**/*", (route) =>
      route.request().headers()["next-router-prefetch"] ? route.abort() : route.fallback(),
    );
    await page.goto(route);
    const skip = page.getByRole("link", { name: en.header.skip });
    const box = () => skip.evaluate((element) => element.getBoundingClientRect().width);
    expect(await box()).toBeLessThanOrEqual(1);
    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport({ ratio: 1 });
    expect(await box()).toBeGreaterThan(24);
    expect(await focusShown(page)).toBe(true);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() => document.querySelector("main")!.contains(document.activeElement)),
    ).toBe(true);
    // Out of sight again.
    expect(await box()).toBeLessThanOrEqual(1);
  });
}
