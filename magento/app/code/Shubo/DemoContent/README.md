# Shubo_DemoContent

The demo shop's CMS content (task P3-9, spec 04 section 4.6, D-096): what the canvas's Main and Shell boards draw, as block trees for the storefront's visual editor.

**Demo only.** This storefront is sold per shop (D-036); a shop writes its own content. `cli/setup` runs this module's command exactly where it installs the demo catalogue (`Shubo_SampleCatalog`), right after it, and a shop's own setup installs neither. Its content refers to the catalogue's products, categories, pages and images, so it cannot run without them.

## What it installs

`bin/magento shubo:demo-content:install [--reset]` (`Model/Definition.php`):

- the home page's tree (D-196: the Hero across the window, the promises, the category tiles, New In, a two-photo lookbook, the sale banner in ink, the brands' grid and Studio), published on the catalogue's `home` page (the page named in `web/default/cms_home_page`); the page's own fields and HTML stay as the catalogue wrote them, and the storefront shows the tree;
- the CMS blocks `storefront-announcement`, `storefront-footer`, `storefront-nav-extra`, `storefront-delivery-note` and `storefront-contact` (the storefront's global slots; the last is the contact page's details, P5-9), each with its published tree;
- the page `terms-and-conditions`, a short demo text the footer links to, with its published tree and no HTML;
- visual trees for the demo's text pages (P3-13, D-114: the shop shows a page or block only from its tree): the catalogue's `about-us`, `customer-service`, `privacy-policy` and `lookbook`, which the footer links to, and the catalogue's category landing blocks `sale-landing` and `collections-landing`, saying what the catalogue's HTML says (`Model/Definition.php`, `textPages()` and `landingBlocks()`); the page and block rows stay the catalogue's, and one that is missing is skipped and named in the command's "missing" column and warning, so the rest of the install still runs;
- the catalogue's three home photographs (`cms-home-1` for the Hero, `cms-home-3` for Studio, `cms-home-2` for the Women menu's promo and the Hero's upright photo for phones; DS-4), and the lookbook's (two of them also on the home page) and the landing blocks' images (the catalogue's placeholders, as its HTML shows them), copied under `pub/media/wysiwyg/storefront/demo/` (a block's image may name no other folder). `Model/Definition.php` names slots, not files: `Model/CatalogueImages.php` asks the catalogue's own `SlotSource` for each slot's current file, `<slot>-<hash>.<ext>`, and the copy keeps that name, so a new image of a slot is a new URL and a republished tree (#291). A copy the definition no longer names is kept 31 days (the catalogue's rule for its own files, spec 08 section 7.5) and then deleted, unless someone changed it.

- the demo shop's delivery methods (P6-6, #68; spec 06: flat rate, and free shipping above an order total), Magento's own carriers at the default scope: `carriers/freeshipping/active` 1, `free_shipping_subtotal` 100, `title` "Free shipping", `name` "Orders over " and 100 in the store's base currency (`$100` in the demo), `sort_order` 1; `carriers/flatrate/active` 1, `title` "Flat rate", `sort_order` 2 (flat rate keeps Magento's price, 5 per item, and its method name "Fixed"). A shop's ordinary set-up of Magento's built-in methods, written only in the demo; each setting is kept as a shop's admin changed it, or set back to the system value, as the content is ("delivery setting" in the command's table; `--reset` writes it again).

References are written as markers (`@product` a SKU, `@category` a URL path of the default store view, `@cms` a page identifier) and filled in at install with this database's IDs, as the editor's pickers store them (`Model/References.php`). A missing one fails the install with its name. Trees are published by `Shubo_Content`'s `TreeInstaller`, as a publish writes them, under the author name `Shubo_DemoContent`.

## Editors' work is kept

It remembers what it created in the Magento flag `shubo_demo_content` (the blocks' and pages' IDs, the hash of each page and image it wrote) and touches nothing else: a block or page of the same identifier that it did not create is left alone ("kept"), `--reset` included. On a later run it changes its own content only while nobody else has: a tree only while its published revision is this module's and there is no draft; a page or an image only while it is as this module wrote it. Otherwise the row says "kept". `--reset` puts back its own content whatever an editor did (a draft is discarded, a new revision published). A run with an unchanged definition changes nothing.

## Tests

`cli/test unit` (`Test/Unit/Model/DefinitionTest.php`: block types, unique IDs, images, markers, the slots' block types, the terms link) and `cli/test integration` (`Test/Integration/InstallerTest.php`, against the test database, which has no catalogue: a definition of the test's own refers to `Shubo_E2eFixtures`' product and category and a page the test makes; install, a second run, an editor's publish, draft and page edit kept and then reset, a foreign block left alone, a missing demo page or block skipped and named, a missing reference).
