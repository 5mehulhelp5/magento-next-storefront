### 2026-12-21 — #223 P6-16: the customer e-mails' theme, not yet selected anywhere

**Built.** The Magento theme `Shubo/north-loom` (`magento/app/design/frontend/`): the shared header and footer, the seven e-mails with their guest and account variants, and the parts with data as layout handles of its own. No store selects it, so Magento still sends its own e-mails. Why a theme, against a module or templates in configuration: D-214.

**Waiting on the owner (#223, `needs-owner`):** whether to select it, the shipment button's target until #73, and near-white words on the button, where the boards draw black (built black until he answers).

**Left for after his answer:** selecting the theme (a line in `cli/setup`, the coordinator's), the e-mails in Mailpit with every link opened (`email-links.spec.ts`), and the eight boards made active.

**Verified.** `EmailsTest` (Magento's own senders, with the theme and without it) runs in the Magento check; its result is in the pull request. `tests/unit/email-theme.test.ts` compares every colour with the design tokens. The pictures and the by-eye comparison with the boards, at 648 and 390 px, come from a stand-in renderer with sample data, not from Magento. Not verified: a real mail client.

**Later:** the reset link's exact lifetime in the e-mail (Magento's templates cannot read it without a module).
