import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { CAROUSEL, FAQ } from "./blocks";
import { MORPH_PRODUCT, CARD_LINK, GALLERY } from "./morph";
import { SETUP } from "./setup";

// Each interaction's end state (spec 11, section 5.4; #408): from the interaction's route, the
// action the interaction checks, done once and left done, so axe reads what the shopper is left
// with. Each returns the parts of the page axe includes: what the action opened or changed.

type EndState = (page: Page) => Promise<string[]>;

/** A SETUP step that opens the state, and the parts it opens. */
const opened =
  (step: string, include: string[]): EndState =>
  async (page) => {
    await SETUP[step]!(page);
    return include;
  };

export const END_STATES: Record<string, EndState> = {
  "menu-drawer": opened("open-menu-drawer", ['[data-slot="sheet-content"]']),
  "filter-drawer": opened("open-filter-drawer", ['[data-slot="filter-drawer"]']),
  "full-screen-gallery": opened("open-gallery", ['[data-slot="full-screen-gallery"]']),
  /** The palette with "linen" typed and its suggestions listed. */
  "search-palette": opened("open-search-palette", ['[data-slot="search-palette"]']),
  /** The first entry's panel open, with the header it hangs from. */
  "mega-menu": opened("open-mega-menu", [
    'header[data-slot="header"]',
    '[data-slot="navigation-menu-panel"]',
  ]),
  /** The dress's page, reached from its card on the search results: the whole page. */
  "product-morph": async (page) => {
    await page.locator(CARD_LINK).first().click();
    await page.waitForURL(`**${MORPH_PRODUCT}`);
    await page.locator(GALLERY).first().waitFor({ state: "visible" });
    await page.mouse.move(0, 0);
    return ["body"];
  },
  /** The carousel moved on by its Next arrow, Previous now on. */
  carousel: async (page) => {
    const carousel = page.locator(CAROUSEL).first();
    await carousel.scrollIntoViewIfNeeded();
    await carousel.getByRole("button", { name: "Next products" }).click();
    await expect(carousel.getByRole("button", { name: "Previous products" })).toBeEnabled();
    await page.mouse.move(0, 0);
    return [CAROUSEL];
  },
  /** The FAQ with its second answer opened too. */
  faq: async (page) => {
    const second = page.locator(`${FAQ} [data-slot="accordion-trigger"]`).nth(1);
    await second.click();
    await page
      .locator(`${FAQ} [data-slot="accordion-content"]`)
      .nth(1)
      .waitFor({ state: "visible" });
    await page.mouse.move(0, 0);
    return [FAQ];
  },
};
