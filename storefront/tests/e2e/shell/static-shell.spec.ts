import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";

import { E2E_CMS_PAGE, E2E_HERO_TITLE } from "../support/editor";
import { loadStaticShell } from "../support/static-shell";

// Static-shell tests, one per page type (spec 00 rule 20; spec 10 section 1): what each page must
// show before anything is rendered for the request. They run in both projects; in CI against the
// fixture origin. Products and categories are Shubo_E2eFixtures' (spec 10 section 2). Each was
// checked to fail with its page's content made request-time. The CMS page is the fixtures' `e2e-cms`.

test.use({ javaScriptEnabled: false });

// The CMS home page (P3-9; spec 04 section 4.6): the demo's home tree (Shubo_E2eFixtures'
// DemoContent, as the Main board draws it) and the global slots' blocks, all in the static shell.
test("the home page's static shell holds its CMS content and the global slots", async ({
  page,
  request,
}) => {
  // Fully static: no request-time part at all (D-112).
  await loadStaticShell(page, request, "/", { postponed: false });
  const main = page.locator('main[data-template="home"]');
  // The page's one <h1> is its leading Hero's title (D-108).
  await expect(main.getByRole("heading", { level: 1 })).toHaveCount(1);
  const hero = main.locator('[data-block="hero"]');
  await expect(hero.getByRole("heading", { level: 1, name: "The Linen Edit" })).toBeVisible();
  await expect(hero.getByRole("link", { name: "Shop the collection" })).toHaveAttribute(
    "href",
    "/collections/the-linen-edit",
  );
  await expect(main.getByRole("heading", { level: 2, name: "Shop by category" })).toBeVisible();
  const newIn = main.locator('[data-block="product-carousel"]');
  await expect(newIn.getByRole("heading", { level: 2, name: "New in" })).toBeVisible();
  await expect(newIn.getByRole("link", { name: "Linen Chore Jacket" }).first()).toBeVisible();
  // The Hero's image is the page's one preloaded image, its LCP, although the promises bar comes
  // first: the demo's copy of the catalogue slot cms-home-1 (Shubo_DemoContent, #291). The overlay
  // Hero's upright phone image (cms-home-2, D-196) is its own file, so each is preloaded for its own
  // media only, and a window fetches one of them.
  const preloads = page.locator('link[rel="preload"][as="image"]');
  await expect(preloads).toHaveCount(2);
  const files = await preloads.evaluateAll((links) =>
    links.map((link) => ({
      media: link.getAttribute("media"),
      src: link.getAttribute("imagesrcset") ?? link.getAttribute("href") ?? "",
    })),
  );
  const phone = files.find((file) => /cms-home-2-[0-9a-f]{8}\./.test(file.src));
  const wide = files.find((file) => /cms-home-1-[0-9a-f]{8}\./.test(file.src));
  expect(phone?.media).toBe("not all and (min-width: 48rem)");
  expect(wide?.media).toBe("(min-width: 48rem)");
  for (const file of files) {
    expect(file.src).toMatch(/wysiwyg\/storefront\/demo\/cms-home-[12]-[0-9a-f]{8}\.(jpg|png)/);
  }

  // The global slots (spec 04 section 2): the announcement bar, and the footer's columns after the
  // shop's own.
  const bar = page.locator('[data-slot="announcement"]');
  await expect(bar).toHaveText("Free shipping on orders over $100");
  await expect(bar.locator(".figure")).toHaveText("$100");
  const columns = page.locator('[data-slot="footer-columns"]');
  await expect(columns.getByRole("navigation")).toHaveCount(4);
  await expect(
    columns
      .getByRole("navigation", { name: "Help" })
      .getByRole("link", { name: "Customer service" }),
  ).toHaveAttribute("href", "/customer-service");
  await expect(
    columns.getByRole("navigation", { name: "North Loom" }).getByRole("link", { name: "About us" }),
  ).toHaveAttribute("href", "/about-us");
});

// Spec 03 check 1, product part: everything but stock and the buy button's state, which are the
// stock hole's, read at request time (P2-6).
test("a product page's static shell holds the product, its price and gallery", async ({
  page,
  request,
}) => {
  await loadStaticShell(page, request, "/e2e-simple", { warm: true });
  const main = page.locator('main[data-template="product"]');
  const product = main.locator('[data-slot="product"]');
  await expect(product).toHaveAttribute("data-type", "simple");
  await expect(main.getByRole("heading", { level: 1, name: "E2E Simple" })).toBeVisible();
  await expect(product.getByText("E2E-SIMPLE", { exact: true })).toBeVisible();

  // The guest price from getProductPrices, whatever it is: browser tests against local Magento
  // change it.
  await expect(product.locator('[data-slot="product-price"]')).toContainText(/\$[\d,]+\.\d{2}/);

  // The buy button in its neutral, disabled state until stock is read: the stock hole's fallback.
  await expect(product.locator('[data-slot="buy-box"]')).toHaveAttribute("data-stock", "unknown");
  await expect(product.getByRole("button", { name: en.product.addToCart })).toBeDisabled();

  // The description and the spec table, labelled from the attribute metadata.
  await expect(
    product.getByRole("heading", { level: 2, name: en.product.description }),
  ).toBeVisible();
  await expect(
    product.getByText("E2E Simple is browser-test data (Shubo_E2eFixtures)."),
  ).toBeVisible();
  const specs = product.locator('[data-slot="spec-table"]');
  await expect(specs.locator('[data-attribute="color"]')).toHaveText(/Colour\s*Black/);
  await expect(specs.locator('[data-attribute="brand"]')).toHaveText(/Brand\s*Northlane/);

  // The main image is the page's one preloaded image (spec 03, section 1).
  const gallery = product.locator('[data-slot="product-gallery"]');
  await expect(gallery.getByRole("img")).toHaveCount(1);
  const preloads = page.locator('link[rel="preload"][as="image"]');
  await expect(preloads).toHaveCount(1);
  const image = gallery.getByRole("img");
  const imageSources = (await image.getAttribute("srcset")) ?? (await image.getAttribute("src"));
  expect(imageSources).toBeTruthy();
  expect(
    (await preloads.getAttribute("imagesrcset")) ?? (await preloads.getAttribute("href")),
  ).toBe(imageSources);
});

// Spec 04 section 4.6 (P3-9): the delivery note (`storefront-delivery-note`) under the buy box and
// the product's content block (`E2E-VIRTUAL`'s `content_block`, Shubo_E2eFixtures) are in the shell,
// and neither adds a preloaded image.
test("a product page's static shell holds its delivery note and content block", async ({
  page,
  request,
}) => {
  await loadStaticShell(page, request, "/e2e-virtual", { warm: true });
  const product = page.locator('main[data-template="product"] [data-slot="product"]');
  const note = product.locator('[data-slot="delivery-note"]');
  await expect(note).toHaveText("Free shipping on orders over $100. Ships in 2–3 working days.");
  await expect(note.locator(".figure")).toHaveText("$100");
  const block = product.locator('[data-slot="product-content-block"]');
  await expect(block).toHaveAttribute("data-identifier", "e2e-product-block");
  await expect(
    block.getByRole("heading", { level: 2, name: "E2E product content block" }),
  ).toBeVisible();
  await expect(block).toContainText("Written in the editor for E2E Virtual.");
  await expect(page.locator('link[rel="preload"][as="image"]')).toHaveCount(1);
});

// Spec 04 section 4.6 (P3-9): the category's CMS block (Magento's "CMS block" setting) under its
// header, with its carousel's products, in the shell; a carousel does not lead with an image, so the
// listing's first image stays the one preloaded image (#273).
test("a category page's static shell holds its CMS block", async ({ page, request }) => {
  await loadStaticShell(page, request, "/e2e", { warm: true });
  const block = page.locator('main[data-template="category"] [data-slot="category-block"]');
  await expect(block).toHaveAttribute("data-identifier", "e2e-category-block");
  const carousel = block.locator('[data-block="product-carousel"]');
  await expect(
    carousel.getByRole("heading", { level: 2, name: "E2E category block" }),
  ).toBeVisible();
  await expect(carousel.getByRole("link", { name: "E2E Paging 01" }).first()).toHaveAttribute(
    "href",
    "/e2e-page-01",
  );
  await expect(carousel.getByRole("link", { name: "E2E Paging 02" }).first()).toBeVisible();
  await expect(page.locator('link[rel="preload"][as="image"]')).toHaveCount(1);
});

// A category's refine view (a page, sort or filter) has no shell built in advance, and its route is
// blocking (`instant = false`, D-193), which turns `next build`'s own check of the shell off (spec 00
// rule 8's build half). So this checks the response's prelude: the frame written in place, with its
// heading, and the refine page's placeholder for its grid. A request-time read outside a boundary
// (`cookies()`, `searchParams`, `connection()`) in the layout takes the frame out of it, and in the
// refine page leaves the layout's fallback (a busy <ul>) in place of the page's busy <div>: each
// fails this (checked on #603 with `connection()` in each). The prelude is rendered for the
// request (its count is the URL's: 50 products for `?p=2`, 25 for `?color=4`), so it is not
// exact: in 1 of 60 to 80 sampled responses the page's part finished after the cut, and that
// response shows what the read's does (no page placeholder anywhere in the prelude, the layout's busy
// <ul> in its place); nothing this test can see tells them apart. So the page's part is asserted on one of up to three responses: the
// read failed 60 of 60 sampled responses, so it fails this; a fault that spoiled only some
// responses would pass it. The frame is asserted on every response. The `count` slot cannot be
// checked here: with `connection()` before its Hole, the resolved count was still before the cut.
test("a category's refine view is answered from a shell holding its frame", async ({
  page,
  request,
}) => {
  const main = page.locator('main[data-template="category"]');
  const grid = main
    .locator('div[aria-busy="true"][data-slot="product-grid"]')
    .filter({ visible: true });
  for (const path of ["/e2e/paging?p=2", "/e2e/paging?color=4"]) {
    for (let attempt = 1; ; attempt++) {
      await loadStaticShell(page, request, path, { warm: attempt === 1 });
      // The frame: on every response.
      await expect(main.getByRole("heading", { level: 1, name: "E2E paging" })).toBeVisible();
      await expect(
        main.getByRole("navigation", { name: en.category.breadcrumb }).getByRole("link", {
          name: "E2E fixtures",
          exact: true,
        }),
      ).toBeVisible();
      // The page's part: on one of up to three.
      if ((await grid.count()) === 1 || attempt === 3) break;
      await page.unrouteAll();
    }
    await expect(grid).toHaveCount(1);
    await page.unrouteAll();
  }
});

// Spec 03 section 4: a configurable product's options are in the shell, with nothing chosen (the
// selection is read from the URL in its own boundary), and so are its price range and gallery.
test("a configurable product's static shell holds its options with nothing chosen", async ({
  page,
  request,
}) => {
  await loadStaticShell(page, request, "/e2e-config?color=4&size=32", { warm: true });
  const product = page.locator('main[data-template="product"] [data-slot="product"]');
  await expect(product).toHaveAttribute("data-type", "configurable");
  const options = product.locator('[data-slot="product-options"]');
  await expect(options.getByRole("group", { name: "Colour: Choose one" })).toBeVisible();
  await expect(options.getByRole("group", { name: "Size: Choose one" })).toBeVisible();
  await expect(options.getByRole("button")).toHaveCount(4);
  await expect(options.locator('[aria-pressed="true"]')).toHaveCount(0);
  await expect(product.locator('[data-slot="product-price"]')).toContainText(en.product.priceFrom);
  await expect(product.getByRole("button", { name: en.product.addToCart })).toBeDisabled();
  await expect(product.locator('[data-slot="product-gallery"]').getByRole("img")).toHaveCount(1);
  await expect(page.locator('link[rel="preload"][as="image"]')).toHaveCount(1);
});

// Spec 03 sections 1 and 4: on a URL with a colour chosen, the request-time render puts the
// variant's image first, eager but not preloaded, so the whole document, not only its shell, sends
// the page's one image preload (#444, D-149). Linen Wrap Dress's colours each have an image of their
// own (E2E-CONFIG's do not); 4 is Black. Without JavaScript the resumed gallery stays in its hidden
// segment, which is enough to read its tags.
test("a product URL with a colour chosen sends one image preload", async ({ page, request }) => {
  const path = "/linen-wrap-dress?color=4";
  // Warms the path (a product generated on its first request), as readStaticShell's `warm` does.
  expect((await request.get(path)).status()).toBe(200);
  // The whole document, as served: the prelude and the render resumed for the request.
  await page.goto(path);
  const preloads = page.locator('link[rel="preload"][as="image"]');
  await expect(preloads).toHaveCount(1);
  await expect(preloads).toHaveAttribute("fetchpriority", "high");
  const lead = page.locator('[data-slot="gallery-image"] img[src*="black-front"]');
  await expect(lead).toHaveCount(1);
  await expect(lead).toHaveAttribute("loading", "eager");
  await expect(lead).not.toHaveAttribute("fetchpriority", "high");
  expect(
    (await preloads.getAttribute("imagesrcset")) ?? (await preloads.getAttribute("href")),
  ).not.toMatch(/black-front/);

  // The shell's gallery has nothing chosen: its first image is the one preloaded.
  await loadStaticShell(page, request, path);
  await expectPreloaded(
    page,
    page.locator('[data-slot="product-gallery"] [data-slot="gallery-image"] img'),
  );
});

test("a category page's static shell holds its header, filters and page 1 of the grid", async ({
  page,
  request,
}) => {
  await loadStaticShell(page, request, "/e2e/types", { warm: true });
  const main = page.locator('main[data-template="category"]');
  await expect(main.getByRole("heading", { level: 1, name: "E2E product types" })).toBeVisible();
  const breadcrumb = main.getByRole("navigation", { name: en.category.breadcrumb });
  await expect(breadcrumb.getByRole("link", { name: "E2E fixtures" })).toHaveAttribute(
    "href",
    "/e2e",
  );
  await expect(main.getByText("7 products")).toBeVisible();

  // The facet list, from the cached default listing (spec 03, section 1).
  const filters = main.getByRole("complementary", { name: en.listing.filters });
  const colour = filters.locator('[data-facet="color"]');
  await expect(colour.getByRole("heading", { name: "Colour" })).toBeVisible();
  await expect(colour.getByRole("listitem").filter({ hasText: "Navy" })).toContainText("2");
  await expect(filters.locator('[data-facet="price"]')).toContainText(/\$10\.00 – \$20\.00/);

  // Page 1 of the grid. React writes it out of place (#170); its script shows it without a server
  // round trip. Prices whatever they are: browser tests against local Magento change them.
  const grid = main.getByRole("list", { name: en.listing.products });
  await expect(grid.locator('[data-slot="product-card"]')).toHaveCount(7);
  const simple = grid.getByRole("listitem").filter({ hasText: "E2E Simple" });
  await expect(simple.getByRole("link", { name: "E2E Simple" })).toHaveAttribute(
    "href",
    "/e2e-simple",
  );
  await expect(simple).toContainText(/\$[\d,]+\.\d{2}/);
  const configurable = grid.getByRole("listitem").filter({ hasText: "E2E Configurable" });
  await expect(configurable).toContainText(en.product.priceFrom);
  await expect(
    configurable.getByRole("list", { name: "Colour" }).getByRole("listitem"),
  ).toHaveCount(2);
  // The first card's image is the page's one preloaded image (spec 03, section 1).
  await expect(page.locator('link[rel="preload"][as="image"]')).toHaveCount(1);
});

/**
 * `image` is the page's preloaded image (spec 03, section 1): the shell's one image preload, with
 * high fetch priority, names its sources, and the image itself is eager with high fetch priority.
 */
async function expectPreloaded(page: Page, image: Locator) {
  const preloads = page.locator('link[rel="preload"][as="image"]');
  await expect(preloads).toHaveCount(1);
  await expect(preloads).toHaveAttribute("fetchpriority", "high");
  const sources = (await image.getAttribute("srcset")) ?? (await image.getAttribute("src"));
  expect(sources).toBeTruthy();
  expect(
    (await preloads.getAttribute("imagesrcset")) ?? (await preloads.getAttribute("href")),
  ).toBe(sources);
  await expect(image).toHaveAttribute("fetchpriority", "high");
  await expect(image).not.toHaveAttribute("loading", "lazy");
}

// #273, D-131: a category whose block leads with an image (the demo's Sale, `sale-landing`: an Image
// block, then RichText, above the grid) preloads that image, not the first card's; a category
// without a block preloads its first card's.
test("a category's block that leads with an image holds the page's preloaded image", async ({
  page,
  request,
}) => {
  await loadStaticShell(page, request, "/sale", { warm: true });
  const main = page.locator('main[data-template="category"]');
  const block = main.locator('[data-slot="category-block"]');
  await expect(block).toHaveAttribute("data-identifier", "sale-landing");
  await expectPreloaded(page, block.locator('[data-block="image"] img'));
  const firstCard = main
    .getByRole("list", { name: en.listing.products })
    .locator('[data-slot="product-card"]')
    .first()
    .locator('[data-slot="product-card-image"] img');
  await expect(firstCard).toHaveCount(1);
  await expect(firstCard).not.toHaveAttribute("fetchpriority", "high");
});

// The rest of the first row loads at once but is not preloaded: React's server renderer would add
// a preload for every eager <img> outside a <picture> (#395, D-149).
test("a category without a leading image preloads its first card's image", async ({
  page,
  request,
}) => {
  await loadStaticShell(page, request, "/women/clothing", { warm: true });
  const main = page.locator('main[data-template="category"]');
  await expect(main.locator('[data-slot="category-block"]')).toHaveCount(0);
  const cards = main
    .getByRole("list", { name: en.listing.products })
    .locator('[data-slot="product-card"]');
  const image = (index: number) => cards.nth(index).locator('[data-slot="product-card-image"] img');
  await expectPreloaded(page, image(0));
  for (const index of [1, 2, 3]) {
    await expect(image(index)).toHaveAttribute("loading", "eager");
    await expect(image(index)).not.toHaveAttribute("fetchpriority", "high");
  }
  await expect(image(4)).toHaveAttribute("loading", "lazy");
});

// The search page without a query is static: the heading, an empty box and the prompt
// (spec 03, section 1).
test("the search page's static shell holds its heading and search box", async ({
  page,
  request,
}) => {
  await loadStaticShell(page, request, "/search");
  const main = page.locator('main[data-template="search"]');
  await expect(main.getByRole("heading", { level: 1, name: en.search.title })).toBeVisible();
  const box = main.getByRole("search");
  await expect(box.getByRole("searchbox", { name: en.search.label })).toBeVisible();
  await expect(box.getByRole("button", { name: en.search.submit })).toBeVisible();
  await expect(main.getByText(en.search.prompt.replace("{min}", "3"))).toBeVisible();
});

// The cart page (P5-1, spec 05 section 4.1): the heading is the shell; the cart is the
// request-time hole, its placeholder in the shell (a full load knows no line count: one placeholder
// line, D-123), and the header's badge keeps its placeholder.
test("the cart page's static shell holds its heading and the cart's placeholder", async ({
  page,
  request,
}) => {
  await loadStaticShell(page, request, "/cart");
  const main = page.locator('main[data-template="cart"]');
  await expect(main.getByRole("heading", { level: 1, name: en.cart.pageTitle })).toBeVisible();
  await expect(main.locator('[data-slot="cart-page"][aria-busy="true"]')).toHaveCount(1);
  await expect(main.locator('[data-slot="cart-line-name"] [data-slot="placeholder"]')).toHaveCount(
    1,
  );
  await expect(main.locator('[data-slot="cart-empty"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="cart-count"]')).toHaveClass(/bg-muted/);
});

// The checkout (P6-13, spec 06 section 2): the reduced header and the heading are the shell; the
// quote is the request-time hole, its placeholder the three steps' heads. The proxy sends a visitor
// without a cart cookie to /cart, so the shell is read with one.
test("the checkout's static shell holds its header, heading and the steps' placeholder", async ({
  page,
  context,
}) => {
  await setCartCookie(context, "e2e-board-cart");
  await loadStaticShell(page, context.request, "/checkout");
  const main = page.locator('main[data-template="checkout"]');
  await expect(main.getByRole("heading", { level: 1, name: en.checkout.pageTitle })).toBeVisible();
  await expect(main.locator('[data-slot="checkout"][aria-busy="true"]')).toHaveCount(1);
  await expect(main.getByRole("heading", { level: 2 })).toHaveText([
    en.checkout.stepContact,
    en.checkout.stepDelivery,
    en.checkout.stepPayment,
    en.checkout.summary,
  ]);
  await expect(main.locator('[data-slot="checkout-line"]')).toHaveCount(0);
  const header = page.locator('header[data-slot="header"]');
  await expect(header.getByRole("link", { name: en.checkout.backToCart })).toBeVisible();
});

// The confirmation (P6-9): the order is read at request time with the visitor's cookies, so the
// shell is its placeholder in the order's layout, with "Order placed" above it.
test("the order confirmation's static shell holds its placeholder", async ({ page, request }) => {
  await loadStaticShell(page, request, "/checkout/confirmation/000000123");
  const main = page.locator('main[data-template="confirmation"]');
  const placeholder = main.locator('[data-slot="confirmation"][aria-busy="true"]');
  await expect(placeholder).toHaveCount(1);
  await expect(placeholder).toContainText(en.checkout.confirmationPlaced);
  await expect(placeholder.locator('[data-slot="confirmation-line"]')).toHaveCount(3);
  await expect(main).not.toContainText("000000123");
});

// "Find a guest order" (P6-9): whether `?order=` shows an order depends on the visitor's cookie, so
// the shell is the lookup form, the hole's fallback.
test("the guest order page's static shell holds the lookup form", async ({ page, request }) => {
  await loadStaticShell(page, request, "/sales/guest/view");
  const form = page.locator('main[data-template="guest-order"] [data-slot="guest-order-lookup"]');
  await expect(
    form.getByRole("heading", { level: 1, name: en.account.findGuestOrder }),
  ).toBeVisible();
  await expect(form.getByRole("button", { name: en.account.lookupSubmit })).toBeVisible();
});

// Magento's cancellation link (D-208): what it opens depends on the link, so the shell is the
// question's placeholder.
test("the guest cancellation's static shell holds its placeholder", async ({ page, request }) => {
  await loadStaticShell(page, request, "/sales/guest/cancel");
  await expect(
    page.locator(
      'main[data-template="guest-cancel"] [data-slot="guest-cancellation"][aria-busy="true"]',
    ),
  ).toHaveCount(1);
});

// A query's results are its route's request-time hole (D-078): the shell is the heading, the empty
// box and the results' placeholder: the frame with a page of placeholder cards (D-123).
test("a search's static shell holds its heading, search box and the results' placeholder", async ({
  page,
  request,
}) => {
  await loadStaticShell(page, request, "/search?q=paging");
  const main = page.locator('main[data-template="search"]');
  await expect(main.getByRole("heading", { level: 1, name: en.search.title })).toBeVisible();
  const box = main.getByRole("search");
  await expect(box.getByRole("searchbox", { name: en.search.label })).toHaveValue("");
  await expect(main.locator('[data-slot="product-card-placeholder"]')).toHaveCount(24);
  await expect(main.locator('[data-slot="product-card"]')).toHaveCount(0);
});

// P3-6: the data blocks read Magento through cached functions, so they are in the shell too: the
// acceptance examples on the CMS page `e2e-cms-blocks` and on the test page that renders the
// storefront's copy of the tree (tests/e2e/pages/cms-acceptance.test).
for (const path of ["/e2e-cms-blocks", "/default/e2e/cms-acceptance.test"]) {
  test(`the data blocks' static shell holds their products, categories and links (${path})`, async ({
    page,
    request,
  }) => {
    await loadStaticShell(page, request, path, { postponed: false });
    const main = page.locator('main[data-template="cms"]');
    await expect(main.locator('[data-block="hero"]').getByRole("link").first()).toHaveAttribute(
      "href",
      "/e2e/types",
    );
    await expect(
      main.locator('[data-block="product-carousel"] [data-slot="product-card"]'),
    ).toHaveCount(3);
    await expect(
      main.locator('[data-block="product-grid"] [data-slot="product-card"]'),
    ).toHaveCount(6);
    await expect(main.locator('[data-block="category-tiles"]').getByRole("link")).toHaveCount(2);
    await expect(main.locator('[data-block="faq"]')).toBeAttached();
    await expect(main.locator('[data-block="columns"]')).toBeAttached();
  });
}

// Spec 04 check 11: the published tree is prerendered into the CMS page's static shell, without the
// blocks validation drops.
test("a CMS page's static shell holds its published blocks", async ({ page, request }) => {
  await loadStaticShell(page, request, `/${E2E_CMS_PAGE}`, { postponed: false });
  const main = page.locator('main[data-template="cms"]');
  await expect(main.getByRole("navigation", { name: "Breadcrumb" })).toContainText("E2E CMS page");
  // The page names no heading and starts with a Hero: its title is the page's <h1> (D-108).
  await expect(main.getByRole("heading", { level: 1, name: E2E_HERO_TITLE })).toBeVisible();
  await expect(main.locator('[data-block="hero"]')).toHaveCount(1);
});

// Spec 04, section 6: the editor's frame is static; the document and everything else that needs the
// session render at request time. The proxy lets the request through on the cookie's presence alone.
test("the editor's static shell is its frame, without the session's content", async ({
  page,
  playwright,
  baseURL,
}) => {
  const request = await playwright.request.newContext({
    ...(baseURL && { baseURL }),
    extraHTTPHeaders: { cookie: "sf_editor=v1.broken" },
  });
  await loadStaticShell(page, request, "/editor/cms-page/2");
  const main = page.locator('main[data-template="editor"]');
  await expect(main.getByRole("heading", { level: 1, name: en.editor.title })).toBeVisible();
  await expect(main.locator('[data-slot="editor-skeleton"]')).toBeAttached();
  await expect(main.locator('[data-slot="editor-workspace"]')).toHaveCount(0);
  await request.dispose();
});

// P3-10 (spec 04, section 6): the full-page preview's static shell is the shop's header and footer
// around a skeleton; the draft, which needs the session, is not in it.
test("the full-page preview's static shell is the shop's frame, without the draft", async ({
  page,
  playwright,
  baseURL,
}) => {
  const request = await playwright.request.newContext({
    ...(baseURL && { baseURL }),
    extraHTTPHeaders: { cookie: "sf_editor=v1.broken" },
  });
  await loadStaticShell(page, request, "/editor/preview/cms-page/2");
  await expect(page.locator('[data-slot="header"]')).toBeVisible();
  await expect(page.locator('[data-slot="footer"]')).toBeAttached();
  await expect(page.locator('[data-slot="preview-skeleton"]')).toBeAttached();
  await expect(page.locator('[data-slot="preview-bar"]')).toHaveCount(0);
  await expect(page.locator('main[data-template="editor-preview"]')).toHaveCount(0);
  await request.dispose();
});

// Where a newsletter e-mail's link lands (P5-5, D-136): one fully static page per outcome, its
// heading, text and links all in the shell, nothing request-time.
for (const [path, title] of [
  ["/newsletter/confirmed", en.newsletter.confirmedTitle],
  ["/newsletter/unsubscribed", en.newsletter.unsubscribedTitle],
  ["/newsletter/link-invalid", en.newsletter.invalidTitle],
  ["/newsletter/link-failed", en.newsletter.failedTitle],
] as const) {
  test(`the newsletter page ${path}'s static shell is the whole page`, async ({
    page,
    request,
  }) => {
    await loadStaticShell(page, request, path, { postponed: false });
    const main = page.locator('main[data-template="newsletter-outcome"]');
    await expect(main.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(main.getByRole("link", { name: en.account.continueShopping })).toHaveAttribute(
      "href",
      "/",
    );
    await expect(main.getByRole("link", { name: en.newsletter.manage })).toHaveCount(
      path === "/newsletter/link-failed" ? 0 : 1,
    );
  });
}
