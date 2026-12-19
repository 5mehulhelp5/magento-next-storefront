import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { hydrated } from "../support/hydration";
import { fixtures } from "../support/magento";

// A product's custom options in the cart (P5-10, #418; spec 05 section 4.4, D-150), against local
// Magento: Shubo_E2eFixtures' E2E-CUSTOM (a required text field "Monogram" of at most three
// characters, and optional choices) and E2E-CUSTOM-FILE (a required file option, which the storefront
// does not take). Each test starts with no cookie, so each has its own guest cart. Options and values
// are found by their titles, never by a pinned uid.

test.beforeAll(async () => {
  await fixtures.reset();
});

const drawer = (page: Page) => page.locator('[data-slot="cart-drawer"]');
const announcement = (page: Page) => drawer(page).locator('[data-slot="cart-announcement"]');
const lines = (page: Page) => drawer(page).locator('[data-slot="cart-line"]');
const box = (page: Page) => page.locator('[data-slot="buy-box"]:visible');
const addButton = (page: Page) => box(page).locator('[data-slot="add-to-cart"]');
const options = (page: Page) => page.locator('[data-slot="custom-options"]:visible');
const monogram = (page: Page) => options(page).getByLabel(/^Monogram/);
const added = (name: string) => en.cart.added.replace("{product}", name);

async function add(page: Page) {
  await expect(addButton(page)).toBeEnabled();
  await addButton(page).click();
  await expect(announcement(page)).toBeVisible();
  await expect(drawer(page).locator('[data-slot="cart-line"][data-pending]')).toHaveCount(0);
}

/** A checkbox or radio by its value's title: the design system hides the native input. */
async function choose(page: Page, title: string) {
  await hydrated(options(page).getByLabel(new RegExp(`^${title}`)));
  await options(page).getByText(title, { exact: true }).click();
  await expect(options(page).getByLabel(new RegExp(`^${title}`))).toBeChecked();
}

test("the options are added with the product, and the line shows them at Magento's price", async ({
  page,
}) => {
  await page.goto("/e2e-custom");
  // Text typed before the field has hydrated is not React's.
  await hydrated(monogram(page));
  await monogram(page).fill("ABC");
  await options(page)
    .getByLabel(/^Gift wrap/)
    .selectOption({ label: "Linen pouch, +$6.00" });
  await choose(page, "Dust bag");
  await add(page);
  await expect(announcement(page)).toHaveText(
    added("E2E Custom options, ABC, Linen pouch, Dust bag"),
  );
  await expect(lines(page)).toHaveCount(1);
  const line = lines(page).first();
  await expect(line).toContainText("Monogram");
  await expect(line).toContainText("ABC");
  await expect(line).toContainText("Linen pouch");
  await expect(line).toContainText("Dust bag");
  // 35 + 5 for the monogram + 6 for the pouch + 3 for the bag, as Magento sums it.
  await expect(line).toContainText("$49.00");
});

test("a required option left empty is named on its field, and nothing is sent", async ({
  page,
}) => {
  // An add of this product; the page's other actions (the cart's own read) do not count.
  let sent = 0;
  page.on("request", (request) => {
    const body = request.postData() ?? "";
    if (request.headers()["next-action"] && body.includes("E2E-CUSTOM")) sent += 1;
  });
  await page.goto("/e2e-custom");
  await expect(addButton(page)).toBeEnabled();
  await addButton(page).click();
  await expect(monogram(page)).toHaveAttribute("aria-invalid", "true");
  await expect(monogram(page)).toBeFocused();
  await expect(options(page)).toContainText(en.product.optionEnter.replace("{title}", "Monogram"));
  await expect(announcement(page)).toHaveCount(0);
  expect(sent).toBe(0);
});

test("Magento refuses a missing required option, with the browser's checks bypassed", async ({
  page,
}) => {
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || !request.headers()["next-action"]) {
      return route.continue();
    }
    const body = JSON.parse(request.postData() ?? "[]") as Record<string, unknown>[];
    if (body[0]?.kind !== "simple" || !body[0].custom) return route.continue();
    // The monogram the browser checked, taken out again: only the optional wrap is sent.
    const custom = body[0].custom as { selected: string[]; entered: unknown[] };
    body[0] = { ...body[0], custom: { ...custom, entered: [] } };
    return route.continue({ postData: JSON.stringify(body) });
  });
  await page.goto("/e2e-custom");
  // Text typed before the field has hydrated is not React's.
  await hydrated(monogram(page));
  await monogram(page).fill("ABC");
  await options(page)
    .getByLabel(/^Gift wrap/)
    .selectOption({ label: "Paper, +$2.00" });
  await expect(addButton(page)).toBeEnabled();
  await addButton(page).click();
  // Magento's refusal, at the line that was being added (#546); no "Added" is said.
  await expect(
    drawer(page).locator('[data-slot="cart-line-refused"]').getByRole("alert"),
  ).toBeVisible();
  await expect(announcement(page)).toHaveCount(0);
  await expect(lines(page)).toHaveCount(0);
});

test("a product with a required file option is not sold online", async ({ page }) => {
  await page.goto("/e2e-custom-file");
  await expect(page.getByText(en.product.notAvailable).first()).toBeVisible();
  await expect(page.locator('[data-slot="add-to-cart"]')).toHaveCount(0);
});
