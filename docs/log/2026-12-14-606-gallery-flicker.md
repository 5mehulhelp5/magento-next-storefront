### 2026-12-14 — #606 Product page: no blank frame when the gallery's own file replaces the card's picture

**Brief:** issue #606. The owner saw the product page's picture flicker once, shortly after it showed, on staging after #598.

**Found** (reproduced in the cloud container, fixture-origin build, Chromium 1243 headless shell, every painted frame recorded with CDP's screencast and the gallery's box read in each):
- **Coming from a listing card, after the morph:** one painted frame of the empty box (`bg-muted`, grey 240, no variation) between the card's picture and the gallery's own image. It happened in 10 of 10 runs: 5 on a phone profile (412×823, DPR 1.75, CPU ×4, a 960×1200 file), 5 on desktop (unthrottled, a 2400×3000 file). The box's size never changed.
- **Cause:** the gallery removed the card's picture and made its own image opaque in the commit after its own image's `load` event. `load` comes before the image is decoded (`decoding="async"`), so the next frame painted neither: the card's picture was gone and the new image was not yet ready.
- **On a full load of the product page:** the box is empty until the image arrives, then shows it, with no flicker (phone profile, CPU ×4). The hand-over does not run there.

**Done:**
- `product-gallery.tsx`: at its own image's `load`, the gallery waits for `decode()` before it removes the card's picture. If `decode()` rejects, the stand-in ends anyway, since the file has loaded and a browser also rejects for images that still paint (review of #607). No layout change, and no extra request.
- Spec 07 section 8 says "loaded and decoded".

**How it was verified:**
- **Probe, measured (not committed):** with the fix, 0 blank frames after the card's picture in 9 of 9 morph runs (the 10th ran no morph), on both profiles. Without it, 1 blank frame in 10 of 10.
- **Browser, fixture origin:** `tests/e2e/listing-morph.spec.ts` checks the hand-over two ways.
  - **From the click on, each animation frame:** the box keeps its size, and goes from the card's picture (the gallery's image at opacity 0 over it) straight to the gallery's image, never empty. At that swap the gallery's image must already have decoded: a `decode()` asked for at its `load`, ahead of the gallery's own handler. This cannot miss a frame.
  - **From the end of the morph until the swap, every painted frame (CDP's screencast):** each must be the card's picture or the gallery's own. The gallery's file is a 1600×2000 noise PNG, held back by 2.5 s.
  - Results (review of #607 included): with the fix it passed 5 of 5. With `main`'s `product-gallery.tsx` it failed 5 of 5, on the swap check (`own decoded=false`). The first version, the screencast alone, had also failed 5 of 5 on `main`, each time on one frame with "mean 240.3, spread 0.0".
  - These runs used the container's own Chromium through a local config that is not committed. CI runs the spec with the pinned browser.
- **Unit:** `tests/unit/morph-handoff.test.tsx`: the card's picture stays after `load` until `decode()` resolves, and goes when `decode()` rejects.
- **`check:local --commit`:** passed, 1798 tests.
- **Not verified on staging:** the owner judges that there.

**Later:** none.
