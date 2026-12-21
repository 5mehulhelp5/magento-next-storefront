import { expect, test } from "@playwright/test";

import { en } from "@/messages/en";

import { failOnCspViolations } from "../support/csp";
import { openAcceptance } from "../support/editor";

failOnCspViolations(test);

// A field edit redraws a block on the canvas (P3-6), against the fixture origin, which seeds the
// acceptance tree as a draft. Each example on the canvas is in ../editor-blocks.spec.ts.

test("a field edit redraws the block on the canvas", async ({ page }) => {
  const canvas = await openAcceptance(page, 9202);
  const banner = canvas.locator('[data-block="banner"]');
  await banner.getByRole("heading", { level: 2 }).click();
  // Puck renders its fields twice (wide and narrow layouts); one is visible.
  const heading = page
    .getByRole("textbox", { name: en.blocks.fields.heading, exact: true })
    .filter({ visible: true });
  await heading.fill("Summer sale");
  await expect(banner.getByRole("heading", { level: 2 })).toHaveText("Summer sale");
  await expect(page.locator('[data-slot="editor-changes"]')).toBeVisible();
});
