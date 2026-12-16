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

**The design pull (2026-12-16).** The coordinator published the four Home boards and `canvas.json` into the owner's canvas (version `1797424496-68a6`). Against main's pin (`1797417088-eea5`, #618), the canvas differed by exactly those five files, and `canvas.json` only by the four boards' heights. They are pinned with `design:source --record`, and the manifest's Home boards are 4150 px (desktop) and 5330 px (phone). The Design type's own `dc-runtime.js` has also changed since it was pinned (a rebuild of its minified code, 197 599 → 197 795 bytes); it is not a canvas file, main's pin kept the older one too, and it stays as main has it. `design:source --check` passes; `check:local --commit`: every step ok, 1875 unit tests.

**The phone boards' height.** The first `design-export.yml` run on #621 stopped: in CI's pinned browser the phone boards render 5345 px tall, not the 5330 the canvas gave them. The second run, of Home-mobile-dark alone, measured 5345 too; the desktop boards passed at 4150. My 5330 had been measured outside the pinned image. The two phone files (only `hint-size` and `$preview`) and `canvas.json` (only the two `h`) were set to 5345 on the copy (version `1797425338-656c`). The coordinator published them (canvas `1797425367-7f34`), and they are pinned again with the manifest at 5345.

**The review (#621).** The Claude review found seven things:
- Five are fixed:
  - From md, the overlay's panel could rise above the Hero when it was taller than the 21:9 frame (768 to 1024 px). The image and the panel now share one grid cell, and a taller panel grows the section.
  - A centred large Banner pushed its words to the end. `md:items-end` now applies only when the banner is not centred.
  - The carousel under the BrandStrip got a doubled space on phones. D-137's rule is removed: **D-199**.
  - The brand list's keys.
  - `Image`'s doc comment.
  - `phoneImage` takes no focal point.
- Two are under "Later".

`check:local --commit`: every step ok, 1876 unit tests.

**The design run on the new recordings, and the owner's answer (2026-12-16).** The first `design` run on the refreshed recordings failed 48 checks, all on the four Home boards.
- The overlay title lacked the boards' −0.01em tracking. Fixed in code.
- The lookbook's box was contained, where the board draws a full-width section padded to the column. The demo tree's Columns is now `width: "full"`. The manifest pairs the board's two placeholder-labelled links to the page's, and does not compare the region's name (the pull request's "Loosened checks").
- Two board details the code could not match:
  - the board's six brands against the demo's three;
  - a stylesheet rule on phones that overrode the boards' inline spacing above New In and Studio and under the lookbook.

  Both fixes were drawn on the copy, with before/after pictures: https://claude.ai/artifact/D6MNRnn7TSpANvfFN3SyWH. The owner answered "u can decide these". The coordinator chose the copy's versions and published them (canvas `1797453873-5b7b`), and they are pinned. The phone boards are now 5185 px (160 px shorter; desktop stays 4150).
- The owner also accepted the three changes no board draws, shown at https://claude.ai/artifact/Xr2HfNyGjBVgm5EVov3zZT.
- Two listing tests (`listing-canvas.spec.ts`, the announcer and an open facet) failed now and then in full-suite runs. They clicked a filter link before hydration, so the click was a plain page load. They now wait for hydration.

**The last design differences (2026-12-16, evening).** With the approved boards pinned, the export at 5185 px passed on CI's browser. The Magento record ran once Docker Hub's pulls worked again; the two runs before it stopped on Docker Hub refusing the runners' pulls. The Magento check then passed on the recordings head (8814053): 221 local-Magento tests, PHPUnit unit 270 and integration 195, 1884 unit tests.
- Two comparison adjustments, accepted by the coordinator and listed under the pull request's "Loosened checks":
  - New In's phone crop follows the approved spacing (386 px).
  - The desktop footer is compared down to 365 of its 366 px rows (a blended last row).
- On phones the board draws New In as two rows and a note, the page as one sideways row. Every region below therefore sat 0.125 px apart on the pixel grid, and the brands and lookbook failed on whole shifted pixel rows (anti-aliasing is already excluded). Measured in Chromium: the brand boxes are equal to 1/100 px.
- The fix: the design harness gained an opt-in region flag, `alignSubpixel` (spec 11 §6). For the screenshot only, it moves the page region by under half a pixel onto the board region's phase. The 0.1 % limit is unchanged.
  - Only those two phone regions use it. Unit tests cover the phase arithmetic and the list of regions.
  - With it, all five checks were green (2ebb39d). A deliberate 1 px taller brand cell (51d3cd7, reverted) still failed the brands visual check at 1.97 %.

**Run on the pull request:** design-export for `home` (f4e0354, 1f6de35, 2ebb39d), magento-record (8814053), magento-pr-check on 8814053 (passed). Nothing Magento-facing changed after it.

The lab timing budgets run in the release check.

**Later.** The overlay Hero's image field offers the split layout's frames; making them follow `layout` changes what the editor shows, to be proposed first. An overlay Hero below the top level (in Columns, a category or a slot) gets the window's `sizes`, the limit D-155 records for the split layout. The Design type's newer `dc-runtime.js` is not pinned; pinning it re-renders every board's reference, so it belongs to its own change. `canvas.designSystemVersion` in `source.json` still names an older design-system version (left as it was, as the coordinator asked).
