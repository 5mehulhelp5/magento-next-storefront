### 2026-12-21 — #223 P6-16: the customer e-mails' theme, selected on the demo and staging

**Built.** The Magento theme `Shubo/north-loom` (`magento/app/design/frontend/`): the shared header and footer, the seven e-mails with their guest and account variants, and the parts with data as layout handles of its own. `cli/setup` selects it where the demo is installed (`SHOP_CONTENT=demo`) and writes `STORE_NAME` as the shop's name in Magento's store information everywhere; a real shop keeps Magento's own e-mails. Why a theme, against a module or templates in configuration: D-214.

**Decided (#223, the owner's word of 2026-12-21, "as recommended"):** the demo and staging select the theme and a real shop chooses for itself; the shipment's button opens the order page until #73; the button's words are near-white.

**The boards.** All eight are active: their header, content and footer against the HTML Magento sent (spec 11 section 4, `email`). The canvas's button words are near-white (`Email.dc.html`, one line). The canvas is pinned whole at `1797892076-d117`, so #82's and #71's changed boards come with it: the eight guest cancellation boards are `pending` until #71 merges.

**Verified.** `EmailsTest` (Magento's own senders, with the theme and without it) runs in the Magento check; its run is linked in the pull request. `tests/unit/email-theme.test.ts` compares every colour with the design tokens. `emails.spec.ts` (Magento check on a runner): Magento sends all seven, read in Mailpit, every link and picture opened. The boards: CI's `design` job. The pictures on #223 come from a stand-in renderer with sample data, not from Magento. Not verified: a real mail client.

**Later:** the reset link's exact lifetime in the e-mail (Magento's templates cannot read it without a module).
