import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";
import { ACCEPTANCE, ACCEPTANCE_TREE } from "@/tests/fixtures/cms/acceptance-tree";

import { failOnCspViolations } from "../support/csp";
import {
  dragBlock,
  editorControls,
  editorEntryCode,
  expectEditorIdle,
  heroTree,
  revokeEditorSessions,
  saveFixtureDraft,
  touchEditorDocument,
} from "../support/editor";

failOnCspViolations(test);

// The editor's workflow (P3-4, P3-8; spec 04, sections 5 and 6) against the fixture origin, which
// plays Shubo_Content's routes with their signature check, sessions and lock versions, through the
// Puck canvas: Save draft and Publish in Puck's header, autosave, the conflict dialog, the check
// before a publish, revisions with their preview. Each test has a page of its own, so they run in
// parallel. The same workflow against local Magento is magento/editor-workflow.spec.ts.

/** The Hero's heading on the canvas, inside Puck's iframe. */
function heroHeading(page: Page) {
  return page.frameLocator('[data-slot="editor-canvas"] iframe').locator('[data-block="hero"] h2');
}

/** Selects the Hero on the canvas and types its title into Puck's field. */
async function setHeroTitle(page: Page, title: string) {
  // Puck renders its fields twice (wide and narrow layouts); one is visible.
  const field = page
    .getByRole("textbox", { name: en.blocks.hero.title, exact: true })
    .filter({ visible: true });
  // After a discard or a restore Puck mounts again, and a click before its new frame is ready
  // selects nothing: click until the Hero's fields show.
  await expect(async () => {
    await heroHeading(page).first().click();
    await expect(field).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
  await field.fill(title);
  await expect(heroHeading(page).first()).toHaveText(title);
}

async function open(page: Page, id: number) {
  const { code } = await editorEntryCode(id);
  await page.goto(`/editor/enter?code=${code}`);
  await expect(page.locator('[data-slot="editor-workspace"]')).toHaveAttribute(
    "data-state",
    "ready",
  );
  return editorControls(page);
}

async function openEditor(page: Page, id: number, title = "Draft") {
  await saveFixtureDraft(id, heroTree(title));
  const editor = await open(page, id);
  await expectEditorIdle(page, title);
  return editor;
}

test("Save draft and Publish are in the editor's header row, and Puck's own Publish is gone", async ({
  page,
}) => {
  const editor = await openEditor(page, 9110);
  const header = page.locator('[data-slot="editor-canvas"] header').first();
  await expect(header.locator('[data-slot="editor-header-actions"]')).toBeVisible();
  await expect(header.getByRole("button", { name: en.editor.publish, exact: true })).toHaveCount(1);
  await expect(editor.saveState).toHaveText(en.editor.allSaved);
});

test("draft, publish, revisions, restore and discard", async ({ page }) => {
  const id = 9101;
  const editor = await openEditor(page, id);
  // The editor's header row names the document (#328).
  await expect(
    page.locator('[data-slot="editor-header"]').getByRole("heading", { level: 2 }),
  ).toHaveText(`E2E page ${id}`);
  await expect(editor.published).toHaveText(en.editor.neverPublished);
  // The seeded draft can be published as it is.
  await expect(editor.publish).toBeEnabled();

  for (const [title, revision] of [
    ["First", 1],
    ["Second", 2],
  ] as const) {
    await setHeroTitle(page, title);
    await editor.save.click();
    await expect(editor.notice).toHaveText(en.editor.saved);
    await expect(editor.changes).toHaveText(en.editor.unpublishedChanges);
    await editor.publish.click();
    await expect(editor.notice).toHaveText(`${en.editor.publishedAs} ${revision}.`);
    await expect(editor.published).toHaveText(`${en.editor.published} ${revision}`);
    await expect(editor.changes).toHaveText(en.editor.noUnpublishedChanges);
  }

  // Saving the published tree again leaves no draft: nothing to publish.
  await editor.save.click();
  await expect(editor.notice).toHaveText(en.editor.saved);
  await expect(editor.publish).toBeDisabled();

  await editor.revisions.click();
  const list = page.getByRole("region", { name: en.editor.revisions });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.locator("[data-revision='2']")).toContainText(en.editor.currentRevision);

  await list.getByRole("button", { name: `${en.editor.restore} 1` }).click();
  await expect(editor.notice).toHaveText(en.editor.restored);
  await expect(heroHeading(page)).toHaveText("First");
  await expect(editor.changes).toHaveText(en.editor.unpublishedChanges);
  await expect(editor.published).toHaveText(`${en.editor.published} 2`);

  // Unsaved edits go only when the editor agrees (#349: a dialog, not window.confirm).
  await setHeroTitle(page, "Unsaved");
  await editor.discard.click();
  const drop = page.getByRole("dialog", { name: en.editor.dropUnsavedTitle });
  await expect(drop).toContainText(en.editor.dropUnsaved);
  await expect(drop.getByRole("button", { name: en.editor.cancel })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drop).toBeHidden();
  await expect(heroHeading(page)).toHaveText("Unsaved");
  await editor.discard.click();
  await drop.getByRole("button", { name: en.editor.dropUnsavedConfirm }).click();
  await expect(editor.notice).toHaveText(en.editor.discarded);
  await expect(heroHeading(page)).toHaveText("Second");
  await expect(editor.changes).toHaveText(en.editor.noUnpublishedChanges);

  // A full load reads the document again from Magento.
  await page.reload();
  await expect(heroHeading(page)).toHaveText("Second");
  await expect(editor.published).toHaveText(`${en.editor.published} 2`);
});

test("Publish saves unsaved edits first", async ({ page }) => {
  const editor = await openEditor(page, 9111);
  await setHeroTitle(page, "Published at once");
  await editor.publish.click();
  await expect(editor.notice).toHaveText(`${en.editor.publishedAs} 1.`);
  await expect(editor.saveState).toHaveText(en.editor.allSaved);
  await page.reload();
  await expect(heroHeading(page)).toHaveText("Published at once");
  await expect(editor.changes).toHaveText(en.editor.noUnpublishedChanges);
});

test("an edit undone before the autosave leaves nothing to publish", async ({ page }) => {
  const editor = await openEditor(page, 9115);
  // Published as Puck stores it (an edit fills in the Hero's default props).
  await setHeroTitle(page, "Live");
  await editor.publish.click();
  await expect(editor.notice).toHaveText(`${en.editor.publishedAs} 1.`);
  await expect(editor.publish).toBeDisabled();

  await setHeroTitle(page, "Live!");
  await setHeroTitle(page, "Live");
  // Within the autosave's pause Publish is on; it asks Magento nothing and says so.
  await editor.publish.click();
  await expect(editor.notice).toHaveText(en.editor.nothingToPublish);
  await expect(editor.published).toHaveText(`${en.editor.published} 1`);
  await expect(editor.saveState).toHaveText(en.editor.allSaved);
  await expect(editor.publish).toBeDisabled();
});

test("Overwrite after a conflicting discard discards, and keeps no edits", async ({ page }) => {
  const id = 9116;
  const editor = await openEditor(page, id, "Their draft");
  await touchEditorDocument(id);
  await editor.discard.click();
  const dialog = page.locator('[data-slot="conflict-dialog"]');
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: en.editor.overwrite }).click();
  await expect(editor.notice).toHaveText(en.editor.discarded);
  // Never published: the discarded draft leaves an empty page, not this tree saved again.
  await expect(editor.canvas.locator('[data-block="hero"]')).toHaveCount(0);
  await page.reload();
  await expect(editor.canvas.locator('[data-puck-dropzone="root:default-zone"]')).toBeVisible();
  await expect(editor.canvas.locator('[data-block="hero"]')).toHaveCount(0);
});

test("an autosave queued behind a discard does not save the dropped tree", async ({ page }) => {
  const editor = await openEditor(page, 9117, "Published");
  await editor.publish.click();
  await expect(editor.notice).toHaveText(`${en.editor.publishedAs} 1.`);

  // The discard's request is held past the autosave's pause, so the autosave queues behind it.
  let hold = true;
  await page.route(
    (url) => url.pathname.includes("/editor/cms-page/"),
    async (route) => {
      const request = route.request();
      if (hold && request.method() === "POST" && request.headers()["next-action"]) {
        hold = false;
        await new Promise((resolve) => setTimeout(resolve, 3_000));
      }
      await route.continue();
    },
  );
  await setHeroTitle(page, "Dropped");
  await editor.discard.click();
  await page
    .getByRole("dialog", { name: en.editor.dropUnsavedTitle })
    .getByRole("button", { name: en.editor.dropUnsavedConfirm })
    .click();
  await expect(editor.notice).toHaveText(en.editor.discarded, { timeout: 10_000 });
  await expect(heroHeading(page)).toHaveText("Published");
  // Past the autosave's pause, then Magento's draft: none, the published tree.
  await expect(editor.saveState).toHaveText(en.editor.allSaved);
  await page.waitForTimeout(3_000);
  await page.unroute((url) => url.pathname.includes("/editor/cms-page/"));
  await page.reload();
  await expect(heroHeading(page)).toHaveText("Published");
  await expect(editor.changes).toHaveText(en.editor.noUnpublishedChanges);
});

// Spec 04 check 12: the draft is saved after a pause, with no click.
test("a discard keeps the block list as the editor left it", async ({ page }) => {
  const editor = await openEditor(page, 9130, "Published");
  await editor.publish.click();
  await expect(editor.notice).toHaveText(`${en.editor.publishedAs} 1.`);
  await setHeroTitle(page, "Draft to drop");
  await editor.save.click();
  await expect(editor.notice).toHaveText(en.editor.saved);
  const toggle = page.getByRole("button", { name: en.editor.toggleBlocks });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  // Discarding loads Magento's answer by mounting Puck again (#328).
  await editor.discard.click();
  await expect(editor.notice).toHaveText(en.editor.discarded);
  await expect(heroHeading(page)).toHaveText("Published");
  await expect(page.getByRole("button", { name: en.editor.toggleBlocks })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByTestId("drawer-item:Hero").filter({ visible: true })).toHaveCount(1);
});

test("autosave stores the draft after a pause in editing", async ({ page }) => {
  const editor = await openEditor(page, 9112);
  await setHeroTitle(page, "Saved by itself");
  await expect(editor.saveState).toHaveText(en.editor.unsaved);
  await expect(editor.saveState).toHaveText(en.editor.allSaved, { timeout: 10_000 });
  await expect(editor.changes).toHaveText(en.editor.unpublishedChanges);
  await page.reload();
  await expect(heroHeading(page)).toHaveText("Saved by itself");
});

test("a block dragged with the mouse into an empty page is saved", async ({ page }) => {
  const editor = await open(page, 9113);
  await expect(editor.canvas.locator('[data-puck-dropzone="root:default-zone"]')).toBeVisible();
  await expect(editor.canvas.locator("[data-block]")).toHaveCount(0);
  await dragBlock(page, "Hero");
  await expect(editor.canvas.locator('[data-block="hero"]')).toHaveCount(1);
  await expect(editor.saveState).toHaveText(en.editor.allSaved, { timeout: 10_000 });
  await page.reload();
  await expect(editor.canvas.locator('[data-block="hero"]')).toHaveCount(1);
});

test("a save after someone else's opens the conflict dialog: overwrite", async ({ page }) => {
  const id = 9102;
  const editor = await openEditor(page, id);
  await touchEditorDocument(id);
  await setHeroTitle(page, "Mine");

  // The autosave meets the newer draft.
  const dialog = page.locator('[data-slot="conflict-dialog"]');
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  await expect(dialog.getByRole("heading")).toHaveText(en.editor.conflictTitle);
  await dialog.getByRole("button", { name: en.editor.overwrite }).click();
  await expect(dialog).toBeHidden();
  await expect(editor.notice).toHaveText(en.editor.saved);
  await page.reload();
  await expect(heroHeading(page)).toHaveText("Mine");
});

test("a save after someone else's opens the conflict dialog: load theirs", async ({ page }) => {
  const id = 9107;
  const editor = await openEditor(page, id);
  await saveFixtureDraft(id, heroTree("Theirs"));
  await setHeroTitle(page, "Mine");
  await editor.save.click();

  const dialog = page.locator('[data-slot="conflict-dialog"]');
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: en.editor.loadTheirs }).click();
  await expect(heroHeading(page)).toHaveText("Theirs");
  await expect(dialog).toBeHidden();
});

// Spec 04 check 13: a published revision is shown read-only without touching the draft.
test("a revision's preview shows it read-only and keeps the draft", async ({ page }) => {
  const editor = await openEditor(page, 9108, "Version one");
  await editor.publish.click();
  await expect(editor.notice).toHaveText(`${en.editor.publishedAs} 1.`);
  await setHeroTitle(page, "Version two");
  await editor.publish.click();
  await expect(editor.notice).toHaveText(`${en.editor.publishedAs} 2.`);
  await setHeroTitle(page, "Unsaved three");

  await editor.revisions.click();
  const list = page.getByRole("region", { name: en.editor.revisions });
  await list.getByRole("button", { name: `${en.editor.preview} 1` }).click();
  const preview = page.locator('[data-slot="revision-preview"]');
  await expect(preview).toHaveAttribute("data-revision", "1");
  await expect(preview.locator('[data-block="hero"] h2')).toHaveText("Version one");
  // The canvas is hidden, not replaced, and nothing can be saved or published meanwhile.
  await expect(page.locator('[data-slot="editor-canvas"]')).toBeHidden();
  await expect(editor.save).toBeHidden();

  await preview.getByRole("button", { name: en.editor.backToDraft }).click();
  await expect(preview).toBeHidden();
  await expect(heroHeading(page)).toHaveText("Unsaved three");

  // Restoring from the preview loads the revision into the draft. The edit is saved first, so the
  // restore runs without asking whenever the 2 s autosave lands (#402); the question it asks with
  // unsaved edits is the next test's.
  await editor.save.click();
  await expect(editor.notice).toHaveText(en.editor.saved);
  await editor.revisions.click();
  await list.getByRole("button", { name: `${en.editor.preview} 1` }).click();
  await preview.getByRole("button", { name: en.editor.restoreThis }).click();
  await expect(editor.notice).toHaveText(en.editor.restored);
  await expect(page.getByRole("dialog", { name: en.editor.dropUnsavedTitle })).toHaveCount(0);
  await expect(preview).toBeHidden();
  await expect(heroHeading(page)).toHaveText("Version one");
});

// Restoring from a revision's preview over unsaved edits asks first (spec 04, section 6). Every save
// of the edited tree is refused on the way, so the edit stays unsaved however long the steps take:
// the autosave may run at any point, and fails (#402).
test("restoring from a revision's preview asks first while the draft has unsaved edits", async ({
  page,
}) => {
  const editor = await openEditor(page, 9118, "Version one");
  await editor.publish.click();
  await expect(editor.notice).toHaveText(`${en.editor.publishedAs} 1.`);

  const unsaved = "Never saved";
  await page.route("**/*", (route) => {
    const request = route.request();
    return request.method() === "POST" &&
      request.headers()["next-action"] &&
      (request.postData() ?? "").includes(unsaved)
      ? route.abort("internetdisconnected")
      : route.fallback();
  });
  await setHeroTitle(page, unsaved);

  await editor.revisions.click();
  const list = page.getByRole("region", { name: en.editor.revisions });
  await list.getByRole("button", { name: `${en.editor.preview} 1` }).click();
  const preview = page.locator('[data-slot="revision-preview"]');
  await expect(preview).toHaveAttribute("data-revision", "1");

  // No: the preview stays, and the edit is still on the canvas behind it.
  await preview.getByRole("button", { name: en.editor.restoreThis }).click();
  const drop = page.getByRole("dialog", { name: en.editor.dropUnsavedTitle });
  await expect(drop).toContainText(en.editor.dropUnsaved);
  await drop.getByRole("button", { name: en.editor.cancel }).click();
  await expect(drop).toBeHidden();
  await expect(preview).toHaveAttribute("data-revision", "1");

  // Yes: the revision replaces the edit.
  await preview.getByRole("button", { name: en.editor.restoreThis }).click();
  await drop.getByRole("button", { name: en.editor.dropUnsavedConfirm }).click();
  await expect(editor.notice).toHaveText(en.editor.restored);
  await expect(preview).toBeHidden();
  await expect(heroHeading(page)).toHaveText("Version one");
  await expect(editor.saveState).toHaveText(en.editor.allSaved);
});

test("a block the code does not know stops the publish", async ({ page }) => {
  const id = 9109;
  await saveFixtureDraft(
    id,
    JSON.stringify({
      root: { props: {} },
      content: [
        { type: "Hero", props: { id: "hero-1", title: "Kept", subtitle: "" } },
        { type: "Retired", props: { id: "retired-1" } },
      ],
    }),
  );
  const editor = await open(page, id);
  await expectEditorIdle(page, "Kept");
  await editor.publish.click();
  const dialog = page.locator('[data-slot="publish-check-dialog"]');
  await expect(dialog).toHaveAttribute("data-kind", "errors");
  await expect(dialog.locator('[data-problem="unknown"]')).toContainText("Retired (retired-1)");
  await expect(dialog.getByRole("button", { name: en.editor.publishAnyway })).toHaveCount(0);
  await dialog.getByRole("button", { name: en.editor.fields.close }).click();
  await expect(editor.published).toHaveText(en.editor.neverPublished);
});

// Spec 04 check 5's second half: a product Magento does not show warns, and does not block.
test("a missing product warns before the publish and can be published over", async ({ page }) => {
  const id = 9114;
  await saveFixtureDraft(id, JSON.stringify(ACCEPTANCE_TREE));
  const editor = await open(page, id);
  // The large tree: Publish waits until Puck has mounted it and nothing is pending (#479).
  await expectEditorIdle(page, ACCEPTANCE.heroTitle);
  await editor.publish.click();
  const dialog = page.locator('[data-slot="publish-check-dialog"]');
  await expect(dialog).toHaveAttribute("data-kind", "warnings");
  await expect(dialog.locator('[data-problem="missingProduct"]')).toContainText("E2E-NO-SUCH-SKU");
  await expect(editor.published).toHaveText(en.editor.neverPublished);
  await dialog.getByRole("button", { name: en.editor.publishAnyway }).click();
  await expect(dialog).toBeHidden();
  await expect(editor.notice).toHaveText(`${en.editor.publishedAs} 1.`);
});

test("a session Magento no longer accepts ends the editor and keeps the unsaved tree", async ({
  page,
  context,
  baseURL,
}) => {
  const id = 9103;
  const editor = await openEditor(page, id);
  await setHeroTitle(page, "Unsaved");
  await revokeEditorSessions(id);

  await editor.save.click();
  await expect(editor.notice).toHaveText(en.editor.expired);
  await expect(page.locator('[data-slot="editor-workspace"]')).toHaveAttribute(
    "data-state",
    "expired",
  );
  // The cookie is cleared and the page rendered again without it; the canvas kept its tree.
  const cookies = await context.cookies(new URL("/editor/", baseURL).href);
  expect(cookies.find((c) => c.name === "sf_editor")).toBeUndefined();
  await expect(heroHeading(page)).toHaveText("Unsaved");
  await expect(editor.save).toBeDisabled();

  expect((await page.request.get(page.url(), { maxRedirects: 0 })).status()).toBe(404);
});

test("an action after the cookie ran out in the browser says the session expired", async ({
  page,
  context,
}) => {
  const editor = await openEditor(page, 9105);
  await setHeroTitle(page, "Unsaved");
  await context.clearCookies({ name: "sf_editor" });

  // The proxy lets the action through, and it finds no session (D-086).
  await editor.save.click();
  await expect(editor.notice).toHaveText(en.editor.expired);
  await expect(heroHeading(page)).toHaveText("Unsaved");
});

test("closing the editor ends the session and clears the cookie", async ({
  page,
  context,
  baseURL,
}) => {
  const editor = await openEditor(page, 9104);
  await editor.close.click();
  await expect(editor.notice).toHaveText(en.editor.closed);
  await expect(page.locator('[data-slot="editor-workspace"]')).toHaveAttribute(
    "data-state",
    "closed",
  );
  const cookies = await context.cookies(new URL("/editor/", baseURL).href);
  expect(cookies.find((c) => c.name === "sf_editor")).toBeUndefined();
});

// D-088: a draft saved by a later deployment (a schema version this code does not know) is shown but
// never saved over, so its data is not stored under the older version.
test("a draft of a later schema version is shown read-only and cannot be saved", async ({
  page,
}) => {
  const id = 9106;
  await saveFixtureDraft(id, heroTree("From a later version"), 99);
  const { code } = await editorEntryCode(id);
  await page.goto(`/editor/enter?code=${code}`);
  await expect(heroHeading(page)).toHaveText("From a later version");
  await expect(page.locator('[data-slot="editor-canvas-problem"]')).toHaveText(
    en.editor.newerSchema,
  );
  await expect(editorControls(page).save).toBeDisabled();
});
