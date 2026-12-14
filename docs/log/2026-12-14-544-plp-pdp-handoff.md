### 2026-12-14 — #544 Listing to product: the card's picture until the gallery's file loads

**Brief:** the coordinator's comments on #544. The owner chose option (a) for the image flash and the one-screen-ahead prefetch for the animation, both "to try and see" on staging (his answer is on #544).

**Done:**
- **The handoff (D-190, spec 07 section 8).**
  - The card's link passes its image's `currentSrc` with the morph (`ImageMorphSource`, `image-morph-context.tsx`).
  - After the morph, the product page's main image shows that picture, which the browser already has, until its own file has loaded (`product-gallery.tsx`): a plain `<img>` first in the box, with the gallery's image transparent over it until its `load`.
  - Without a morph the gallery is unchanged.
  - Only when the card's image is the same file as the gallery's first, compared by `sameImageFile`, Magento's image-cache copies set aside (review of #598). A `small_image` that is another picture than the base image leaves the gallery as before.
- **Not built: the prefetch one screen ahead.** Three implementations measured worse than `main` (below), so the branch does not carry it. D-190 records the attempt, and #593 follows it up.
- **Part 1 of #544:** the "640 requested twice" was an artifact of the test environment, not a bug (#544's comment):
  - images cannot load there (`ERR_NAME_NOT_RESOLVED`), and the `<img>` retried a failed preload;
  - served with staging's headers, the hero is requested once.
  - The five unrecorded requests are one `Route` lookup, for `women/clothing/skirts`.

**How it was verified:**
- **Unit:** `tests/unit/morph-handoff.test.tsx` (happy-dom) covers the card's picture first and in front, then the gallery's image alone after its `load`, and no interim picture without a morph or without a URL.
- **`check:local --commit`:** passed, with 1795 tests.
- **Browser, fixture origin, after #598's review:** the spec now uses the design system's morph pair, `/search?q=linen` → `/linen-wrap-dress`, whose card and gallery share a file. The `e2e/paging` products show Magento's placeholder files, `small_image.jpg` on the card and `image.jpg` in the gallery, two files. It also waits for the hover's page segment, and clicks for real, as the design check does: a dispatched click, or a click on the route tree's answer alone, did not run the morph on this pair, on `main` either. It passed 5 of 5 on the branch, and on `main`'s components it fails (the box stays `empty`).
- **Browser, fixture origin (first version):** `tests/e2e/listing-morph.spec.ts`, run in this cloud container with its Chromium 1243 headless shell (Playwright's pinned browser is not installed here) through a temporary copy that sets the executable.
  - It passed 3 of 3 on the branch.
  - Against `main`'s components it failed: the box stayed `empty`.
  - It serves `/img/` itself, because the fixture origin's media host does not resolve.
- **Measured** with a throwaway harness (not committed): the fixture-origin build, staging's real webp bytes, Lighthouse's mobile throttling modelled per response, and CPU ×4 on a 412×823 screen at DPR 1.75. The flow is `/women/clothing`, its first card hovered until its prefetch answered, then clicked. Median (range) of 5 runs, ms from the click:

| | Morph ran | Box empty after the morph | Picture in the box | Gallery's own file | Image bytes after the click | Listing LCP | Product page LCP (full load) |
|---|---|---|---|---|---|---|---|
| `main`, mobile | 5/5 | 815 (764–818) | 1347 | 1347 | 121 KB | 932 | 1292 |
| branch, mobile | 4/5 | **0** (0–1082: the run without a morph) | **358** (the card's 640) | 1384 | 121 KB | 964 | 1312 |
| `main`, none | 5/5 | 0 | 76 | 76 | 55 KB | 460 | 140 |
| branch, none | 5/5 | 0 | 99 | 99 | 55 KB | 496 | 156 |

- **The prefetch one screen ahead, measured and dropped.** The probe: the 7th card of `/women/clothing` scrolled to the middle, then tapped (phone) or clicked after a hover (desktop), at six dwell times, 3 runs each. On `main` the morph ran in 18/18 unthrottled phone taps and 18/18 desktop clicks.
  - **App Shell through `router.prefetch`:** 2/18 on the phone and 10/18 on the desktop. The App Shell carries only the route's tree, which arms the morph without making the page ready.
  - **Full prefetch through `router.prefetch(href, { kind: "full" })`:** 1/18 and 13/18.
  - **That, plus the link's own full prefetch:** 2/18 and 14/18.
  - In the last two the click armed the morph but the gallery mostly rendered outside `IMAGE_MORPH_WINDOW_MS`. The cause is not found.
  - The listing's LCP on the mobile profile was 948–1160 ms against 932.

**What the owner should look at on staging:** on a phone or with a slow connection (DevTools' "Slow 4G"), a listing card tapped after its page has loaded. The product page's image is the card's picture from the first frame, slightly softer, and sharpens a moment later. It should never be an empty box after the animation. On a fast connection there is nothing to see: the file arrives before the animation ends.

**Rules checked by hand** (spec 00 section 4): no cached function or session code touched (rules 1 to 4). The raw `<img>` has its lint exception with the reason (rules 24, 25). No user-facing string added (rule 22).
