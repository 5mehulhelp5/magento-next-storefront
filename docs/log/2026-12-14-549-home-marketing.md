### 2026-12-14 — #549 The home page as a marketing page: the design, then the code (D-196)

**The design.** A proposal for the owner: https://claude.ai/artifact/CZJiPqaAiXnCfEkJnvQv94. It shows today's home page, rendered by the fixture-origin build of `c52288b`, beside today's boards and the proposal. It has one line per section, the hero's photo-or-video choice with its bytes, and six questions. The boards are on a copy of the canvas: https://claude.ai/artifact/7oiv84fmzyRN7MjXBZ9fN6.
- The copy was started from the owner's live canvas (version `1797269832-a2f9`). Its Home boards were byte for byte the pinned ones; only #545's five files differed.
- The owner took every recommendation: hero A (a photo with the words in a panel), the upright phone photo, the brands as a still grid with no loop option, and the new order. He then asked for a bolder second round, and dropped it again. Its unfinished concepts stay on the copy's own page, "Home concepts (round 2, not approved)", drawn from their own component.
- Two corrections to the approved boards, made after the approval and reported to the coordinator for the owner:
  - The lookbook is redrawn as the existing Columns and Image blocks render it: a 32 px gap and small captions. The owner accepted it. He kept the bolder Sale band he first approved, so the Banner gained `size: "large"`, and the band is drawn as first approved, with the design system's outline button.
  - The hero title is drawn at 64/64 px (40/44 on phones). Neither size was a design-system token. The owner left the choice to the coordinator, who chose a display step. It is prepared on a design-system copy built on #580's: https://claude.ai/artifact/RgGubKwmQMSPhDAKTtqjra (`text-display`, `text-display-sm`, `heading-display`). It was pinned by #617, and the overlay Hero's title now uses it (`text-display-sm md:text-display`, a plain class string, never through `cn()`; spec 07 section 3). The split Hero keeps `text-2xl md:text-3xl`.

**The code.**
- **Hero, `layout: "overlay"`, and `phoneImage`.** The image runs across the block's box from md in a 21:9 frame (or the editor's 16:9), with the words in a panel over its lower start corner. On phones the image keeps its own proportions and the words sit under it.
  - `phoneImage` is a `<picture>` source. The shop's `Image` gained `art`, and each file is preloaded for its own media only.
  - The overlay plays no background video.
  - `split` stays the stored default.
  - The media queries moved to `lib/hooks/queries.ts`, a module without hooks, because a server view cannot import `lib/hooks/media.ts`.
- **BrandStrip, a still grid.** Its heading sits above the grid, with one column per brand up to six. The loop, its Pause button, `motion.tsx`, its keyframes, its browser tests and its design interaction are removed. On the home page it now takes a section's space.
- **Banner, `size: "large"`** (the owner kept the bolder Sale band he first approved): from md, a 44 px heading, 64 px above and below, and the words at the foot. `default` keeps every saved banner byte for byte, as the unchanged-tree snapshot shows.
- **`Shubo_DemoContent`'s home tree**, in the new order:
  - the Hero as overlay, with `cms-home-1` and, for phones, `cms-home-2`;
  - the promises;
  - the tiles;
  - New In;
  - the lookbook: Columns with two linked Image blocks;
  - the Banner, `tone: "inverse"`, `size: "large"`;
  - the brands;
  - Studio.
  
  Space is set to `none` where two sections' spaces would add up. Its unit test and README are updated.
- **Docs:** D-196; spec 04 (Hero, BrandStrip, the home page's flush blocks); spec 07 section 6 (no looping exception left); spec 11 section 1.1; spec 00 (`MEDIA`'s module).

**How it was verified.**
- `corepack pnpm check:local --commit`: every step ok, 1800 unit tests, including:
  - the overlay's markup, sizes, frames, phone art and no video;
  - the `Image` art direction and its two media-scoped preloads;
  - the brand grid;
  - the byte-for-byte snapshot, where only the BrandStrip's three lines changed, on purpose.
- `test:e2e --origin=fixtures`, the whole suite on this branch's build in this cloud session: 309 passed, along with `check:shell-tags` and `check:bundles`.
  - The four ✘ lines are `first-paint.spec.ts`'s own `test.fail` cases.
  - The run used the container's Chromium 1243 under Playwright 1255's name, through a scratch `PLAYWRIGHT_BROWSERS_PATH`. CI's `SESSION_SEAL_SECRET` placeholder and the local kv were the environment.
  - The fixture origin still holds the old home tree; the recording run will refresh it.
- Image bytes: staging's resizer (`/img/<width>/…`, WebP) for the demo's photos at 640, 960, 1280 and 1920 px.
- `php -l` on the changed PHP. **Not run:** Magento's PHPUnit (no Docker here), the local-Magento specs, the design boards and the lab budgets.

**What the Magento lane must still run, once the pull request is open:**
1. `magento-record.yml` for the branch, since the home tree changed.
2. `magento-pr-check.yml`: PHPUnit for `Shubo_DemoContent`, and the local-Magento specs the diff selects.
3. After the coordinator publishes the approved files into the owner's canvas:
   - the design pull (`design:source --record`);
   - the manifest's Home board sizes (4090 and 5330 px);
   - `design-export.yml` for the `home` page;
   - the design job, including the home route's bundle budgets.

The lab timing budgets run in the release check.
