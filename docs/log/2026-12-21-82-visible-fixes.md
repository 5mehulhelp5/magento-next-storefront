### 2026-12-21 — #82 (P7-8, part 1) The four changes a shopper sees

The coordinator decided the audit's thirteen points on #82 (2026-12-21), all as recommended, on the owner's word that v1's design questions go by the recommendation. Four are built here.

- **Wishlist cards:** the two buttons wrap where a card is too narrow (at 1024 px Remove ran up to 36 px past its card). `templates.spec.ts` checks longer text there again.
- **"Saved cards"** is out of the account menu until #70 builds `/account/cards`, which had no page behind it.
- **The menu drawer's first link** is 4 px lower, so its 24 px target clears the category's row (WCAG 2.5.8). Its `target` waiver is gone.
- **"Skip to content"** is the first stop on every shop page and the 404 page, to a wrapper around the page's content. Not in the checkout, whose header holds two links.

**The canvas** (spec 11 section 8.1). A copy, <https://claude.ai/artifact/W6DjFztKi8S6YCyM4xWL3G>, was made from the live canvas `1797890056-9395`, whose other differences from the pin were #71's cancellation boards. Three files changed: `Header.dc.html`, `Account.dc.html`, `AccountPages.dc.html` (its Saved cards board keeps the entry). The coordinator published them as `1797890539-b228`; read back, the three and `canvas.json` have the expected sha256. The pin takes that version, with #71's eight `Account-cancel*` boards as `pending`.

**The manifest:** the points kept as built name #82 as their decision, and the boards of later work say so (#70, #299, #378). #300's two regions stay expected-fail.

**Review of #655:** the skip link's target was `id="content"`, which a CMS heading "Content" also gets (D-108); it is `page_content` now, an id no heading can have.

**Verified:** the fixture origin, in the cloud container's Chromium: 125 browser tests, `templates.spec.ts` and `keyboard.spec.ts` among them, before the review; `keyboard.spec.ts` again after it. `check:local --commit` (unit tests included). The references were rendered by the export workflow, and the design boards are compared by CI. Not run: local Magento, a deployed preview, a screen reader.
