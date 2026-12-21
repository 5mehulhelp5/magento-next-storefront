# Shubo/north-loom: the customer e-mails' theme

Magento's customer e-mails in North Loom's look (P6-16, #223, D-214; the canvas's E-mails page). It holds e-mails only: the shop's pages are the storefront's.

**It does nothing until a store selects it.** Magento reads an e-mail's file from the store's theme first and from its own module second. Selected, the files here stand in for Magento's; any other theme brings Magento's own back. No template ID, plugin, preference or configuration default is changed.

- **Select it:** Content > Design > Configuration, the store view, "Applied Theme": North Loom e-mails. `cli/setup` selects it for the demo and staging (`SHOP_CONTENT=demo`); a real shop chooses for itself, and its set-up leaves Magento's own e-mails.
- **Edit an e-mail in the admin:** Marketing > Email Templates > Add New Template, "Load default template". The list has both versions of each e-mail: Magento's name alone is the stock one, "(Shubo/north-loom)" is ours. The saved copy is then chosen for its e-mail in Stores > Configuration, as with stock Magento.
- **What to fill in:** the footer shows the store's name, street, postcode and city (General > Store Information) and the support address (Store Email Addresses). The header shows the store's name; to show a logo, upload one and give its width (Design > Configuration, Transactional Emails).
- **Words a shop may want to change:** the refund's "3–5 working days".

| File | E-mail |
|---|---|
| `Magento_Email/email/header.html`, `footer.html` | Every customer e-mail; the header's `<style>` also dresses those without a board (invoice, updates), whose bodies stay Magento's |
| `Magento_Sales/email/` `order_new`, `shipment_new`, `creditmemo_new`, each with `_guest` | Order confirmation, shipment, refund. A customer's button opens `/account/orders/<number>`, a guest's `/sales/guest/view` |
| `Magento_Customer/email/` | Welcome (three cases), confirm account, password reset |
| `Magento_Newsletter/email/subscr_confirm.html` | Newsletter confirmation |
| `Magento_Sales/layout/shubo_email_*.xml`, `templates/shubo_email/` | The parts with data: lines, totals, tracking, payment. They extend Magento's own layouts under handles of their own, so a stock template still gets stock's table |
| `etc/view.xml` | The size of a line's picture |

Colours are the design tokens' light values as hex (`storefront/tests/unit/email-theme.test.ts` compares them). No font is downloaded: Archivo shows where the reader has it, else Helvetica or Arial.

**After a Magento upgrade:** `EmailsTest` (`magento/dev/tests/integration/testsuite/Shubo/NorthLoomEmails/`) fails when a stock file the theme replaces has changed. Read the change, carry it over if it matters, then update the hash.

Not shown, though stock's e-mails do: gift messages and SKUs (the boards draw neither), and a price on a shipment's line of which only a part shipped (Magento has no amount for it).
