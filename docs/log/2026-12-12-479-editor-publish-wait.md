### 2026-12-12 — #479 Editor tests wait for the mounted canvas before Publish

"A missing product warns before the publish and can be published over" failed once in CI (run 48966173575): the publish check's dialog never appeared. The trace in that run's artifact could not be read: the artifact's download host is not allowed by the cloud session's network, so the cause was traced from the code only. The workspace's `data-state="ready"` and the header's Publish button are both in the server's HTML (Puck is rendered on the server too), and the test clicked Publish as soon as that attribute showed. A click that lands before the page hydrates runs nothing, which fits what was seen: no dialog of any kind, and no "references could not be checked" in the log.

- `tests/e2e/support/editor.ts`: `expectEditorIdle(page, heroTitle)` waits on the page's state: the Hero's heading inside Puck's frame (drawn only once Puck has mounted in the browser), the workspace's `aria-busy="false"` (no command running) and the save state's `data-state="saved"` (no autosave pending or running). No sleep, no longer timeout.
- `editor-actions.spec.ts`: the missing-product test and "a block the code does not know stops the publish" call it before Publish; `openEditor()` uses it in place of its heading check.
- `editor-preview.spec.ts`: "a published page with no draft is previewed as published" clicked Publish straight after opening too; it waits the same way. The other editor specs (fixture origin and local Magento) act on the canvas before any header command, so they already wait for the mount.
- `docs/WORKFLOW.md`, section 4: the flaky paragraph no longer names #479 as open.

**Verified:** `check:local --commit` in a cloud session (static checks and unit tests). The browser specs run in CI's `browser` job only (a cloud session has no Playwright browsers of the project's); its runs on this branch are recorded on #479 and the pull request.
