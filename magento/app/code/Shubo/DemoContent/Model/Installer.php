<?php
declare(strict_types=1);

namespace Shubo\DemoContent\Model;

use Magento\CheckoutAgreements\Model\AgreementFactory;
use Magento\CheckoutAgreements\Model\ResourceModel\Agreement as AgreementResource;
use Magento\CheckoutAgreements\Model\ResourceModel\Agreement\CollectionFactory as AgreementCollectionFactory;
use Magento\Cms\Model\Block;
use Magento\Cms\Model\BlockFactory;
use Magento\Cms\Model\Page;
use Magento\Cms\Model\PageFactory;
use Magento\Cms\Model\ResourceModel\Block as BlockResource;
use Magento\Cms\Model\ResourceModel\Block\CollectionFactory as BlockCollectionFactory;
use Magento\Cms\Model\ResourceModel\Page as PageResource;
use Magento\Cms\Model\ResourceModel\Page\CollectionFactory as PageCollectionFactory;
use Magento\Config\Model\ResourceModel\Config\Data\CollectionFactory as ConfigCollectionFactory;
use Magento\Framework\App\Cache\TypeListInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Config\Storage\WriterInterface;
use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Exception\LocalizedException;
use Magento\Framework\Filesystem;
use Magento\Framework\FlagManager;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Shubo\Content\Model\EntityType;
use Shubo\Content\Model\TreeInstaller;

/**
 * Installs the Definition (D-096): copies the catalogue's images it names, creates its pages and the global slots' blocks,
 * and publishes the blocks' trees and the home page's tree (on the catalogue's page, whose fields it leaves alone).
 *
 * It never overwrites an editor's work. It remembers what it created (a Magento flag: the blocks' and pages' IDs,
 * the hash of each page and image it wrote), touches nothing else, and on a later run changes something of its own
 * only while nobody else has: a tree only while its published revision is this module's and it has no draft, a page
 * or image only while it is as this module wrote it. `$reset` replaces its own content whatever an editor did; still
 * never what it did not create. A second run with an unchanged definition changes nothing.
 */
class Installer
{
    public const AUTHOR = 'Shubo_DemoContent';

    public const FLAG = 'shubo_demo_content';

    /** How long a copy the definition no longer names is kept: the catalogue's rule for its own files (spec 08 section 7.5). */
    public const KEEP_SUPERSEDED = 31 * 86400;

    private const TARGET = 'wysiwyg/storefront/';

    /** @var array<string, array<string, int>> */
    private array $counts = [];

    private int $now = 0;

    /** @var string[] the demo pages and blocks a tree was not published on because they are missing */
    private array $missing = [];

    /**
     * @var array{blocks: array<string, int>, pages: array<string, array{id: int, hash: string}>,
     *     images: array<string, string>, superseded: array<string, array{hash: string, since: int}>,
     *     settings: array<string, string>, agreement?: int}
     */
    private array $owned = ['blocks' => [], 'pages' => [], 'images' => [], 'superseded' => [], 'settings' => []];

    /** The demo's checkout agreement (P6-7): its name, the checkbox's words and its text. */
    public const AGREEMENT = [
        'name' => 'Terms and conditions',
        'checkbox_text' => 'I agree to the Terms and conditions.',
        'content' => 'This is a demonstration shop: nothing is sold and no order is delivered. A shop that uses this '
            . 'storefront writes its own terms here.',
    ];

    public function __construct(
        private readonly Definition $definition,
        private readonly References $references,
        private readonly TreeInstaller $trees,
        private readonly FlagManager $flags,
        private readonly Filesystem $filesystem,
        private readonly PageFactory $pageFactory,
        private readonly PageResource $pageResource,
        private readonly PageCollectionFactory $pageCollectionFactory,
        private readonly BlockFactory $blockFactory,
        private readonly BlockResource $blockResource,
        private readonly BlockCollectionFactory $blockCollectionFactory,
        private readonly WriterInterface $configWriter,
        private readonly ConfigCollectionFactory $configCollectionFactory,
        private readonly TypeListInterface $cacheTypes,
        private readonly StoreManagerInterface $storeManager,
        private readonly AgreementFactory $agreementFactory,
        private readonly AgreementResource $agreementResource,
        private readonly AgreementCollectionFactory $agreementCollectionFactory
    ) {
    }

    /**
     * @param int|null $now the run's time (tests); a copy the definition no longer names is deleted
     *     KEEP_SUPERSEDED after the run that retired it
     * @return array<string, array<string, int>> kind => outcome (created, updated, unchanged, published, kept,
     *     deleted) => count
     * @throws LocalizedException when the catalogue's home page, an image or a referenced entity is missing
     */
    public function install(bool $reset = false, ?int $now = null): array
    {
        $this->counts = [];
        $this->missing = [];
        $this->now = $now ?? time();
        $this->owned = array_replace($this->owned, (array) ($this->flags->getFlagData(self::FLAG) ?? []));
        try {
            $this->images($reset);
            $this->pages($reset);
            $this->blocks($reset);
            $this->home($reset);
            $this->textPages($reset);
            $this->landingBlocks($reset);
            $this->deliverySettings($reset);
            $this->paymentSettings($reset);
            $this->agreement();
        } finally {
            $this->flags->saveFlag(self::FLAG, $this->owned);
        }
        return $this->counts;
    }

    /**
     * The demo pages and blocks the last install skipped because they are missing (the catalogue's own, such as
     * `lookbook` or `sale-landing`, which a shop may have deleted): named so the command can say so.
     *
     * @return string[]
     */
    public function missing(): array
    {
        return $this->missing;
    }

    private function images(bool $reset): void
    {
        $media = $this->filesystem->getDirectoryWrite(DirectoryList::MEDIA);
        $named = [];
        foreach ($this->definition->images() as $target => [$source]) {
            if (!$media->isFile($source)) {
                throw new LocalizedException(
                    __('The demo catalogue\'s image %1 is missing: run shubo:sample-catalog:install first.', $source)
                );
            }
            $named[$target] = true;
            $wanted = sha1($media->readFile($source));
            $path = self::TARGET . $target;
            if (!$media->isFile($path)) {
                $outcome = 'created';
            } else {
                $current = sha1($media->readFile($path));
                $mine = ($this->owned['images'][$target] ?? null) === $current;
                $outcome = match (true) {
                    $current === $wanted => 'unchanged',
                    !isset($this->owned['images'][$target]) => 'kept',
                    $mine || $reset => 'updated',
                    default => 'kept',
                };
            }
            if ($outcome === 'created' || $outcome === 'updated') {
                $media->copyFile($source, $path);
            }
            if ($outcome !== 'kept') {
                $this->owned['images'][$target] = $wanted;
                unset($this->owned['superseded'][$target]);
            }
            $this->count('demo image', $outcome);
        }
        $this->retire($named);
    }

    /**
     * A copy the definition no longer names (the slot got a new image, so a new name) is kept for
     * KEEP_SUPERSEDED, so a page or resized image still cached with its URL does not lose it, then deleted while
     * it is still as this module wrote it.
     *
     * @param array<string, true> $named the copies the definition names
     */
    private function retire(array $named): void
    {
        foreach ($this->owned['images'] as $target => $hash) {
            if (!isset($named[$target])) {
                unset($this->owned['images'][$target]);
                $this->owned['superseded'][$target] = ['hash' => $hash, 'since' => $this->now];
            }
        }
        $media = $this->filesystem->getDirectoryWrite(DirectoryList::MEDIA);
        foreach ($this->owned['superseded'] as $target => ['hash' => $hash, 'since' => $since]) {
            if ($this->now - $since < self::KEEP_SUPERSEDED) {
                continue;
            }
            $path = self::TARGET . $target;
            if ($media->isFile($path) && sha1($media->readFile($path)) === $hash) {
                $media->delete($path);
                $this->count('demo image', 'deleted');
            }
            unset($this->owned['superseded'][$target]);
        }
    }

    private function pages(bool $reset): void
    {
        foreach ($this->definition->pages() as $identifier => $definition) {
            $wanted = sha1($definition['title'] . "\n" . $definition['content']);
            $page = $this->findPage($identifier);
            $ownId = $this->owned['pages'][$identifier]['id'] ?? null;
            if ($page === null) {
                $page = $this->pageFactory->create();
                $page->setIdentifier($identifier);
                $page->setStores([Store::DEFAULT_STORE_ID]);
                $outcome = 'created';
            } elseif ((int) $page->getId() !== $ownId) {
                $this->count('cms page', 'kept');
                continue;
            } else {
                $current = sha1($page->getTitle() . "\n" . $page->getContent());
                $mine = $current === ($this->owned['pages'][$identifier]['hash'] ?? null);
                $outcome = match (true) {
                    $current === $wanted => 'unchanged',
                    $mine || $reset => 'updated',
                    default => 'kept',
                };
            }
            if ($outcome === 'created' || $outcome === 'updated') {
                $page->addData(['title' => $definition['title'], 'content' => $definition['content'],
                    'is_active' => 1, 'page_layout' => '1column', 'content_heading' => '']);
                $this->pageResource->save($page);
            }
            if ($outcome !== 'kept') {
                $this->owned['pages'][$identifier] = ['id' => (int) $page->getId(), 'hash' => $wanted];
            }
            $this->count('cms page', $outcome);
        }
    }

    private function blocks(bool $reset): void
    {
        foreach ($this->definition->blocks() as $identifier => $definition) {
            $block = $this->findBlock($identifier);
            if ($block === null) {
                $block = $this->blockFactory->create();
                $block->setIdentifier($identifier);
                $block->addData(['title' => $definition['title'], 'content' => '', 'is_active' => 1]);
                $block->setStores([Store::DEFAULT_STORE_ID]);
                $this->blockResource->save($block);
                $this->owned['blocks'][$identifier] = (int) $block->getId();
                $this->count('cms block', 'created');
            } elseif ((int) $block->getId() !== ($this->owned['blocks'][$identifier] ?? null)) {
                // A block of that identifier this module did not create: the shop's own.
                $this->count('cms block', 'kept');
                continue;
            } else {
                $this->count('cms block', 'unchanged');
            }
            $this->count('cms block tree', $this->publish(EntityType::Block, $block, $definition['tree'], $reset));
        }
    }

    private function home(bool $reset): void
    {
        $page = $this->findPage($this->definition->homePage());
        if ($page === null) {
            throw new LocalizedException(__('The demo catalogue\'s home page "%1" is missing.', $this->definition->homePage()));
        }
        $this->count('home page tree', $this->publish(EntityType::Page, $page, $this->definition->home(), $reset));
    }

    /**
     * The trees of the demo's text pages (D-114). A page that is missing is skipped, counted and named (`missing()`),
     * so the rest of the install still runs (#364's review).
     */
    private function textPages(bool $reset): void
    {
        foreach ($this->definition->textPages() as $identifier => $tree) {
            $page = $this->findPage($identifier);
            if ($page === null) {
                $this->count('text page tree', 'missing');
                $this->missing[] = 'page ' . $identifier;
                continue;
            }
            $this->count('text page tree', $this->publish(EntityType::Page, $page, $tree, $reset));
        }
    }

    /** The trees of the catalogue's category landing blocks (D-114); a missing block is skipped like a missing page. */
    private function landingBlocks(bool $reset): void
    {
        foreach ($this->definition->landingBlocks() as $identifier => $tree) {
            $block = $this->findBlock($identifier);
            if ($block === null) {
                $this->count('landing block tree', 'missing');
                $this->missing[] = 'block ' . $identifier;
                continue;
            }
            $this->count('landing block tree', $this->publish(EntityType::Block, $block, $tree, $reset));
        }
    }

    /** @param array<string, mixed> $tree */
    private function publish(EntityType $type, Page|Block $entity, array $tree, bool $reset): string
    {
        return $this->trees->publish(
            $type,
            $entity,
            Definition::json($this->references->resolve($tree)),
            Definition::SCHEMA_VERSION,
            self::AUTHOR,
            // Replaced only while it is still this module's publish, with no draft: an editor's work stays.
            fn (array $row, ?string $author): bool => $reset || ($author === self::AUTHOR && $row['draft_json'] === null)
        );
    }

    private function findPage(string $identifier): ?Page
    {
        $id = $this->pageCollectionFactory->create()->addFieldToFilter('identifier', $identifier)->getFirstItem()->getId();
        if ($id === null) {
            return null;
        }
        $page = $this->pageFactory->create();
        $this->pageResource->load($page, (int) $id);
        return $page;
    }

    private function findBlock(string $identifier): ?Block
    {
        $id = $this->blockCollectionFactory->create()->addFieldToFilter('identifier', $identifier)->getFirstItem()->getId();
        if ($id === null) {
            return null;
        }
        $block = $this->blockFactory->create();
        $this->blockResource->load($block, (int) $id);
        return $block;
    }

    /**
     * The demo shop's delivery methods (P6-6, #68; spec 06: flat rate, and free shipping above an order total):
     * Magento's own carriers turned on and titled as the Checkout boards draw them, free shipping first. A shop's
     * ordinary set-up of Magento's built-in methods, in the demo only. As with the content, a setting is written
     * while nobody else has changed it since this module did ("kept" otherwise; `$reset` writes it again).
     */
    private function deliverySettings(bool $reset): void
    {
        $currency = $this->storeManager->getDefaultStoreView()?->getBaseCurrency();
        $threshold = 100;
        $over = $currency ? $currency->formatPrecision($threshold, 0, [], false) : (string) $threshold;
        $this->settings('delivery setting', [
            'carriers/freeshipping/active' => '1',
            'carriers/freeshipping/free_shipping_subtotal' => (string) $threshold,
            'carriers/freeshipping/title' => 'Free shipping',
            'carriers/freeshipping/name' => 'Orders over ' . $over,
            'carriers/freeshipping/sort_order' => '1',
            'carriers/flatrate/active' => '1',
            'carriers/flatrate/title' => 'Flat rate',
            'carriers/flatrate/sort_order' => '2',
        ], $reset);
    }

    /**
     * The demo shop's offline payment methods and its terms (P6-7, #69; the owner, 2026-11-22: bank transfer and cash
     * on delivery): Magento's own methods turned on and titled as the Checkout boards draw them, and Magento's checkout
     * agreements turned on (`agreement()` adds the terms), and Check / Money order, on by Magento's default, off (the
     * owner's approval of that change, for the demo only, 2026-12-20, #69). Written and kept as the delivery settings are.
     */
    private function paymentSettings(bool $reset): void
    {
        $this->settings('payment setting', [
            'payment/banktransfer/active' => '1',
            'payment/banktransfer/title' => 'Bank transfer',
            'payment/banktransfer/sort_order' => '1',
            'payment/cashondelivery/active' => '1',
            'payment/cashondelivery/title' => 'Cash on delivery',
            'payment/cashondelivery/sort_order' => '2',
            'checkout/options/enable_agreements' => '1',
            // Off in the demo only (the owner, 2026-12-20, #69 point 4): Magento's default is on.
            'payment/checkmo/active' => '0',
        ], $reset);
    }

    /**
     * Settings at the default scope, each written while nobody else has changed it since this module did ("kept"
     * otherwise; `$reset` writes it again).
     *
     * @param array<string, string> $wanted path => value
     */
    private function settings(string $kind, array $wanted, bool $reset): void
    {
        $saved = false;
        foreach ($wanted as $path => $value) {
            $current = $this->configValue($path);
            $written = array_key_exists($path, $this->owned['settings']);
            $mine = $written && $this->owned['settings'][$path] === $current;
            // A row this module wrote and an admin removed ("Use system value") is the admin's choice.
            $outcome = match (true) {
                $current === $value => 'unchanged',
                $reset => $current === null ? 'created' : 'updated',
                $current === null => $written ? 'kept' : 'created',
                $mine => 'updated',
                default => 'kept',
            };
            if ($outcome === 'created' || $outcome === 'updated') {
                $this->configWriter->save($path, $value, ScopeConfigInterface::SCOPE_TYPE_DEFAULT, 0);
                $saved = true;
            }
            if ($outcome !== 'kept') {
                $this->owned['settings'][$path] = $value;
            }
            $this->count($kind, $outcome);
        }
        if ($saved) {
            $this->cacheTypes->cleanType('config');
        }
    }

    /**
     * The demo's checkout agreement (P6-7): one the shopper ticks (manual mode), in every store view, created once. As a
     * block is: one of the same name this module did not create is left alone, and one an admin deleted or changed
     * stays as the admin left it ("kept"); `--reset` does not recreate it.
     */
    private function agreement(): void
    {
        $ownId = $this->owned['agreement'] ?? null;
        $existing = $this->agreementCollectionFactory->create()
            ->addFieldToFilter('name', self::AGREEMENT['name'])
            ->getFirstItem()
            ->getId();
        if ($ownId !== null || $existing !== null) {
            $this->count('checkout agreement', $existing !== null && (int) $existing === $ownId ? 'unchanged' : 'kept');
            return;
        }
        $agreement = $this->agreementFactory->create();
        $agreement->setData([
            'name' => self::AGREEMENT['name'],
            'content' => self::AGREEMENT['content'],
            'checkbox_text' => self::AGREEMENT['checkbox_text'],
            'is_active' => 1,
            'is_html' => 0,
            'mode' => 1,
            'stores' => [Store::DEFAULT_STORE_ID],
        ]);
        $this->agreementResource->save($agreement);
        $this->owned['agreement'] = (int) $agreement->getId();
        $this->count('checkout agreement', 'created');
    }

    /** A setting's value at the default scope as stored, or null when none is stored (Magento's default applies). */
    private function configValue(string $path): ?string
    {
        $row = $this->configCollectionFactory->create()
            ->addFieldToFilter('scope', ScopeConfigInterface::SCOPE_TYPE_DEFAULT)
            ->addFieldToFilter('scope_id', 0)
            ->addFieldToFilter('path', $path)
            ->getFirstItem();
        return $row->getId() ? (string) $row->getData('value') : null;
    }

    private function count(string $kind, string $outcome): void
    {
        $this->counts[$kind][$outcome] = ($this->counts[$kind][$outcome] ?? 0) + 1;
    }
}
