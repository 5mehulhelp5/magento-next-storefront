import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { failOnCspViolations } from "../support/csp";
import {
  editorControls,
  editorEntryCode,
  expectEditorIdle,
  fixtureBlock,
  heroTree,
  saveFixtureDraft,
  touchEditorDocument,
} from "../support/editor";

failOnCspViolations(test);

// The full-page preview (P3-10; spec 04, section 6) against the fixture origin, which plays
// Shubo_Content's document route: the saved draft between the shop's header and footer, opened from
// the editor in a new tab after saving what is on the canvas; a block alone in a neutral frame; an
// empty draft. Each test has a page or block of its own (9300 and up), which its repeats share: with
// --repeat-each they run one at a time (--workers=1, as every run here uses), not in parallel workers.
// The disabled page with its heading, against local Magento, is magento/editor-preview.spec.ts.

const canvasHero = (page: Page) =>
  page.frameLocator('[data-slot="editor-canvas"] iframe').locator('[data-block="hero"] h2');

async function openEditor(page: Page, id: number) {
  const { code } = await editorEntryCode(id);
  await page.goto(`/editor/enter?code=${code}`);
  await expect(page.locator('[data-slot="editor-workspace"]')).toHaveAttribute(
    "data-state",
    "ready",
  );
}

/** Clicks "Full-page preview" and answers the tab it opens, once it shows the preview. */
async function openPreview(page: Page, path: string) {
  const opened = page.context().waitForEvent("page");
  await editorControls(page).fullPreview.click();
  const preview = await opened;
  await preview.waitForURL((url) => url.pathname === path);
  return preview;
}

test("the editor opens the saved draft in a new tab between the shop's header and footer", async ({
  page,
}) => {
  await saveFixtureDraft(9300, heroTree("Preview hero"));
  await openEditor(page, 9300);
  await expect(canvasHero(page)).toHaveText("Preview hero");

  const preview = await openPreview(page, "/editor/preview/cms-page/9300");
  await expect(preview.locator('[data-slot="header"]')).toBeVisible();
  await expect(preview.locator('[data-slot="footer"]')).toBeVisible();
  const bar = preview.locator('[data-slot="preview-bar"]');
  await expect(bar).toContainText(en.editor.previewBar);
  await expect(bar.locator('[data-slot="preview-title"]')).toHaveText("E2E page 9300");
  await expect(bar.getByRole("link", { name: en.editor.backToEditor })).toHaveAttribute(
    "href",
    "/editor/cms-page/9300",
  );
  const main = preview.locator('main[data-template="editor-preview"]');
  await expect(main).toHaveAttribute("data-entity", "cms-page");
  // Without a content heading, the leading Hero's title is the page's <h1>, as on the shop (D-108),
  // and the breadcrumb names the page.
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Preview hero");
  await expect(main.getByRole("navigation", { name: "Breadcrumb" })).toContainText("E2E page 9300");
  await expect(preview.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  // The editor stays as it was in its own tab.
  await expect(canvasHero(page)).toHaveText("Preview hero");
});

test("an edit not saved yet is saved before the preview opens, and shows in it", async ({
  page,
}) => {
  await saveFixtureDraft(9301, heroTree("Before"));
  await openEditor(page, 9301);
  await canvasHero(page).first().click();
  await page
    .getByRole("textbox", { name: en.blocks.hero.title, exact: true })
    .filter({ visible: true })
    .fill("After, not saved yet");
  await expect(canvasHero(page)).toHaveText("After, not saved yet");

  const preview = await openPreview(page, "/editor/preview/cms-page/9301");
  await expect(preview.locator('main [data-block="hero"] :is(h1, h2)')).toHaveText(
    "After, not saved yet",
  );
  await expect(page.locator('[data-slot="editor-save-state"]')).toHaveText(en.editor.allSaved);
});

test("a block's draft is shown alone in a neutral frame", async ({ page }) => {
  await fixtureBlock.draft(9302, heroTree("Block preview"));
  const code = await fixtureBlock.code(9302);
  await page.goto(`/editor/enter?code=${code}`);
  await expect(page).toHaveURL(/\/editor\/cms-block\/9302$/);

  const response = await page.goto("/editor/preview/cms-block/9302");
  expect(response?.status()).toBe(200);
  const main = page.locator('main[data-template="editor-preview"]');
  await expect(main).toHaveAttribute("data-entity", "cms-block");
  const frame = main.locator('[data-slot="preview-block-frame"]');
  await expect(frame.locator('[data-block="hero"] h2')).toHaveText("Block preview");
  await expect(main.locator("article")).toHaveCount(0);
});

// The review of #286: the bar says whether the preview is the draft or the published content.
test("a published page with no draft is previewed as published", async ({ page }, testInfo) => {
  // A repeat in the same run (--repeat-each, a retry) finds the page published by the one before it,
  // so each has a title of its own (Publish is off when the draft equals what is published) and its
  // revision may be above 1 (#294).
  const title = `Live ${testInfo.repeatEachIndex}.${testInfo.retry}`;
  await saveFixtureDraft(9304, heroTree(title));
  await openEditor(page, 9304);
  await expectEditorIdle(page, title);
  const editor = editorControls(page);
  await editor.publish.click();
  const publishedAs = en.editor.publishedAs.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await expect(editor.notice).toHaveText(new RegExp(`^${publishedAs} \\d+\\.$`));

  await page.goto("/editor/preview/cms-page/9304");
  const bar = page.locator('[data-slot="preview-bar"]');
  await expect(bar.locator("strong")).toHaveText(en.editor.previewPublishedBar);
  await expect(bar.locator('[data-slot="preview-state"]')).toContainText(
    en.editor.previewSameAsPublished,
  );
  await expect(page.locator('main [data-block="hero"] :is(h1, h2)')).toHaveText(title);
});

test("after a conflict, Overwrite saves and opens the preview", async ({ page }) => {
  await saveFixtureDraft(9305, heroTree("Mine"));
  await openEditor(page, 9305);
  // Another editor's save, then an edit here: the save before the preview meets the newer draft
  // (sent at once, before the 2-second autosave).
  await touchEditorDocument(9305);
  await canvasHero(page).first().click();
  await page
    .getByRole("textbox", { name: en.blocks.hero.title, exact: true })
    .filter({ visible: true })
    .fill("Mine, edited");

  // The save before the preview meets the conflict: the tab it opened is closed again. The close
  // waiter is attached in the "page" event itself: attached after awaiting the tab, it could miss a
  // close that arrived with it (#294). A tab already closed when it is reported resolves at once.
  const closed = new Promise<void>((resolve) => {
    page.context().once("page", (tab) => {
      if (tab.isClosed()) resolve();
      else tab.once("close", () => resolve());
    });
  });
  await editorControls(page).fullPreview.click();
  await closed;
  const dialog = page.locator('[data-slot="conflict-dialog"]');
  await expect(dialog).toBeVisible();

  const opened = page.context().waitForEvent("page");
  await dialog.getByRole("button", { name: en.editor.overwrite }).click();
  const preview = await opened;
  await preview.waitForURL((url) => url.pathname === "/editor/preview/cms-page/9305");
  await expect(preview.locator('main [data-block="hero"] :is(h1, h2)')).toHaveText("Mine, edited");
});

test("a draft whose blocks the shop cannot show says so", async ({ page }) => {
  await saveFixtureDraft(
    9306,
    JSON.stringify({ root: { props: {} }, content: [{ type: "Gone", props: { id: "gone-1" } }] }),
  );
  await openEditor(page, 9306);
  await page.goto("/editor/preview/cms-page/9306");
  await expect(page.locator('[data-slot="preview-none-shown"]')).toHaveText(
    en.editor.previewNoneShown,
  );
  await expect(page.locator('[data-slot="preview-empty"]')).toHaveCount(0);
});

test("a draft with no blocks says so", async ({ page }) => {
  await openEditor(page, 9303);
  await page.goto("/editor/preview/cms-page/9303");
  await expect(page.locator('[data-slot="preview-empty"]')).toHaveText(en.editor.previewEmpty);
});

test("without the editor cookie the preview is a 404", async ({ request }) => {
  const response = await request.get("/editor/preview/cms-page/9300", { maxRedirects: 0 });
  expect(response.status()).toBe(404);
});

test("a cookie that does not unseal shows the session as ended, with the shop around it", async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([{ name: "sf_editor", value: "v1.broken", url: `${baseURL}/editor/` }]);
  const response = await page.goto("/editor/preview/cms-page/9300");
  expect(response?.status()).toBe(200);
  await expect(page.locator('[data-slot="header"]')).toBeVisible();
  await expect(page.locator('[data-slot="preview-problem"]')).toHaveText(en.editor.ended);
  await expect(page.locator('[data-slot="preview-bar"]')).toHaveCount(0);
});
