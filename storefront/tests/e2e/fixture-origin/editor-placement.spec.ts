import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";
import { ACCEPTANCE } from "@/tests/fixtures/cms/acceptance-tree";

import { failOnCspViolations } from "../support/csp";
import { editorControls, fixtureBlock, openAcceptance } from "../support/editor";

failOnCspViolations(test);

// A block's width and space in the editor (#330, D-133; spec 04, section 6), against the fixture
// origin, which seeds the acceptance tree as a CMS page's draft: the three choices on a top-level
// block of a page, each starting at the page's default and naming it, redrawing the block on the
// canvas as the shop draws it and kept by the save; none inside a Columns block or on a CMS block.

const m = en.blocks.placement;

/** One of the field panel's selects (Puck renders its fields twice; one is visible). */
const select = (page: Page, name: string) =>
  page.getByRole("combobox", { name, exact: true }).filter({ visible: true });

/** Puck's select keeps each option's value as JSON and names it by its `label` attribute. */
const value = (stored: string) => JSON.stringify({ value: stored });
const labels = async (page: Page, name: string) =>
  select(page, name)
    .locator("option")
    .evaluateAll((options) => options.map((option) => option.getAttribute("label")));

test.use({ viewport: { width: 1440, height: 900 } });

test("a page's block takes its width and space from the field panel, and keeps them", async ({
  page,
}) => {
  const canvas = await openAcceptance(page, 9210);
  const banner = canvas.locator('[data-block="banner"]');
  await banner.getByRole("heading", { level: 2, name: ACCEPTANCE.bannerHeading }).click();

  const width = select(page, m.width);
  await expect(width).toHaveValue(value("auto"));
  await expect
    .poll(() => labels(page, m.width))
    .toEqual([`Page default (${m.contained})`, m.contained, m.full, m.bleed]);
  await expect
    .poll(() => labels(page, m.spaceAbove))
    .toEqual([`Page default (${m.none})`, m.none, m.s, m.m, m.l]);

  // Contained on a CMS page: in the canvas's page column.
  const frame = await canvas.locator("body").boundingBox();
  const before = await banner.boundingBox();
  expect(before!.x).toBeGreaterThan(frame!.x);

  await width.selectOption({ label: m.full });
  await select(page, m.spaceAbove).selectOption({ label: m.l });
  await expect(banner).toHaveAttribute("data-width", "full");
  await expect.poll(async () => (await banner.boundingBox())?.width).toBe(frame!.width);
  await expect(banner).toHaveCSS("padding-top", "64px");

  // The save keeps the choices: the editor opens the draft again with them.
  await expect(editorControls(page).saveState).toHaveText(en.editor.allSaved, { timeout: 10_000 });
  await page.reload();
  const again = page.frameLocator('[data-slot="editor-canvas"] iframe');
  await again.locator('[data-block="banner"] h2').click();
  await expect(select(page, m.width)).toHaveValue(value("full"));
  await expect(select(page, m.spaceAbove)).toHaveValue(value("l"));
  await expect(again.locator('[data-block="banner"]')).toHaveAttribute("data-width", "full");
});

test("a block with a missing reference keeps its place on a page's canvas", async ({ page }) => {
  // The note above the carousel wraps the block, so the wrapper carries its placement (#403's review).
  const canvas = await openAcceptance(page, 9214);
  const wrapper = canvas.locator("[data-editor-missing]").locator("..");
  await expect(wrapper).toHaveAttribute("data-width", "contained");
  const frame = (await canvas.locator("body").boundingBox())!;
  const box = (await wrapper.boundingBox())!;
  expect(box.x).toBeGreaterThan(frame.x);
  expect(box.x + box.width).toBeLessThan(frame.x + frame.width);
});

test("only a block whose content can bleed offers edge to edge", async ({ page }) => {
  const canvas = await openAcceptance(page, 9211);
  await canvas.locator('[data-block="rich-text"]').first().click();
  await expect
    .poll(() => labels(page, m.width))
    .toEqual([`Page default (${m.contained})`, m.contained, m.full]);
});

test("a block inside Columns, and a CMS block's blocks, keep to their box", async ({ page }) => {
  const canvas = await openAcceptance(page, 9212);
  await canvas.getByText(ACCEPTANCE.columnStart).click();
  await expect(page.getByRole("textbox").filter({ visible: true }).first()).toBeAttached();
  await expect(select(page, m.width)).toHaveCount(0);
  await expect(select(page, m.spaceAbove)).toHaveCount(0);

  // A CMS block: shown on a category, a product or in a slot, its blocks keep to that box.
  const id = 9213;
  await fixtureBlock.draft(
    id,
    JSON.stringify({
      root: { props: {} },
      content: [
        {
          type: "Banner",
          props: {
            id: "b",
            heading: "Block banner",
            text: "",
            action: { label: "", link: null },
            tone: "muted",
          },
        },
      ],
    }),
  );
  await page.goto(`/editor/enter?code=${await fixtureBlock.code(id)}`);
  await expect(page.locator('[data-slot="editor-workspace"]')).toHaveAttribute(
    "data-state",
    "ready",
    {
      timeout: 15_000,
    },
  );
  await page
    .frameLocator('[data-slot="editor-canvas"] iframe')
    .getByRole("heading", { name: "Block banner" })
    .click();
  await expect(
    page
      .getByRole("textbox", { name: en.blocks.fields.heading, exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(select(page, m.width)).toHaveCount(0);
});
