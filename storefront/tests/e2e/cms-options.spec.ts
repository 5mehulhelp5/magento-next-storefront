import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { ACCEPTANCE } from "@/tests/fixtures/cms/acceptance-tree";

// #331's options as the browser draws them (D-137). The defaults keep the look before them, pinned
// here as computed styles for what no board measures (tests/e2e/pages/cms-bleed.test, the home
// page's layout of the acceptance blocks); the choices on a CMS page whose blocks set them
// (tests/e2e/pages/cms-options.test).

/** A token's colour as the browser resolves it, in the page's scheme or a forced one. */
async function token(page: Page, name: string, theme?: "light" | "dark"): Promise<string> {
  return page.evaluate(
    ([name, theme]) => {
      const probe = document.createElement("div");
      if (theme) probe.dataset.theme = theme;
      probe.style.color = `var(--${name})`;
      document.body.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    },
    [name, theme] as const,
  );
}

async function ratio(locator: Locator): Promise<number> {
  const box = (await locator.boundingBox())!;
  return box.width / box.height;
}

test.describe("the options' defaults (the look before #331)", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("headings at the start, no background, the buttons as before", async ({ page }) => {
    await page.goto("/default/e2e/cms-bleed.test");
    const block = (name: string) => page.locator(`main > [data-block="${name}"]`).first();
    // The home page's leading Hero is its h1 (D-108): its words at the start too.
    await expect(block("hero").locator("h1")).toHaveCSS("text-align", "start");
    for (const name of [
      "media-text",
      "banner",
      "product-carousel",
      "product-grid",
      "category-tiles",
      "spec-table",
      "faq",
    ]) {
      const heading = block(name).locator("h2").first();
      await expect(heading, name).toHaveCSS("text-align", "start");
    }
    for (const name of [
      "rich-text",
      "media-text",
      "faq",
      "spec-table",
      "product-carousel",
      "product-grid",
      "category-tiles",
    ]) {
      await expect(block(name), name).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(block(name), name).not.toHaveAttribute("data-surface");
    }
    const primary = await token(page, "primary");
    const background = await token(page, "background");
    const hero = block("hero");
    const main = hero.getByRole("link", { name: ACCEPTANCE.heroPrimary });
    const second = hero.getByRole("link", { name: ACCEPTANCE.heroSecondary });
    await expect(main).toHaveCSS("background-color", primary);
    await expect(main).toHaveCSS("min-height", "44px");
    await expect(second).toHaveCSS("background-color", background);
    await expect(second).toHaveCSS("border-top-color", await token(page, "input"));
    const studio = block("media-text").getByRole("link", { name: ACCEPTANCE.mediaTextAction });
    await expect(studio).toHaveCSS("background-color", background);
    await expect(studio).toHaveCSS("min-height", "36px");
    // The acceptance Banner is the signal band: its button is the outline one.
    const sale = block("banner").getByRole("link", { name: ACCEPTANCE.bannerAction });
    await expect(sale).toHaveCSS("background-color", background);
    await expect(sale).toHaveCSS("min-height", "44px");
    await expect(hero.locator('[data-slot="hero-image"] img')).toHaveCSS(
      "object-position",
      "50% 50%",
    );
  });

  test("a carousel right under the BrandStrip keeps its section space above (D-199)", async ({
    page,
  }) => {
    for (const path of ["/default/e2e/cms-bleed.test", "/default/e2e/cms-bleed-surface.test"]) {
      await page.goto(path);
      const carousel = page.locator(
        'main > [data-block="brand-strip"] + [data-block="product-carousel"]',
      );
      await expect(carousel).toHaveCSS("padding-top", "48px");
    }
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("the Hero's image in 4:3, MediaText's in 3:2", async ({ page }) => {
      await page.goto("/default/e2e/cms-bleed.test");
      const hero = page.locator('main > [data-block="hero"] [data-slot="hero-image"]');
      expect(await ratio(hero)).toBeCloseTo(4 / 3, 1);
      const media = page.locator('main > [data-block="media-text"] [data-slot="media-text-image"]');
      expect(await ratio(media)).toBeCloseTo(3 / 2, 1);
    });
  });
});

test.describe("a CMS page's blocks with their options", () => {
  const PAGE = "/default/e2e/cms-options.test";
  const block = (page: Page, name: string) =>
    page.locator(`main article > [data-block="${name}"]`).first();
  test.use({ viewport: { width: 1440, height: 900 } });

  test("draw the chosen heading level and alignment", async ({ page }) => {
    await page.goto(PAGE);
    const hero = block(page, "hero");
    await expect(hero.getByRole("heading", { level: 3, name: ACCEPTANCE.heroTitle })).toHaveCSS(
      "text-align",
      "center",
    );
    await expect(hero.locator("h2")).toHaveCount(0);
    const table = block(page, "spec-table");
    await expect(
      table.getByRole("heading", { level: 3, name: ACCEPTANCE.specTableHeading }),
    ).toHaveCSS("text-align", "center");
    await expect(
      block(page, "category-tiles").getByRole("heading", { name: ACCEPTANCE.tilesHeading }),
    ).toHaveCSS("text-align", "center");
    // The centred Banner stacks its words and button in the middle.
    const banner = block(page, "banner");
    const heading = (await banner
      .getByRole("heading", { name: ACCEPTANCE.bannerHeading })
      .boundingBox())!;
    const button = (await banner
      .getByRole("link", { name: ACCEPTANCE.bannerAction })
      .boundingBox())!;
    const frame = (await banner.boundingBox())!;
    const middle = frame.x + frame.width / 2;
    expect(Math.abs(heading.x + heading.width / 2 - middle)).toBeLessThan(2);
    expect(Math.abs(button.x + button.width / 2 - middle)).toBeLessThan(2);
    expect(button.y).toBeGreaterThan(heading.y + heading.height);
  });

  test("colour a section from the design system, its words off its edge, in both schemes", async ({
    page,
  }) => {
    await page.goto(PAGE);
    // Contained and muted: the box in the column, padded 40 px from md.
    const media = block(page, "media-text");
    await expect(media).toHaveAttribute("data-surface", "muted");
    await expect(media).toHaveCSS("background-color", await token(page, "muted"));
    for (const side of ["top", "right", "bottom", "left"]) {
      await expect(media, side).toHaveCSS(`padding-${side}`, "40px");
    }
    expect((await media.boundingBox())!.x).toBe(32);
    // Inverse: the other scheme's tokens, so its text keeps its tested pair; L above wins over the
    // surface's own 40 px.
    const text = block(page, "rich-text");
    await expect(text).toHaveCSS("background-color", await token(page, "background", "dark"));
    await expect(text).toHaveCSS("color", await token(page, "foreground", "dark"));
    await expect(text).toHaveCSS("padding-top", "64px");
    await expect(text).toHaveCSS("padding-bottom", "40px");
    // Full width: the colour across the window, the words in the column (a band draws its own
    // column, any other block is padded into it).
    const carousel = block(page, "product-carousel");
    expect(await carousel.boundingBox()).toMatchObject({ x: 0, width: 1440 });
    await expect(carousel).toHaveCSS("padding-left", "0px");
    expect(
      (await carousel.getByRole("heading", { name: ACCEPTANCE.carouselHeading }).boundingBox())!.x,
    ).toBe(32);
    const muted = await token(page, "muted-foreground", "dark");
    await expect(carousel.locator("[data-slot=carousel-list] li").first()).toBeVisible();
    const faq = block(page, "faq");
    expect(await faq.boundingBox()).toMatchObject({ x: 0, width: 1440 });
    await expect(faq).toHaveCSS("padding-left", "32px");
    expect((await faq.getByRole("heading", { name: ACCEPTANCE.faqHeading }).boundingBox())!.x).toBe(
      32,
    );
    // Inside the inverse band, the muted text is the other scheme's muted text.
    const inverseMuted = await carousel.evaluate((element) => {
      const probe = document.createElement("span");
      probe.className = "text-muted-foreground";
      element.append(probe);
      const colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });
    expect(inverseMuted).toBe(muted);

    await page.emulateMedia({ colorScheme: "dark" });
    await expect(text).toHaveCSS("background-color", await token(page, "background", "light"));
    await expect(text).toHaveCSS("color", await token(page, "foreground", "light"));
  });

  test("crop an image to the chosen frame around its focal point; the preload asks for the same file", async ({
    page,
  }) => {
    await page.goto(PAGE);
    const hero = block(page, "hero");
    const img = hero.locator('[data-slot="hero-image"] img');
    await expect(img).toHaveCSS("object-position", "20% 75%");
    const media = block(page, "media-text").locator('[data-slot="media-text-image"]');
    await expect(media.locator("img")).toHaveCSS("object-position", "0% 0%");
    expect(await ratio(media)).toBeCloseTo(1, 1);
    // The page's one high-priority preload is the Hero's image, with the img's own srcset and sizes.
    const preloads = page.locator('link[rel="preload"][as="image"][fetchpriority="high"]');
    await expect(preloads).toHaveCount(1);
    expect(await preloads.getAttribute("imagesizes")).toBe(await img.getAttribute("sizes"));
    expect(await preloads.getAttribute("imagesrcset")).toBe(await img.getAttribute("srcset"));
  });

  test("draw each button style; the signal band has no signal button", async ({ page }) => {
    await page.goto(PAGE);
    const background = await token(page, "background");
    const link = block(page, "hero").getByRole("link", { name: ACCEPTANCE.heroPrimary });
    await expect(link).toHaveCSS("text-decoration-line", "underline");
    await expect(link).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const studio = block(page, "media-text").getByRole("link", {
      name: ACCEPTANCE.mediaTextAction,
    });
    await expect(studio).toHaveCSS("background-color", await token(page, "primary"));
    const sale = block(page, "banner").getByRole("link", { name: ACCEPTANCE.bannerAction });
    await expect(sale).toHaveCSS("background-color", background);
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("the Hero's image in its 21:9 frame", async ({ page }) => {
      await page.goto(PAGE);
      const frame = block(page, "hero").locator('[data-slot="hero-image"]');
      expect(await ratio(frame)).toBeCloseTo(21 / 9, 1);
    });
  });
});

// The Hero's image box beside words taller than its frame (#414, D-155): it stretches to their
// height, and keeps to its column's width; before, it took its width from that height and its
// frame's ratio, wider than its column and the window (the home page scrolled sideways at 768 px).
test.describe("the Hero's image beside taller words, at md", () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  for (const [page, frame] of [
    ["/default/e2e/cms-bleed.test", 4 / 3],
    ["/default/e2e/cms-options.test", 21 / 9],
  ] as const) {
    test(`keeps to its column on ${page}`, async ({ page: tab }) => {
      await tab.goto(page);
      const image = tab.locator('main [data-block="hero"] [data-slot="hero-image"]').first();
      const { box, column, words } = await image.evaluate((element) => {
        const rect = (node: Element) => node.getBoundingClientRect().toJSON() as DOMRect;
        return {
          box: rect(element),
          // Inside the column's hairline on its left, measured as the box is (not rounded).
          column:
            element.parentElement!.getBoundingClientRect().width -
            Number.parseFloat(getComputedStyle(element.parentElement!).borderLeftWidth),
          words: rect(element.parentElement!.previousElementSibling!),
        };
      });
      // The case under test: its words are taller than the frame at the column's width.
      expect(words.height).toBeGreaterThan(column / frame + 1);
      expect(box.width).toBeCloseTo(column, 0);
      expect(box.height).toBeCloseTo(words.height, 0);
      expect(await tab.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
    });
  }
});
