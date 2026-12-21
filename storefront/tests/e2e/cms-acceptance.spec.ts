import { expect, test } from "@playwright/test";
import type { Locator } from "@playwright/test";

import { en } from "@/messages/en";
import { ACCEPTANCE } from "@/tests/fixtures/cms/acceptance-tree";
import { timeLeft } from "@/tests/e2e/support/time-left";
import { failOnCspViolations } from "./support/csp";

failOnCspViolations(test);

// The block set on the live site (P3-6; spec 04, sections 4.3 and 4.4), in both projects: the
// acceptance examples as a published tree, on Shubo_E2eFixtures' CMS page `e2e-cms-blocks` through
// the CMS route, and on the test-only page tests/e2e/pages/cms-acceptance.test, which renders the
// storefront's copy of the tree with the same renderer. Links, products and categories are read from
// Magento at render. Their static shells: shell/static-shell.spec.ts.

let started = 0;
test.beforeEach(() => {
  started = Date.now();
});

for (const [where, PAGE] of [
  ["the CMS page", "/e2e-cms-blocks"],
  ["the test page", "/default/e2e/cms-acceptance.test"],
] as const) {
  test.describe(where, () => {
    test("each block renders its acceptance example with Magento's data", async ({ page }) => {
      const response = await page.goto(PAGE);
      expect(response?.status()).toBe(200);
      const main = page.locator('main[data-template="cms"]');
      const block = (name: string) => main.locator(`[data-block="${name}"]`);
      await expect(main.locator("[data-block-error]")).toHaveCount(0);

      await expect(block("usp-bar").getByRole("listitem")).toHaveCount(3);
      await expect(block("usp-bar")).toContainText(ACCEPTANCE.usp);

      const hero = block("hero");
      // The page's <h1> on the CMS route, where the page names no heading (D-108); an h2 on the
      // test page, which has its own.
      await expect(
        hero.getByRole("heading", { level: PAGE === "/e2e-cms-blocks" ? 1 : 2 }),
      ).toHaveText(ACCEPTANCE.heroTitle);
      // A category link resolved to its path, a product link to the product's current URL key.
      await expect(hero.getByRole("link", { name: ACCEPTANCE.heroPrimary })).toHaveAttribute(
        "href",
        "/e2e/types",
      );
      await expect(hero.getByRole("link", { name: ACCEPTANCE.heroSecondary })).toHaveAttribute(
        "href",
        "/e2e-simple",
      );
      await expect(hero.getByRole("img", { name: "A floral scarf" })).toHaveAttribute(
        "src",
        /\/img\/\d+\/wysiwyg\/storefront\/e2e\/linen-edit\.png$/,
      );

      // #227: the store's brands. Their motion and the Hero's background video: cms-motion.spec.ts.
      await expect(block("brand-strip").getByRole("list").getByRole("link")).toHaveText([
        "Northlane",
        "Atelier Vale",
        "Common Thread",
      ]);

      const tiles = block("category-tiles");
      await expect(tiles.getByRole("link")).toHaveText(["E2E product types", "E2E paging"]);
      await expect(tiles.getByRole("link").first()).toHaveAttribute("href", "/e2e/types");

      // The deleted product drops out; the others keep the block's order, with Magento's prices.
      const carousel = block("product-carousel");
      await expect(carousel.locator('[data-slot="product-card"]')).toHaveCount(3);
      expect(
        await carousel
          .locator('[data-slot="product-card"]')
          .evaluateAll((cards) => cards.map((card) => card.getAttribute("data-sku"))),
      ).toEqual(["E2E-SIMPLE", "E2E-CONFIG", "E2E-BUNDLE"]);
      await expect(carousel).not.toContainText("A product that was deleted");
      await expect(carousel.locator('[data-slot="product-card"]').first()).toContainText(
        /\$[\d,]+\.\d{2}/,
      );
      await expect(
        carousel.getByRole("link", { name: ACCEPTANCE.carouselViewAll }),
      ).toHaveAttribute("href", "/e2e/types");

      await expect(block("banner")).toHaveAttribute("data-tone", "signal");
      await expect(
        block("banner").getByRole("link", { name: ACCEPTANCE.bannerAction }),
      ).toHaveAttribute("href", "/e2e/paging");
      await expect(
        block("media-text").getByRole("link", { name: ACCEPTANCE.mediaTextAction }),
      ).toHaveAttribute("href", "/e2e-cms");

      // The paging category's four dearest products, dearest first.
      const categoryGrid = block("product-grid").filter({
        hasText: ACCEPTANCE.categoryGridHeading,
      });
      const skus = await categoryGrid
        .locator('[data-slot="product-card"]')
        .evaluateAll((cards) => cards.map((card) => card.getAttribute("data-sku") ?? ""));
      expect(skus).toHaveLength(4);
      for (const sku of skus) expect(sku).toMatch(/^E2E-PAGE-\d{2}$/);
      expect([...skus].sort().reverse()).toEqual(skus);

      const productGrid = block("product-grid").filter({ hasText: ACCEPTANCE.productGridHeading });
      await expect(productGrid.locator('[data-slot="product-card"]')).toHaveCount(2);

      // Rich text through the sanitiser: the heading kept, the script dropped and never run.
      const richText = block("rich-text").first();
      await expect(richText.getByRole("heading", { level: 2 })).toHaveText(
        ACCEPTANCE.richTextHeading,
      );
      await expect(richText.locator("script")).toHaveCount(0);
      expect(await page.evaluate(() => "richTextScript" in window)).toBe(false);

      await expect(block("spec-table").getByRole("columnheader")).toHaveText([
        "Size",
        "Bust",
        "Waist",
      ]);
      await expect(block("spec-table").getByRole("rowheader")).toHaveText(["XS", "S"]);

      const columns = block("columns");
      await expect(columns).toHaveAttribute("data-layout", "halves");
      await expect(columns).toContainText(ACCEPTANCE.columnStart);
      await expect(columns).toContainText(ACCEPTANCE.columnEnd);
    });

    // Until the accordion's own chunk (#277) has loaded and hydrated, the block is its server frame
    // of native <details>, with no button, and the accordion is hidden (#442). On the server's first
    // requests after `next start`, or on a loaded machine, that takes longer than an assertion's
    // 5 s (#355), so the tests wait for the hand-over itself, for as long as the test has left.
    const ACCORDION = '[data-slot="accordion"][data-orientation]';
    const handedOver = async (faq: Locator) => {
      await expect(faq.locator(ACCORDION)).toBeVisible({ timeout: timeLeft(started) });
      await expect(faq.locator("details")).toHaveCount(0);
    };

    test("the first question is open and the questions open and close by keyboard", async ({
      page,
    }) => {
      await page.goto(PAGE);
      const faq = page.locator('[data-block="faq"]');
      await handedOver(faq);
      const question = faq.getByRole("button", { name: ACCEPTANCE.faqQuestion });
      // The first is open, as the CmsPage boards draw it (D-108).
      await expect(question).toHaveAttribute("aria-expanded", "true");
      await expect(faq.getByText(ACCEPTANCE.faqAnswer)).toBeVisible();
      // The accordion is shown only once it has hydrated, so it answers the first key.
      await question.focus();
      await page.keyboard.press("Enter");
      await expect(question).toHaveAttribute("aria-expanded", "false");
      await expect(faq.getByText(ACCEPTANCE.faqAnswer)).toBeHidden();
      await page.keyboard.press("Space");
      await expect(question).toHaveAttribute("aria-expanded", "true");
      await expect(faq.getByText(ACCEPTANCE.faqAnswer)).toBeVisible();
    });

    // A text fragment reveals a closed answer by the same rule as find-in-page, which a test cannot
    // drive directly. The browser looks for it when the page is parsed and when it has loaded; the
    // accordion hydrates later, so on a first load the reveal comes first, in the frame's native
    // <details> (#432). Each order is forced here.
    const FOUND = "Yes, until it ships.";
    const FRAGMENT = `#:~:text=${encodeURIComponent("until it ships")}`;

    test("a closed answer the browser finds before the accordion hydrates stays open", async ({
      page,
    }) => {
      // The app's scripts wait until the answer is shown, so nothing hydrates before the reveal.
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route(/\/_next\/static\/chunks\/.+\.js(\?|$)/, async (route) => {
        await held;
        await route.continue();
      });
      // The load event waits for the held scripts.
      await page.goto(`${PAGE}${FRAGMENT}`, { waitUntil: "commit" });
      const faq = page.locator('[data-block="faq"]');
      const answer = faq.getByText(FOUND);
      // Shown in the frame, which the browser opened (the accordion's copy is hidden).
      const inFrame = faq.locator("details").getByText(FOUND);
      await expect(inFrame).toBeVisible();
      // React has put the accordion's server HTML in (an inline script of its own, not held); it
      // stays hidden until it hydrates, and the frame with the found answer stays.
      await expect(faq.locator(ACCORDION)).toHaveCount(1);
      await expect(faq.locator(ACCORDION)).toBeHidden();
      await expect(inFrame).toBeVisible();
      // The shopper's keyboard focus is on the found item's question in the frame.
      await faq.locator("summary").nth(1).focus();
      release();
      // Hydrated: the accordion has taken over with the answer open, the first closed, and the
      // focus on the same question.
      await handedOver(faq);
      const question = faq.getByRole("button", { name: "Can I change my order?" });
      await expect(question).toHaveAttribute("aria-expanded", "true");
      await expect(question).toBeFocused();
      await expect(answer).toBeVisible();
      await expect(faq.getByText(ACCEPTANCE.faqAnswer)).toBeHidden();
    });

    test("a closed answer the browser finds after the accordion has hydrated opens", async ({
      page,
    }) => {
      await page.goto(PAGE);
      const faq = page.locator('[data-block="faq"]');
      const answer = faq.getByText(FOUND);
      // Hydrated: the accordion has taken the frame's place.
      await handedOver(faq);
      await expect(answer).toBeHidden();
      // The same document: only the fragment changes, so the browser looks for it again.
      await page.goto(`${PAGE}${FRAGMENT}`);
      await expect(faq.getByRole("button", { name: "Can I change my order?" })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      await expect(answer).toBeVisible();
    });

    test("the video loads nothing from its host until played", async ({ page }) => {
      const hosts: string[] = [];
      page.on("request", (sent) => {
        const url = new URL(sent.url());
        if (/youtube|vimeo|ytimg/.test(url.hostname)) hosts.push(url.hostname);
      });
      // The player is not loaded in the test: only its address is checked.
      await page.route(/youtube-nocookie\.com/, (route) => route.abort());
      await page.goto(PAGE);
      const video = page.locator('[data-block="video"]');
      await expect(video.locator("iframe")).toHaveCount(0);
      expect(hosts).toEqual([]);
      // The button answers once its block has hydrated: its code is its own chunk (#277), which
      // hydrates a moment after the page's.
      await expect(async () => {
        // Click only while there is no player: a click that took effect is not repeated.
        if ((await video.locator("iframe").count()) === 0) {
          await video
            .getByRole("button", { name: `Play video: ${ACCEPTANCE.videoTitle}` })
            .click({ timeout: 500 });
        }
        await expect(video.locator("iframe")).toHaveCount(1, { timeout: 500 });
      }).toPass();
      await expect(video.locator("iframe")).toHaveAttribute(
        "src",
        "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?autoplay=1&rel=0",
      );
      await expect(video.locator("iframe")).toHaveAttribute("title", ACCEPTANCE.videoTitle);
    });

    test("the carousel's buttons scroll it sideways", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(PAGE);
      const carousel = page.locator('[data-block="product-carousel"]');
      const list = carousel.getByRole("list", { name: ACCEPTANCE.carouselHeading });
      await expect(list).toHaveJSProperty("scrollLeft", 0);
      await carousel.getByRole("button", { name: en.blocks.productCarousel.next }).click();
      await expect.poll(() => list.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    });
  });
}
