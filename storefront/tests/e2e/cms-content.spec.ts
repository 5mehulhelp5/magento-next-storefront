import { expect, test } from "@playwright/test";

import { en } from "@/messages/en";

// Content on the live site (P3-9; spec 04 section 4.6), in both projects: the global slots of the
// demo's content (Shubo_E2eFixtures' DemoContent) and the fixtures' category and product blocks.
// Their static shells are checked in shell/static-shell.spec.ts; spec 04 checks 4, 5 and 9, which
// change Magento, in magento/cms-live-content.spec.ts.

// Spec 04 check 16: the extra navigation block. `storefront-nav-extra` holds the extra links and the
// promotion of Women's panel; Men's has neither.
test("the mega menu shows the extra links and the promotion of storefront-nav-extra", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: en.header.navigation }).first();
  await menu.getByRole("button", { name: "Women", exact: true }).click();
  const panel = page.locator('[data-slot="navigation-menu-panel"]');
  const first = panel.locator('[data-slot="mega-column"]').first();
  await expect(first.getByRole("link")).toHaveText(["All Women", "New In", "Sale"]);
  await expect(first.getByRole("link", { name: "New In" })).toHaveAttribute("href", "/new-in");
  await expect(first.getByRole("link", { name: "Sale" })).toHaveAttribute("href", "/sale");
  const promo = panel.locator('[data-slot="mega-promo"]');
  await expect(promo.getByRole("link", { name: "The Linen Edit" })).toHaveAttribute(
    "href",
    "/collections/the-linen-edit",
  );
  // Rendered on the server (no client JS): the resizer's URLs, loaded with the panel. The demo's copy
  // of the catalogue slot cms-home-2, named after its current file (Shubo_DemoContent, #291).
  const image = promo.locator("img");
  await expect(image).toHaveAttribute(
    "src",
    /\/img\/640\/wysiwyg\/storefront\/demo\/cms-home-2-[0-9a-f]{8}\.(jpg|png)$/,
  );
  await expect(image).toHaveAttribute(
    "srcset",
    /\/img\/960\/wysiwyg\/storefront\/demo\/cms-home-2-[0-9a-f]{8}\.(jpg|png) 960w/,
  );
  await expect(image).toHaveAttribute("loading", "lazy");

  await page.keyboard.press("Escape");
  await menu.getByRole("button", { name: "Men", exact: true }).click();
  await expect(panel.locator('[data-slot="mega-promo"]')).toHaveCount(0);
  await expect(panel.locator('[data-slot="mega-column"]').first().getByRole("link")).toHaveText([
    "All Men",
  ]);
});

test("the menu drawer shows the extra links after All Women", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: en.header.menu }).click();
  const drawer = page.locator('[data-slot="mobile-nav"]');
  await drawer.getByRole("button", { name: "Women", exact: true }).click();
  const women = drawer
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Women" }) });
  await expect(women.getByRole("link").nth(0)).toHaveText("All Women");
  await expect(women.getByRole("link").nth(1)).toHaveText("New In");
  await expect(women.getByRole("link").nth(2)).toHaveText("Sale");
});

test("the announcement bar and the footer's columns are on every shop page", async ({ page }) => {
  for (const path of ["/e2e-simple", "/e2e/types", "/e2e-cms"]) {
    await page.goto(path);
    await expect(page.locator('[data-slot="announcement"]')).toHaveText(
      "Free shipping on orders over $100",
    );
    const columns = page.locator('[data-slot="footer-columns"]');
    await expect(columns.getByRole("heading", { level: 2 })).toHaveText([
      en.footer.categories,
      "Help",
      "North Loom",
      "Legal",
    ]);
  }
});

// Spec 04 check 19 (D-114): every page the demo's footer links to is a visual page, so the shop
// keeps it after HTML pages leave it. The footer's account links (`/account`, `/sales/guest/view`)
// are the customer pages of Phase 5, not CMS pages; its first column is the storefront's own
// categories, not the block's.
test("the footer's CMS pages all answer 200 with their tree", async ({ page, request }) => {
  await page.goto("/e2e-simple");
  // The footer's columns are in the static shell, in place (#571): no hole is left in them to reveal.
  await expect(page.locator('[data-slot="footer-columns"] template')).toHaveCount(0);
  const hrefs = await page
    .locator('[data-slot="footer-columns"] > :not(:first-child) a[href^="/"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")!));
  const pages = [...new Set(hrefs)].filter(
    (href) => !["/account", "/sales/guest/view"].includes(href),
  );
  expect(pages.sort()).toEqual(
    [
      "/about-us",
      "/customer-service",
      "/lookbook",
      "/privacy-policy",
      "/terms-and-conditions",
    ].sort(),
  );
  for (const href of pages) {
    const response = await request.get(href);
    expect(response.status(), href).toBe(200);
    expect(await response.text(), href).toContain('data-content="blocks"');
  }
});

// Spec 04 checks 14 and 15: the product content block and the delivery note.
test("a product shows the delivery note, and its content block only when it has one", async ({
  page,
}) => {
  await page.goto("/e2e-virtual");
  await expect(page.locator('[data-slot="delivery-note"]')).toContainText(
    "Free shipping on orders over $100.",
  );
  const block = page.locator('[data-slot="product-content-block"]');
  await expect(block.getByRole("heading", { name: "E2E product content block" })).toBeVisible();
  await page.goto("/e2e-simple");
  await expect(page.locator('[data-slot="delivery-note"]')).toBeVisible();
  await expect(page.locator('[data-slot="product-content-block"]')).toHaveCount(0);
});

test("a category shows its CMS block on the default and the refine view", async ({ page }) => {
  for (const path of ["/e2e", "/e2e?color=1"]) {
    await page.goto(path);
    const carousel = page.locator('[data-slot="category-block"] [data-block="product-carousel"]');
    await expect(carousel.getByRole("heading", { name: "E2E category block" })).toBeVisible();
  }
  await page.goto("/e2e/types");
  await expect(page.locator('[data-slot="category-block"]')).toHaveCount(0);
});

// A category whose CMS block is disabled (Shubo_E2eFixtures' `e2e/paging`, its block inactive): no
// block, and the listing renders as usual, with no error region (review of #278).
test("a category whose CMS block is disabled shows its listing and no block", async ({ page }) => {
  const response = await page.goto("/e2e/paging");
  expect(response?.status()).toBe(200);
  const main = page.locator('main[data-template="category"]');
  await expect(main.getByRole("heading", { level: 1, name: "E2E paging" })).toBeVisible();
  await expect(main.locator('[data-slot="product-card"]').first()).toBeVisible();
  await expect(main.locator('[data-slot="category-block"]')).toHaveCount(0);
  await expect(main.getByText(en.error.region)).toHaveCount(0);
  await expect(main.getByText("E2E disabled block")).toHaveCount(0);
});
