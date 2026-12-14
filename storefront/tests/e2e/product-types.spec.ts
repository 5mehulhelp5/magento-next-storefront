import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

// Bundle, grouped, downloadable and virtual products' option components (P2-12; spec 03, section
// 4.1), in both projects. The demo catalogue holds the cases (spec 08, section 7.2): the Weekend
// Capsule Set (W-BND-01: a select, a radio, a checkbox item with a quantity the shopper sets, a
// multi-select whose Arc Earrings are sold out; dynamic price), the Gentleman's Gift Box (M-BND-01,
// fixed price, one selection at +$2.00), the Sock Trio (grouped), the Chore Jacket Sewing Pattern
// (links bought separately, two samples) and the Wrap Dress Sewing Pattern (one link). Locators take
// only visible elements: while the response streams, React keeps a boundary's content hidden beside
// its fallback until it swaps them.

const box = (page: Page) => page.locator('[data-slot="buy-box"]:visible');
const button = (page: Page) => box(page).locator('[data-slot="add-to-cart"]');
const status = (page: Page) => box(page).locator('[data-slot="stock-status"]');
/** What the buy box says is missing, under its button. */
const note = (page: Page) => box(page).locator('[data-slot="stock-note"]');
const form = (page: Page) => page.locator('[data-slot="product-options"]:visible');
/** A bundle item by its title: a fieldset's legend, or a drop-down's or multi-select's label. */
const item = (page: Page, title: string) =>
  form(page)
    .locator('[data-slot="bundle-item"]')
    .filter({
      has: page.locator("legend, label[for]", { hasText: new RegExp(`^${title} · `) }),
    });
/** A quantity stepper's buttons, by the group's name. */
const stepper = (scope: ReturnType<Page["locator"]>, name: string) =>
  scope.getByRole("group", { name: en.product.quantityOf.replace("{name}", name) });

/**
 * The options' checkboxes are the design system's `nl-check` (D-121): the native input visually
 * hidden, its box drawn beside it. Playwright does not act on a 1 px clipped input, so it checks
 * them with `force`: the click lands on the label, as a shopper's does, and `check()` still
 * confirms the checked state.
 */
const CHOICE = { force: true } as const;

/**
 * The focus outline an element shows when the keyboard reaches it: focused, then Tab away and
 * Shift+Tab back, so `:focus-visible` holds as it does for a keyboard user.
 */
async function keyboardRing(page: Page, target: ReturnType<Page["locator"]>) {
  await target.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(target).toBeFocused();
  return target.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      style: style.outlineStyle,
      width: style.outlineWidth,
      offset: style.outlineOffset,
      colour: style.outlineColor,
      shadow: style.boxShadow,
    };
  });
}

/** Retries an action until the page has hydrated and it takes effect. */
async function once(action: () => Promise<void>, check: () => Promise<void>) {
  await expect(async () => {
    await action();
    await check();
  }).toPass();
}

test("a bundle offers each item as Magento defines it, starting from its defaults", async ({
  page,
}) => {
  await page.goto("/weekend-capsule-set");
  await expect(page.locator('[data-slot="product"]')).toHaveAttribute("data-type", "bundle");
  // The range Magento returns, from–to.
  await expect(page.locator('[data-slot="product-price"]:visible')).toContainText(
    /\$84\.40 – \$422\.00/,
  );
  for (const [title, input] of [
    ["Bag", "select"],
    ["Tee", "radio"],
    ["Socks", "checkbox"],
    ["Jewellery", "multi"],
  ] as const) {
    await expect(item(page, title)).toHaveAttribute("data-input", input);
  }
  // Every required item has a default in the demo catalogue, so the box is ready at once (the
  // missing-choice state is covered by unit tests, tests/unit/product-types.test.tsx).
  await expect(item(page, "Bag").locator("label")).toHaveText("Bag · required");
  await expect(item(page, "Jewellery").locator("label")).toHaveText(
    "Jewellery · optional, choose any",
  );
  await expect(form(page)).toContainText(en.product.bundlePriceNote);
  const bag = item(page, "Bag").locator("select");
  await expect(bag.locator("option:checked")).toHaveText("Leather Tote");
  await expect(item(page, "Tee").getByLabel("Capsule Tee, white")).toBeChecked();
  await expect(status(page)).toHaveText(en.product.inStock);
  await expect(button(page)).toBeEnabled();
  await expect(button(page)).toHaveText(en.product.addSetToCart);

  await once(
    () => bag.selectOption({ label: "Canvas Weekender" }).then(() => undefined),
    () => expect(bag.locator("option:checked")).toHaveText("Canvas Weekender", { timeout: 1000 }),
  );
  await expect(button(page)).toBeEnabled();

  // A quantity the shopper sets appears once the selection is chosen, starting at Magento's, and
  // its stepper stays between 1 and the limit.
  const socks = item(page, "Socks");
  await socks.getByLabel("Merino Hiking Socks", { exact: true }).check(CHOICE);
  const merino = stepper(socks, "Merino Hiking Socks");
  await expect(merino.getByRole("textbox")).toHaveValue("2");
  await merino.getByRole("button", { name: en.product.stepUp }).click();
  await expect(merino.getByRole("textbox")).toHaveValue("3");
  await merino.getByRole("button", { name: en.product.stepDown }).click();
  await merino.getByRole("button", { name: en.product.stepDown }).click();
  await expect(merino.getByRole("textbox")).toHaveValue("1");
  await expect(merino.getByRole("button", { name: en.product.stepDown })).toBeDisabled();
  await expect(button(page)).toBeEnabled();

  // A sold-out selection says so in the multi-select and can be chosen, and then the bundle is
  // sold out.
  const jewellery = item(page, "Jewellery").locator("select");
  await expect(jewellery.locator("option", { hasText: "Arc Earrings" })).toHaveText(
    `Arc Earrings, ${en.product.soldOut}`,
  );
  await jewellery.selectOption({ label: `Arc Earrings, ${en.product.soldOut}` });
  await expect(box(page)).toHaveAttribute("data-stock", "sold-out");
  await expect(button(page)).toBeDisabled();
  await jewellery.selectOption({ label: "Signet Ring" });
  await expect(button(page)).toBeEnabled();
});

test("a fixed-price bundle lists each selection's price as Magento gives it", async ({ page }) => {
  await page.goto("/gentleman-s-gift-box");
  const socks = item(page, "Socks").locator("select");
  await expect(socks.locator("option", { hasText: "Striped Crew Socks, +$2.00" })).toHaveCount(1);
  await once(
    () => socks.selectOption({ label: "Striped Crew Socks, +$2.00" }).then(() => undefined),
    () => expect(button(page)).toBeEnabled({ timeout: 1000 }),
  );
  // The bundle's own price stays Magento's range: nothing is added up.
  await expect(page.locator('[data-slot="product-price"]:visible')).toContainText(
    /\$59\.00 – \$61\.00/,
  );
});

test("a grouped product lists its children with their own prices and quantities", async ({
  page,
}) => {
  await page.goto("/sock-trio");
  await expect(page.locator('[data-slot="product"]')).toHaveAttribute("data-type", "grouped");
  const children = form(page).locator('[data-slot="grouped-child"]');
  await expect(children).toHaveCount(3);
  await expect(children.first()).toContainText("Merino Hiking Socks");
  await expect(children.first().locator('[data-slot="option-price"]')).toContainText("$18.00");
  await expect(page.locator('[data-slot="product-price"]:visible')).toContainText(
    en.product.priceFrom,
  );
  // Magento's default quantities (1 each) make the box ready; it has no stepper of its own.
  await expect(status(page)).toHaveText(en.product.inStock);
  await expect(button(page)).toBeEnabled();
  await expect(box(page).locator('[data-slot="quantity-stepper"]')).toHaveCount(0);

  // Every child down to 0 leaves nothing to add.
  const steppers = children.locator('[data-slot="quantity-stepper"]');
  await expect(steppers).toHaveCount(3);
  await once(
    async () => {
      for (const one of await steppers.all()) {
        const down = one.getByRole("button", { name: en.product.stepDown });
        while (await down.isEnabled()) await down.click();
      }
    },
    () => expect(note(page)).toHaveText(en.product.chooseQuantity, { timeout: 1000 }),
  );
  await expect(button(page)).toBeDisabled();
  await steppers.nth(1).getByRole("button", { name: en.product.stepUp }).click();
  await expect(steppers.nth(1).getByRole("textbox")).toHaveValue("1");
  await expect(button(page)).toBeEnabled();
});

test("a downloadable product with links bought separately asks for one", async ({ page }) => {
  await page.goto("/chore-jacket-sewing-pattern");
  await expect(page.locator('[data-slot="product"]')).toHaveAttribute("data-type", "downloadable");
  const links = form(page).getByRole("checkbox");
  await expect(links).toHaveCount(3);
  await expect(form(page).locator("legend")).toHaveText("Sizes");
  await expect(form(page).locator('[data-slot="option-value"]').first()).toHaveText("Size S");
  await expect(form(page).locator('[data-slot="option-price"]').first()).toHaveText("+$12.00");
  // The samples are links to Magento's sample paths, which the storefront serves (D-145).
  const samples = form(page).locator('[data-slot="downloadable-sample"]');
  await expect(samples).toHaveText(["Instructions preview", "Fabric guide"]);
  for (const sample of await samples.all()) {
    await expect(sample).toHaveAttribute(
      "href",
      /^\/downloadable\/download\/(?:sample\/sample_id|linkSample\/link_id)\/\d+\/$/,
    );
    await expect(sample).toHaveAttribute("download", "");
  }
  // A sample's focus is the design system's ring, the one every other text link shows (#566): the
  // breadcrumb's first link is the reference, so the two cannot drift apart.
  const ring = await keyboardRing(
    page,
    page.locator('[data-slot="breadcrumb-item"] a:visible').first(),
  );
  expect(ring.style).toBe("solid");
  expect(await keyboardRing(page, samples.first())).toEqual(ring);
  await expect(box(page).locator('[data-slot="quantity-stepper"]')).toHaveCount(0);
  await expect(note(page)).toHaveText(en.product.chooseLinks);
  await expect(button(page)).toBeDisabled();
  await once(
    () =>
      form(page)
        .getByLabel(/Size M/)
        .check(CHOICE),
    () => expect(button(page)).toBeEnabled({ timeout: 1000 }),
  );
  await form(page)
    .getByLabel(/Size M/)
    .uncheck(CHOICE);
  await expect(button(page)).toBeDisabled();
});

test("a downloadable product whose links come together lists them", async ({ page }) => {
  await page.goto("/wrap-dress-sewing-pattern");
  await expect(form(page).locator('[data-slot="downloadable-links"] li')).toHaveText([
    "Pattern, all sizes",
  ]);
  await expect(form(page).getByRole("checkbox")).toHaveCount(0);
  await expect(button(page)).toBeEnabled();
});

test("a virtual product has a buy box like a simple product", async ({ page }) => {
  await page.goto("/alterations-service");
  await expect(page.locator('[data-slot="product"]')).toHaveAttribute("data-type", "virtual");
  await expect(page.locator('[data-slot="not-available-online"]')).toHaveCount(0);
  await expect(status(page)).toHaveText(en.product.inStock);
  await expect(button(page)).toBeEnabled();
});
