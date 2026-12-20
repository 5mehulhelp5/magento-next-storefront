<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Api;

/**
 * The browser tests' control channel (spec 10, section 1). Each method needs the X-E2E-Token header and accepts only
 * the fixtures' SKUs (prefix E2E-). Changes are saved through the product repository, so Magento's cache tags, the
 * Varnish purge and the cache bridge follow as for an admin save.
 * @api
 */
interface ControlInterface
{
    /**
     * Puts every fixture product's price and stock back to its definition.
     *
     * @return string[] the SKUs that were changed
     */
    public function reset(): array;

    /**
     * @param string $sku
     * @return \Shubo\E2eFixtures\Api\Data\ProductStateInterface
     */
    public function getProduct(string $sku): Data\ProductStateInterface;

    /**
     * @param string $sku
     * @param float $price
     * @return \Shubo\E2eFixtures\Api\Data\ProductStateInterface
     */
    public function setPrice(string $sku, float $price): Data\ProductStateInterface;

    /**
     * Sets the quantity; the product is in stock when the quantity is above zero.
     *
     * @param string $sku
     * @param float $qty
     * @return \Shubo\E2eFixtures\Api\Data\ProductStateInterface
     */
    public function setStock(string $sku, float $qty): Data\ProductStateInterface;

    /**
     * Enables or disables the product (spec 04 check 5); `reset` enables it again.
     *
     * @param string $sku
     * @param bool $enabled
     * @return \Shubo\E2eFixtures\Api\Data\ProductStateInterface
     */
    public function setStatus(string $sku, bool $enabled): Data\ProductStateInterface;

    /**
     * Saves the product unchanged, which emits its cache tags as an admin save does.
     *
     * @param string $sku
     * @return \Shubo\E2eFixtures\Api\Data\ProductStateInterface
     */
    public function saveProduct(string $sku): Data\ProductStateInterface;

    /**
     * What shubo:nextcache:status shows.
     *
     * @return \Shubo\E2eFixtures\Api\Data\BridgeStatusInterface
     */
    public function getCacheBridgeStatus(): Data\BridgeStatusInterface;

    /**
     * A one-time editor entry code (spec 04, section 5) for the first active admin who may edit that kind of entity,
     * or for the test admin `e2e-editor` when `testEditor` is true, in the entity's first store view, as "Edit
     * visually" makes it. The test exchanges it at the storefront's `/editor/enter`.
     *
     * @param string $type `cms-page` or `cms-block`
     * @param int $id
     * @param bool $testEditor
     * @return string
     */
    public function createEditorEntryCode(string $type, int $id, bool $testEditor = false): string;

    /**
     * A new, empty CMS page `e2e-editor-<name>` in all store views for one editor test; one left by an earlier run
     * is removed first.
     *
     * @param string $name 1–40 lower-case letters, digits and hyphens
     * @param bool $active false for a disabled page, which the shop does not show
     * @param string $heading the page's content heading
     * @return int the page's ID
     */
    public function createEditorPage(string $name, bool $active = true, string $heading = ''): int;

    /**
     * Deletes the page `e2e-editor-<name>` with its document and revisions.
     *
     * @param string $name
     * @return bool whether there was one
     */
    public function deleteEditorPage(string $name): bool;

    /**
     * Makes the test admin `e2e-editor` and its role "E2E visual editor" when missing, and gives the role the
     * page publish permission or takes it away; it may always open, save and restore pages.
     *
     * @param bool $publish
     * @return int the admin's user ID
     */
    public function setTestEditor(bool $publish): int;

    /**
     * Removes the test admin and its role.
     *
     * @return bool whether either was there
     */
    public function deleteTestEditor(): bool;

    /**
     * Deletes an image the browser tests uploaded through the editor: only a file under
     * `wysiwyg/storefront/` whose name starts with `e2e-`, as the tests name their uploads. Answers whether a
     * file was there.
     *
     * @param string $path relative to the media folder, as the upload answered it
     * @return bool
     */
    public function deleteUploadedImage(string $path): bool;

    /**
     * Turns the test-only GraphQL fault on or off (#234): while on, products(search: "e2e-graphql-fault") answers
     * "Internal server error" in errors[]. Not part of `reset`, so other specs' resets cannot race the test that set it;
     * that test turns it off.
     *
     * @param bool $enabled
     * @return bool whether it is on now
     */
    public function setGraphQlFault(bool $enabled): bool;

    /**
     * Points the cache bridge's primary target at its configured URL on another port for ten minutes (#258), so a
     * browser test's own server receives what a save sends, and clears that target's back-off; 0 restores the
     * configured URL at once. Compare-and-set: refused (400) unless the port in force is $expected, so parallel runs
     * neither take nor release each other's. Not part of `reset`: the test that sets it clears it.
     *
     * @param int $port 1–65535, or 0
     * @param int $expected the port in force now, 0 for none (a lapsed one counts as none)
     * @return int the port in force now, or 0
     */
    public function setCacheBridgePort(int $port, int $expected = 0): int;

    /**
     * Writes the board carts (CartFixtures::CARTS) again under their fixed masked IDs, as the definition says (P5-1):
     * those `cartIds` names, or all of them. Not part of `reset`: only the cart tests change them. A spec names its
     * own carts, so a reset in one spec never empties a cart another spec, running beside it, is reading (#418).
     *
     * @param string[] $cartIds
     * @return string[] the masked cart IDs written
     */
    public function resetCarts(array $cartIds = []): array;

    /**
     * A customer token for a fixture customer (CartFixtures::CUSTOMERS), as generateCustomerToken makes one, so a
     * test can sign in without the customer's password (P5-1; P5-2 builds sign-in).
     *
     * @param string $email
     * @return string
     */
    public function customerToken(string $email): string;

    /**
     * Ends every session of a test customer (an address `e2e-…@example.com`): each customer token issued so far is
     * refused from now on, as Magento refuses a token past its expiry (P5-3, spec 05 check 5).
     *
     * @param string $email
     * @return bool
     */
    public function expireCustomerTokens(string $email): bool;

    /**
     * Places, invoices and ships an order with a tracking number for a test customer (an address `e2e-…@example.com`),
     * as the install does for the first fixture customer (P5-4); with `shipped` false, places it only: not invoiced,
     * not shipped, so Magento can still cancel it (#401); with `shipped` false and `paid` true, invoices it without
     * shipping it, which Magento cancels by a refund. Answers the order's number.
     *
     * @param string $email
     * @param bool $shipped
     * @param bool $paid
     * @return string
     */
    public function placeOrder(string $email, bool $shipped = true, bool $paid = false): string;

    /**
     * Places an order of `E2E-DOWNLOAD` for a test customer (an address `e2e-…@example.com`): invoiced, which makes
     * its link available, or not, which leaves it pending; `downloads` above 0 limits the link to that many downloads
     * (#441). Answers the order's number.
     *
     * @param string $email
     * @param bool $invoiced
     * @param int $downloads
     * @return string
     */
    public function placeDownloadOrder(string $email, bool $invoiced = true, int $downloads = 0): string;

    /**
     * Deletes a cart by its masked ID, as Magento's quote cleanup or an order placed elsewhere leaves it (P5-3, spec 05
     * check 6): a guest cart or a test customer's, never a board cart. Answers whether there was one.
     *
     * @param string $cartId
     * @return bool
     */
    public function deleteCart(string $cartId): bool;

    /**
     * Turns the test-only account confirmation on or off (#360): while on, Magento asks every new customer to
     * confirm the address, as with `customer/create_account/confirm` set, without writing that setting. It switches
     * itself off after ten minutes. Compare-and-set: refused (400) unless its state is $expected, so test runs in
     * parallel worktrees do not take or end each other's (two requests in the very same instant can both pass the
     * check, as with the cache bridge's port: test-only, and one local-Magento run at a time is the rule). Not part of `reset`: the test that turns it on turns it
     * off.
     *
     * @param bool $enabled
     * @param bool $expected whether it is on now (a lapsed one counts as off)
     * @return bool whether it is on now
     */
    public function setAccountConfirmation(bool $enabled, bool $expected = false): bool;

    /**
     * Turns the test-only order cancellation on or off (#401): while on, customers may cancel their orders, as with
     * `sales/cancellation/enabled` set, without writing that setting; whether an order can still be canceled stays
     * Magento's. It switches itself off after ten minutes. Compare-and-set, as `setAccountConfirmation`: refused (400)
     * unless its state is $expected. Not part of `reset`: the test that turns it on turns it off.
     *
     * @param bool $enabled
     * @param bool $expected whether it is on now (a lapsed one counts as off)
     * @return bool whether it is on now
     */
    public function setOrderCancellation(bool $enabled, bool $expected = false): bool;

    /**
     * Turns the test-only "no delivery" on or off (#68): while on, Magento finds no shipping method for any address
     * (every carrier's rates are dropped), without writing any setting. It switches itself off after ten minutes.
     * Compare-and-set, as `setAccountConfirmation`: refused (400) unless its state is $expected. Not part of `reset`:
     * the test that turns it on turns it off.
     *
     * @param bool $enabled
     * @param bool $expected whether it is on now (a lapsed one counts as off)
     * @return bool whether it is on now
     */
    public function setNoDelivery(bool $enabled, bool $expected = false): bool;

    /**
     * Makes the next order placed from one cart (its masked ID) answer `seconds` late, after Magento has placed it
     * (#69): the storefront's placement runs out of time on an order Magento has (spec 06 section 8, case 11). Only that
     * cart, once, for ten minutes at most; 0 removes it. Answers the seconds set.
     *
     * @param string $cartId
     * @param int $seconds
     * @return int
     */
    public function setSlowPlacement(string $cartId, int $seconds): int;

    /**
     * Subscribes a test address (`e2e-…@example.com`) to the newsletter as a guest who has to confirm, and sends
     * Magento's confirmation request e-mail with its link, as core does when the store asks for a confirmation (P5-5,
     * spec 05 check 10); no configuration is written. Answers the subscriber's ID.
     *
     * @param string $email
     * @return int
     */
    public function requestNewsletterConfirmation(string $email): int;

    /**
     * Sends a test address's newsletter subscriber one newsletter with Magento's default text, whose link unsubscribes
     * (P5-5, spec 05 check 10), as a newsletter queue would, without a queue.
     *
     * @param string $email
     * @return bool
     */
    public function sendNewsletterIssue(string $email): bool;

    /**
     * Marks the catalogue-rule index invalid, as the daily `catalogrule_apply_all` job does, for the every-minute cron
     * job `indexer_reindex_all_invalid` to rebuild (#446, D-151; `pnpm fixtures:record` calls it first, then waits for
     * `catalogRulePricesStatus` to be `valid`).
     *
     * @return string the rule index's status
     */
    public function refreshCatalogRulePrices(): string;

    /**
     * `valid` once the catalogue-rule indexes and every indexer that depends on them (the price and search indexes)
     * are valid; `working` while the cron job rebuilds one; otherwise `invalid`.
     *
     * @return string
     */
    public function catalogRulePricesStatus(): string;
}
