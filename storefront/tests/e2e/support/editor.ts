import { crc32, deflateSync } from "node:zlib";

import { expect } from "@playwright/test";
import type { FrameLocator, Page } from "@playwright/test";

import { en } from "@/messages/en";
import { ACCEPTANCE_TREE } from "@/tests/fixtures/cms/acceptance-tree";

import { controlRequest, graphqlGet } from "./magento";

// One-time editor entry codes (spec 04, section 5), as Magento admin's "Edit visually" makes them: from
// Shubo_E2eFixtures' control route against local Magento, from the fixture origin otherwise. The
// fixture origin also plays the document routes; its control endpoints below change their state.

export type EntryCode = { code: string; type: "cms-page"; id: number };

/** Shubo_E2eFixtures' CMS page with a published tree (Definition::CMS_PAGES). */
export const E2E_CMS_PAGE = "e2e-cms";

/** The Hero of `e2e-cms`'s tree, the only block of it the storefront renders. */
export const E2E_HERO_TITLE = "E2E hero title";

/** Markers of Puck's stylesheet (`@puckeditor/core/no-external.css`): its variables and class names. */
export const PUCK_CSS = /--_puck|_Puck[A-Z]|puck-tokens/;

/** A tree of one Hero, as the editor saves one. */
export function heroTree(title: string, id = "hero-1"): string {
  return JSON.stringify({
    root: { props: {} },
    content: [{ type: "Hero", props: { id, title, subtitle: "" } }],
  });
}

/** Shubo_E2eFixtures' CMS page with one acceptance example of each block (P3-6). */
export const E2E_CMS_BLOCKS_PAGE = "e2e-cms-blocks";

async function e2eCmsPageId(identifier: string): Promise<number> {
  const { cmsPage } = await graphqlGet<{ cmsPage: { page_id: number } | null }>(
    "query ($id: String!) { cmsPage(identifier: $id) { page_id } }",
    { id: identifier },
  );
  if (!cmsPage) throw new Error(`no CMS page ${identifier}: run shubo:e2e-fixtures:install`);
  return cmsPage.page_id;
}

function fixtureOrigin(): string {
  const origin = process.env.FIXTURES_ORIGIN;
  if (!origin) throw new Error("FIXTURES_ORIGIN is not set");
  return origin;
}

async function fixtureControl(
  endpoint: string,
  type: string,
  id: number,
  extra: Record<string, unknown> = {},
): Promise<Response> {
  const response = await fetch(`${fixtureOrigin()}/__fixtures/${endpoint}`, {
    method: "POST",
    body: JSON.stringify({ type, id, ...extra }),
  });
  if (!response.ok) throw new Error(`${endpoint}: ${response.status}`);
  return response;
}

/**
 * A code for a CMS page: against local Magento the fixtures' page `identifier` (`e2e-cms` unless a
 * test names another; only read, never written, by these tests); against the fixture origin page `id`
 * (2 unless a test needs a document of its own).
 */
export async function editorEntryCode(id = 2, identifier = E2E_CMS_PAGE): Promise<EntryCode> {
  if (process.env.E2E_ORIGIN === "fixtures") {
    const response = await fixtureControl("editor-code", "cms-page", id);
    const { code } = (await response.json()) as { code: string };
    return { code, type: "cms-page", id };
  }
  const page = await e2eCmsPageId(identifier);
  const response = await controlRequest("POST", "editor-entry-code", {
    type: "cms-page",
    id: page,
  });
  if (!response.ok) {
    throw new Error(`editor-entry-code: ${response.status} ${await response.text()}`);
  }
  return { code: (await response.json()) as string, type: "cms-page", id: page };
}

/**
 * Local Magento only (Shubo_E2eFixtures, P3-8): a new, empty CMS page `e2e-editor-<name>` for one test,
 * and an entry code for it, for the first admin who may edit pages or for the test admin `e2e-editor`.
 */
export const editorPages = {
  /** `active: false` makes a disabled page, `heading` its content heading (P3-10). */
  create: async (
    name: string,
    options: { active?: boolean; heading?: string } = {},
  ): Promise<number> => {
    const response = await controlRequest("POST", "editor-page", { name, ...options });
    if (!response.ok) throw new Error(`editor-page: ${response.status} ${await response.text()}`);
    return (await response.json()) as number;
  },
  remove: async (name: string): Promise<void> => {
    const response = await controlRequest("POST", "editor-page/delete", { name });
    if (!response.ok) {
      throw new Error(`editor-page/delete: ${response.status} ${await response.text()}`);
    }
  },
  code: async (id: number, testEditor = false): Promise<string> => {
    const response = await controlRequest("POST", "editor-entry-code", {
      type: "cms-page",
      id,
      testEditor,
    });
    if (!response.ok) {
      throw new Error(`editor-entry-code: ${response.status} ${await response.text()}`);
    }
    return (await response.json()) as string;
  },
};

/** Local Magento only: the test admin `e2e-editor` and its role, with or without page publishing. */
export const testEditor = {
  set: async (publish: boolean): Promise<void> => {
    const response = await controlRequest("POST", "test-editor", { publish });
    if (!response.ok) throw new Error(`test-editor: ${response.status} ${await response.text()}`);
  },
  remove: async (): Promise<void> => {
    const response = await controlRequest("POST", "test-editor/delete", {});
    if (!response.ok) {
      throw new Error(`test-editor/delete: ${response.status} ${await response.text()}`);
    }
  },
};

/** Fixture origin only: ends the sessions started for this page, as a revoked role would. */
export async function revokeEditorSessions(id: number): Promise<void> {
  await fixtureControl("editor-revoke", "cms-page", id);
}

/** Fixture origin only: saves `json` as the page's draft, as an editor's save would. */
export async function saveFixtureDraft(id: number, json: string, schemaVersion = 1): Promise<void> {
  await fixtureControl("editor-draft", "cms-page", id, { json, schemaVersion });
}

/** Fixture origin only: a CMS block's entry code and draft (the full-page preview, P3-10). */
export const fixtureBlock = {
  code: async (id: number): Promise<string> => {
    const response = await fixtureControl("editor-code", "cms-block", id);
    return ((await response.json()) as { code: string }).code;
  },
  draft: async (id: number, json: string): Promise<void> => {
    await fixtureControl("editor-draft", "cms-block", id, { json });
  },
};

/** Fixture origin only: raises the page's lock version, as another editor's save would. */
export async function touchEditorDocument(id: number): Promise<void> {
  await fixtureControl("editor-touch", "cms-page", id);
}

/** A real PNG of one colour, `width` × `height`, that GD can decode (Magento decodes uploads). */
export function pngImage(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x80)]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", pixels),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Local Magento only: deletes an image a test uploaded (named `e2e…`) through the fixtures' control route. */
export async function deleteUploadedImage(path: string): Promise<void> {
  const response = await controlRequest("POST", "uploaded-image/delete", { path });
  if (!response.ok)
    throw new Error(`uploaded-image/delete: ${response.status} ${await response.text()}`);
}

/** Opens the acceptance tree in the editor: page `id` on the fixture origin, e2e-cms-blocks on Magento. */
export async function openAcceptance(page: Page, id: number): Promise<FrameLocator> {
  if (process.env.E2E_ORIGIN === "fixtures") {
    await saveFixtureDraft(id, JSON.stringify(ACCEPTANCE_TREE));
  }
  const { code } = await editorEntryCode(id, E2E_CMS_BLOCKS_PAGE);
  await page.goto(`/editor/enter?code=${code}`);
  await expect(page.locator('[data-slot="editor-workspace"]')).toHaveAttribute(
    "data-state",
    "ready",
    { timeout: 15_000 },
  );
  await canvasAtRest(page);
  return page.frameLocator('[data-slot="editor-canvas"] iframe');
}

/**
 * Waits until Puck's canvas has its final size and zoom (#541). Puck lays out the field panel at its
 * own default width (290 px) and applies the editor's (`SIDEBAR_WIDTH`, 256 px) in an effect, as the
 * inline `--puck-user-sidebar-right-width`, which can come after the workspace is ready; the canvas's
 * frame then widens by 34 px. Puck draws the page at a viewport's width (1280 px) scaled to fit that
 * frame and sets the scale again from a ResizeObserver, so a box read before and one read after
 * disagree (measured: 1126 px against 1133.3 px, the failure #541 saw). At rest the panel has its
 * width and the scaled canvas is as wide as its frame's content box, or unscaled when it is wider.
 */
export async function canvasAtRest(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const root = document.getElementById("puck-canvas-root");
          const frame = root?.parentElement;
          const layout = document.querySelector<HTMLElement>('[class*="PuckLayout-inner"]');
          if (!root || !frame || !layout) return false;
          // The panel's width is applied, and laid out: the grid's last column has it (no transition
          // or later frame still between the two).
          const panel = layout.style.getPropertyValue("--puck-user-sidebar-right-width").trim();
          if (panel === "") return false;
          const columns = getComputedStyle(layout).gridTemplateColumns.trim().split(/\s+/);
          if (parseFloat(columns[columns.length - 1]) !== parseFloat(panel)) return false;
          if (layout.getAnimations({ subtree: false }).length > 0) return false;
          const style = getComputedStyle(frame);
          const content =
            frame.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
          const drawn = root.getBoundingClientRect().width;
          return (
            root.getAnimations().length === 0 &&
            Math.abs(drawn - Math.min(content, root.offsetWidth)) < 0.5
          );
        }),
      { timeout: 15_000, message: "Puck's canvas reached its final size and zoom (#541)" },
    )
    .toBe(true);
}

/**
 * Drags a block from Puck's drawer onto the canvas with real mouse input (P0-6: synthetic pointer
 * events could not drop into an empty page), below the last block or into the empty root zone.
 */
export async function dragBlock(page: Page, block: string): Promise<void> {
  // The block list starts closed on a page with blocks (#328): open it from the header's toggle.
  const toggle = page.getByRole("button", { name: en.editor.toggleBlocks });
  if ((await toggle.getAttribute("aria-pressed")) !== "true") await toggle.click();
  const source = page.getByTestId(`drawer-item:${block}`).filter({ visible: true }).first();
  await source.scrollIntoViewIfNeeded();
  const from = await source.boundingBox();
  const zone = page
    .frameLocator('[data-slot="editor-canvas"] iframe')
    .locator('[data-puck-dropzone="root:default-zone"]');
  const to = await zone.boundingBox();
  if (!from || !to) throw new Error(`no drawer item ${block} or no drop zone`);
  const startX = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  // Near the bottom of the root zone: after the blocks it holds, or inside it when it is empty.
  const endX = to.x + to.width / 2;
  const endY = to.y + Math.max(to.height - 12, Math.min(to.height / 2, 24));
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 12, startY + 4, { steps: 4 });
  await page.mouse.move(endX, endY, { steps: 24 });
  await page.mouse.move(endX, endY + 2, { steps: 2 });
  await page.mouse.up();
}

/** A command in the editor header's "More" menu: `click()` opens the menu, then clicks it. */
function moreCommand(page: Page, name: string) {
  const button = page
    .locator('[data-slot="editor-more-menu"]')
    .getByRole("button", { name, exact: true });
  return {
    button,
    click: async (): Promise<void> => {
      await page.locator('[data-slot="editor-more"]').click();
      await button.click();
    },
  };
}

/**
 * Waits until the editor can take a command (#479). The workspace's `data-state="ready"` and the
 * header's buttons are in the server's HTML, so a click before the page hydrates does nothing. The
 * Hero's heading inside Puck's frame is drawn only once Puck has mounted in the browser: that is the
 * wait that proves hydration. The two checks after it hold from the server's HTML on, so they only
 * catch a command or an autosave still running at that point; a change Puck makes after mounting
 * may turn the draft unsaved later, which Publish handles by saving first.
 */
export async function expectEditorIdle(page: Page, heroTitle: string): Promise<void> {
  await expect(
    page.frameLocator('[data-slot="editor-canvas"] iframe').locator('[data-block="hero"] h2'),
  ).toHaveText(heroTitle);
  await expect(page.locator('[data-slot="editor-workspace"]')).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await expect(page.locator('[data-slot="editor-save-state"]')).toHaveAttribute(
    "data-state",
    "saved",
  );
}

/** The editor header's buttons and the workspace's state, as the workflow tests use them. */
export function editorControls(page: Page) {
  return {
    notice: page.locator('[data-slot="editor-notice"]'),
    published: page.locator('[data-slot="editor-published"]'),
    changes: page.locator('[data-slot="editor-changes"]'),
    saveState: page.locator('[data-slot="editor-save-state"]'),
    save: page.locator('[data-slot="editor-header-actions"]').getByRole("button", {
      name: en.editor.save,
    }),
    publish: page.locator('[data-slot="editor-header-actions"]').getByRole("button", {
      name: en.editor.publish,
      exact: true,
    }),
    // The header's "More" menu (#328): each command opens it first.
    discard: moreCommand(page, en.editor.discard),
    revisions: moreCommand(page, en.editor.revisions),
    fullPreview: moreCommand(page, en.editor.fullPreview),
    close: moreCommand(page, en.editor.close),
    canvas: page.frameLocator('[data-slot="editor-canvas"] iframe'),
  };
}
