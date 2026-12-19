import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { hydrated } from "../support/hydration";
import { fixtures } from "../support/magento";

// A cart line's options edited in place (#547, D-197), against local Magento: Shubo_E2eFixtures'
// E2E-CONFIG (Black and Navy in S and M; Navy M sold out; M costs 5 more), E2E-CUSTOM (a typed
// Monogram, a drop-down, a checkbox of two values), E2E-BUNDLE (one radio item of E2E Part A and
// B) and E2E-DOWNLOAD (its links come together, so its line has nothing to edit). Each test starts
// with no cookie, so each has its own guest cart.

test.beforeAll(async () => {
  await fixtures.reset();
});

const drawer = (page: Page) => page.locator('[data-slot="cart-drawer"]');
const lines = (scope: Page | Locator) => scope.locator('[data-slot="cart-line"]');
const editor = (scope: Page | Locator) => scope.locator('[data-slot="cart-line-editor"]');
const box = (page: Page) => page.locator('[data-slot="buy-box"]:visible');
const addButton = (page: Page) => box(page).locator('[data-slot="add-to-cart"]');
const editLabel = (name: string) => en.cart.editLine.replace("{name}", name);

async function add(page: Page) {
  await expect(addButton(page)).toBeEnabled();
  await addButton(page).click();
  await expect(drawer(page).locator('[data-slot="cart-announcement"]')).toBeVisible();
  await expect(drawer(page).locator('[data-slot="cart-line"][data-pending]')).toHaveCount(0);
}

/** Opens the line's editor and waits for its product's options. */
async function openEditor(scope: Page | Locator, name: string) {
  const edit = scope.getByRole("button", { name: editLabel(name) });
  await hydrated(edit);
  await edit.click();
  await expect(editor(scope)).toBeVisible();
  return editor(scope);
}

async function save(scope: Page | Locator) {
  const button = editor(scope).getByRole("button", { name: en.cart.saveChanges });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(editor(scope)).toHaveCount(0);
  await expect(scope.locator('[data-slot="cart-line"][data-pending]')).toHaveCount(0);
}

test("a configurable line takes another size, at Magento's price, as one line", async ({
  page,
}) => {
  await page.goto("/e2e-config");
  await hydrated(page.getByRole("button", { name: /Black/ }).first());
  await page.getByRole("button", { name: /Black/ }).first().click();
  await page
    .getByRole("button", { name: /(^|\s)S(,|$)/ })
    .first()
    .click();
  await add(page);
  const panel = await openEditor(drawer(page), "E2E Configurable");
  // Save waits for a choice that differs from the line's.
  await expect(panel.getByRole("button", { name: en.cart.saveChanges })).toBeDisabled();
  await panel.getByRole("button", { name: /(^|\s)M(,|$)/ }).click();
  await save(drawer(page));
  await expect(lines(drawer(page))).toHaveCount(1);
  const line = lines(drawer(page)).first();
  await expect(line).toContainText("M");
  // 50 + 5 for size M, as Magento prices the variant.
  await expect(line).toContainText("$55.00");
});

test("a sold-out choice keeps Save off and says why", async ({ page }) => {
  await page.goto("/e2e-config");
  await hydrated(page.getByRole("button", { name: /Black/ }).first());
  await page.getByRole("button", { name: /Black/ }).first().click();
  await page
    .getByRole("button", { name: /(^|\s)M(,|$)/ })
    .first()
    .click();
  await add(page);
  const panel = await openEditor(drawer(page), "E2E Configurable");
  await panel.getByRole("button", { name: /Navy/ }).click();
  await expect(panel.getByRole("button", { name: en.cart.saveChanges })).toBeDisabled();
  await expect(panel.getByRole("alert")).toContainText("Navy");
});

test("a simple line's custom options change in place, one value and two", async ({ page }) => {
  await page.goto("/e2e-custom");
  const options = page.locator('[data-slot="custom-options"]:visible');
  await hydrated(options.getByLabel(/^Monogram/));
  await options.getByLabel(/^Monogram/).fill("ABC");
  await options.getByText("Dust bag", { exact: true }).click();
  await add(page);
  const panel = await openEditor(drawer(page), "E2E Custom options");
  const monogram = panel.getByLabel(/^Monogram/);
  await expect(monogram).toHaveValue("ABC");
  await monogram.fill("XYZ");
  // A second value of the checkbox option: two values of one option go to Magento together.
  await panel.getByText("Spare strap", { exact: true }).click();
  await save(drawer(page));
  await expect(lines(drawer(page))).toHaveCount(1);
  const line = lines(drawer(page)).first();
  await expect(line).toContainText("XYZ");
  await expect(line).toContainText("Spare strap");
  await expect(line).toContainText("Dust bag");
  // 35 + 5 for the monogram + 8 for the strap + 3 for the bag, as Magento sums it.
  await expect(line).toContainText("$51.00");
});

test("a bundle line takes another selection on the cart page", async ({ page }) => {
  await page.goto("/e2e-bundle");
  const form = page.locator('[data-slot="product-options"]:visible');
  await hydrated(form.getByLabel("E2E Part B", { exact: true }));
  await form.getByText("E2E Part B", { exact: true }).click();
  await add(page);
  await page.goto("/cart");
  const list = page.locator('[data-slot="cart-lines"]');
  await expect(lines(list)).toHaveCount(1);
  const panel = await openEditor(list, "E2E Bundle");
  await panel.getByText("E2E Part A", { exact: true }).click();
  await save(list);
  await expect(lines(list)).toHaveCount(1);
  await expect(lines(list).first()).toContainText("E2E Part A");
  await expect(lines(list).first()).not.toContainText("E2E Part B");
});

test("a downloadable line whose links all come with it has no Edit", async ({ page }) => {
  await page.goto("/e2e-download");
  await add(page);
  await expect(lines(drawer(page))).toHaveCount(1);
  await expect(
    drawer(page).getByRole("button", { name: editLabel("E2E Downloadable") }),
  ).toHaveCount(0);
});

test("an option edit and a removal on the cart page raise no toast on the next load (#562)", async ({
  page,
}) => {
  const toasts = page.locator('[data-slot="toast-region"] [data-slot="toast"]');
  await page.goto("/e2e-config");
  await hydrated(page.getByRole("button", { name: /Black/ }).first());
  await page.getByRole("button", { name: /Black/ }).first().click();
  await page
    .getByRole("button", { name: /(^|\s)S(,|$)/ })
    .first()
    .click();
  await add(page);
  await page.goto("/e2e-bundle");
  const form = page.locator('[data-slot="product-options"]:visible');
  await hydrated(form.getByLabel("E2E Part B", { exact: true }));
  await form.getByText("E2E Part B", { exact: true }).click();
  await add(page);

  await page.goto("/cart");
  const list = page.locator('[data-slot="cart-lines"]');
  await expect(lines(list), "the cart page shows both lines").toHaveCount(2);
  await expect(toasts, "no toast on the cart page's first load").toHaveText([]);
  // The configurable line takes size M: Magento adds a new line and removes the old one.
  const panel = await openEditor(list, "E2E Configurable");
  await panel.getByRole("button", { name: /(^|\s)M(,|$)/ }).click();
  await save(list);
  await expect(lines(list), "two lines after the edit").toHaveCount(2);
  await expect(toasts, "no toast after the edit").toHaveText([]);
  await page.reload();
  await expect(lines(list), "two lines after the edit and a reload").toHaveCount(2);
  await page.waitForTimeout(1500);
  await expect(toasts, "no toast after the edit and a reload").toHaveText([]);

  // The bundle line removed here.
  const remove = page.getByRole("button", {
    name: en.cart.removeLine.replace("{name}", "E2E Bundle"),
  });
  await hydrated(remove);
  await remove.click();
  await expect(lines(list), "one line after the removal").toHaveCount(1);
  // The line leaves the view while its removal is on its way: wait for Magento's answer (the
  // memory's mark of the removal goes once the answer confirms it), or the reload cancels it.
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (JSON.parse(localStorage.getItem("sf_cart_known") ?? "null") as {
              removed: string[];
              lines: string[];
            } | null) ?? null,
        ),
      { message: "the removal's answer has arrived" },
    )
    .toMatchObject({ removed: [], lines: [expect.any(String)] });
  await expect(toasts, "no toast after the removal").toHaveText([]);
  await page.reload();
  await expect(lines(list), "one line after the removal and a reload").toHaveCount(1);
  await page.waitForTimeout(1500);
  await expect(toasts, "no toast after the removal and a reload").toHaveText([]);
});
