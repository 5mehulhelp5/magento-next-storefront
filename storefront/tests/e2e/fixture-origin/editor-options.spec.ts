import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";
import { ACCEPTANCE } from "@/tests/fixtures/cms/acceptance-tree";

import { failOnCspViolations } from "../support/csp";
import { editorControls, openAcceptance } from "../support/editor";

failOnCspViolations(test);

// #331's options in the editor (D-137; spec 04, section 6), against the fixture origin, which seeds
// the acceptance tree as a CMS page's draft: each kind of option set in the field panel, redrawn on
// the canvas as the shop draws it, and kept by the save. Every list starts with what a block saved
// before #331 is drawn with.

const o = en.blocks.options;

/** One of the field panel's selects (Puck renders its fields twice; one is visible). */
const select = (page: Page, name: string) =>
  page.getByRole("combobox", { name, exact: true }).filter({ visible: true });

/** A select's options: Puck's name each by its `label` attribute, the image field's by its text. */
const labels = (page: Page, name: string, index = 0) =>
  select(page, name)
    .nth(index)
    .locator("option")
    .evaluateAll((options) =>
      options.map((option) => option.getAttribute("label") ?? option.textContent),
    );

test.use({ viewport: { width: 1440, height: 900 } });

test("a heading's level and alignment, a background and a button's style redraw the block and are kept", async ({
  page,
}) => {
  const canvas = await openAcceptance(page, 9220);

  // A section block's background.
  const text = canvas.locator('[data-block="rich-text"]').first();
  await text.click();
  await expect
    .poll(() => labels(page, o.background))
    .toEqual([o.backgroundDefault, o.backgroundMuted, o.backgroundInverse]);
  await select(page, o.background).selectOption({ label: o.backgroundInverse });
  await expect(text).toHaveAttribute("data-surface", "inverse");

  // The Banner's heading, and its button on the signal band: no signal button there.
  const banner = canvas.locator('[data-block="banner"]');
  await banner.getByRole("heading", { level: 2, name: ACCEPTANCE.bannerHeading }).click();
  await expect.poll(() => labels(page, o.headingLevel)).toEqual([o.h2, o.h3]);
  await select(page, o.headingLevel).selectOption({ label: o.h3 });
  await select(page, o.headingAlign).selectOption({ label: o.center });
  const heading = banner.getByRole("heading", { level: 3, name: ACCEPTANCE.bannerHeading });
  await expect(heading).toHaveCSS("text-align", "center");
  await expect.poll(() => labels(page, o.buttonStyle)).toEqual([o.secondary, o.link]);
  // Puck's radio input is hidden behind its label.
  await page
    .locator("label")
    .filter({ hasText: new RegExp(`^${en.blocks.banner.toneMuted}$`) })
    .filter({ visible: true })
    .click();
  await expect.poll(() => labels(page, o.buttonStyle)).toEqual([o.secondary, o.primary, o.link]);
  await select(page, o.buttonStyle).selectOption({ label: o.primary });
  const sale = banner.getByRole("link", { name: ACCEPTANCE.bannerAction });
  await expect(sale).toHaveClass(/bg-primary/);

  await expect(editorControls(page).saveState).toHaveText(en.editor.allSaved, { timeout: 10_000 });
  await page.reload();
  const again = page.frameLocator('[data-slot="editor-canvas"] iframe');
  await expect(again.locator('[data-block="rich-text"]').first()).toHaveAttribute(
    "data-surface",
    "inverse",
  );
  await expect(again.getByRole("heading", { level: 3, name: ACCEPTANCE.bannerHeading })).toHaveCSS(
    "text-align",
    "center",
  );
  await expect(again.getByRole("link", { name: ACCEPTANCE.bannerAction })).toHaveClass(
    /bg-primary/,
  );
});

test("an image's frame and focal point redraw the crop and are kept", async ({ page }) => {
  const canvas = await openAcceptance(page, 9221);
  const hero = canvas.locator('[data-block="hero"]');
  await hero.getByRole("heading", { name: ACCEPTANCE.heroTitle }).click();

  // The frames the Hero offers, its own first; the Hero's two buttons start at their own styles.
  await expect.poll(() => labels(page, o.frame)).toEqual(["As designed (4:3)", "16:9", "21:9"]);
  await expect(select(page, o.buttonStyle)).toHaveCount(2);
  expect(await labels(page, o.buttonStyle, 0)).toEqual([o.primary, o.secondary, o.link]);
  expect(await labels(page, o.buttonStyle, 1)).toEqual([o.secondary, o.primary, o.link]);

  const frame = hero.locator('[data-slot="hero-image"]');
  await expect(frame).toHaveClass(/aspect-\[4\/3\]/);
  await select(page, o.frame).selectOption({ label: "21:9" });
  await expect(frame).toHaveClass(/aspect-\[21\/9\]/);

  const img = frame.locator("img");
  await expect(img).toHaveCSS("object-position", "50% 50%");
  await page.getByLabel(o.focusAcross).filter({ visible: true }).fill("20");
  await page.getByLabel(o.focusDown).filter({ visible: true }).fill("80");
  await expect(img).toHaveCSS("object-position", "20% 80%");

  // A click on the field's image picks the point under the pointer. The point is read from where
  // the click landed: Playwright clicks at whole pixels, and the field's box can start between two
  // (on CI's Linux runner it did, and a point predicted from the box was 1% off).
  const area = page.locator('[data-slot="image-focus-area"]').filter({ visible: true });
  await area.evaluate((el) => {
    el.addEventListener(
      "click",
      (event) => {
        // `el` is typed as HTML or SVG, so the listener gets a plain Event; a click is a MouseEvent.
        const { clientX, clientY } = event as MouseEvent;
        const rect = el.getBoundingClientRect();
        el.dataset.landed = JSON.stringify([
          ((clientX - rect.left) / rect.width) * 100,
          ((clientY - rect.top) / rect.height) * 100,
        ]);
      },
      { once: true },
    );
  });
  const box = (await area.boundingBox())!;
  await area.click({
    position: { x: Math.round(box.width * 0.9), y: Math.round(box.height * 0.1) },
  });
  const [across, down] = JSON.parse((await area.getAttribute("data-landed"))!) as [number, number];
  expect(Math.abs(across - 90)).toBeLessThanOrEqual(2);
  expect(Math.abs(down - 10)).toBeLessThanOrEqual(2);
  const picked = `${Math.round(across)}% ${Math.round(down)}%`;
  await expect(img).toHaveCSS("object-position", picked);

  await expect(editorControls(page).saveState).toHaveText(en.editor.allSaved, { timeout: 10_000 });
  await page.reload();
  const again = page.frameLocator('[data-slot="editor-canvas"] iframe');
  const kept = again.locator('[data-block="hero"] [data-slot="hero-image"]');
  await expect(kept).toHaveClass(/aspect-\[21\/9\]/);
  await expect(kept.locator("img")).toHaveCSS("object-position", picked);

  // Back to the centre: nothing stored, the look before #331.
  await again.getByRole("heading", { name: ACCEPTANCE.heroTitle }).click();
  await page.getByRole("button", { name: o.focusCentre }).filter({ visible: true }).click();
  await expect(kept.locator("img")).toHaveCSS("object-position", "50% 50%");
});
