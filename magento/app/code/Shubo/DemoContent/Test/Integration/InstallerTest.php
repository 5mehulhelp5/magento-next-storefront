<?php
declare(strict_types=1);

namespace Shubo\DemoContent\Test\Integration;

use Magento\Catalog\Model\ResourceModel\Product as ProductResource;
use Magento\Cms\Model\BlockFactory;
use Magento\Cms\Model\PageFactory;
use Magento\Cms\Model\ResourceModel\Block as BlockResource;
use Magento\Cms\Model\ResourceModel\Block\CollectionFactory as BlockCollectionFactory;
use Magento\Cms\Model\ResourceModel\Page as PageResource;
use Magento\Cms\Model\ResourceModel\Page\CollectionFactory as PageCollectionFactory;
use Magento\Framework\App\Area;
use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\App\State;
use Magento\Framework\Exception\LocalizedException;
use Magento\Framework\Filesystem;
use Magento\Framework\FlagManager;
use Magento\Framework\Registry;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magento\TestFramework\Helper\Bootstrap;
use PHPUnit\Framework\TestCase;
use Shubo\Content\Model\DocumentService;
use Shubo\Content\Model\EntityType;
use Shubo\Content\Model\TreeInstaller;
use Shubo\DemoContent\Model\Definition;
use Shubo\DemoContent\Model\Installer;
use Shubo\E2eFixtures\Model\Installer as Fixtures;

/**
 * The demo content's installer against the test database (D-096), which has no demo catalogue: a definition of the
 * test's own refers to Shubo_E2eFixtures' product and category and to a page the test makes as "the catalogue's"
 * home page. Install, a second run, an editor's publish, draft and page edit kept, `--reset`, a block of the
 * same identifier this module did not create, and a copied image the definition no longer names (kept 31 days).
 *
 * @magentoAppArea adminhtml
 * @magentoDbIsolation disabled
 * @magentoConfigFixture default/shubo_nextcache/general/enabled 0
 */
class InstallerTest extends TestCase
{
    private const HOME = 'demo-test-home';
    private const PAGE = 'demo-test-terms';
    private const SLOT = 'demo-test-slot';
    private const FOREIGN = 'demo-test-foreign';
    private const OLD_COPIES = ['wysiwyg/storefront/demo/demo-test-old.png', 'wysiwyg/storefront/demo/demo-test-edited.png'];

    public static function setUpBeforeClass(): void
    {
        self::area();
        Bootstrap::getObjectManager()->create(Fixtures::class)->install();
    }

    public static function tearDownAfterClass(): void
    {
        self::area();
        self::cleanUp();
        Bootstrap::getObjectManager()->create(Fixtures::class)->remove();
    }

    protected function setUp(): void
    {
        self::area();
        self::cleanUp();
        $om = Bootstrap::getObjectManager();
        $page = $om->create(PageFactory::class)->create();
        $page->setIdentifier(self::HOME)->setTitle('Home')->setContent('<p>The catalogue\'s HTML.</p>')
            ->setIsActive(true)->setStores([Store::DEFAULT_STORE_ID]);
        $om->get(PageResource::class)->save($page);
    }

    public function testInstallCreatesWhatIsMissingAndFillsInThisDatabasesIds(): void
    {
        $counts = $this->installer()->install();
        $this->assertSame(['created' => 1], $counts['cms page']);
        $this->assertSame(['created' => 1], $counts['cms block']);
        $this->assertSame(['published' => 1], $counts['cms block tree']);
        $this->assertSame(['published' => 1], $counts['home page tree']);
        $this->assertSame(['published' => 1], $counts['text page tree'], 'Its text page is visual (D-114).');
        $terms = json_decode((string) $this->document(EntityType::Page, $this->pageId(self::PAGE))['published_json'], true);
        $this->assertSame('<p>Test terms.</p>', $terms['content'][0]['props']['body']);

        $tree = json_decode((string) $this->document(EntityType::Block, $this->blockId(self::SLOT))['published_json'], true);
        $props = array_column(array_column($tree['content'], 'props'), null, 'id');
        $this->assertSame(
            ['kind' => 'cms', 'id' => $this->pageId(self::PAGE), 'identifier' => self::PAGE, 'title' => 'Test terms'],
            $props['slot-list']['links'][0]['link']
        );
        $home = json_decode((string) $this->document(EntityType::Page, $this->pageId(self::HOME))['published_json'], true);
        $product = (int) Bootstrap::getObjectManager()->get(ProductResource::class)->getIdBySku('E2E-SIMPLE');
        $this->assertSame(['sku' => 'E2E-SIMPLE', 'id' => $product, 'name' => 'E2E Simple'],
            $home['content'][0]['props']['products'][0]);
        $category = $home['content'][1]['props']['categories'][0];
        $this->assertSame(['E2E product types', 'e2e/types', base64_encode((string) $category['id'])],
            [$category['name'], $category['url_path'], $category['uid']]);
        $this->assertSame(Installer::AUTHOR, $this->author(EntityType::Page, $this->pageId(self::HOME)));
    }

    public function testASecondRunChangesNothing(): void
    {
        $this->installer()->install();
        $second = $this->installer()->install();
        foreach ($second as $kind => $outcomes) {
            $this->assertSame(['unchanged'], array_keys($outcomes), $kind);
        }
    }

    /**
     * The demo's delivery methods (#68): written once; an admin's later change, or a row set back to "Use system
     * value", kept; `--reset` writes them again.
     */
    public function testTheDeliverySettingsAreWrittenAndAnAdminsChangeIsKept(): void
    {
        $db = Bootstrap::getObjectManager()->get(ResourceConnection::class)->getConnection();
        $table = $db->getTableName('core_config_data');
        $value = fn (string $path) => $db->fetchOne(
            $db->select()->from($table, 'value')->where('scope = ?', 'default')->where('scope_id = 0')
                ->where('path = ?', $path)
        );
        try {
            $db->delete($table, ['path LIKE ?' => 'carriers/%', 'scope = ?' => 'default']);
            $counts = $this->installer()->install();
            $this->assertSame(['created' => 8], $counts['delivery setting']);
            $this->assertSame('1', $value('carriers/freeshipping/active'));
            $this->assertSame('100', $value('carriers/freeshipping/free_shipping_subtotal'));
            $this->assertSame('Free shipping', $value('carriers/freeshipping/title'));
            $this->assertMatchesRegularExpression('/^Orders over \D*100\D*$/u', $value('carriers/freeshipping/name'));
            $this->assertSame('1', $value('carriers/freeshipping/sort_order'));
            $this->assertSame('Flat rate', $value('carriers/flatrate/title'));

            $db->update($table, ['value' => 'Standard'], ['path = ?' => 'carriers/flatrate/title', 'scope = ?' => 'default']);
            $kept = $this->installer()->install();
            $this->assertSame(['unchanged' => 7, 'kept' => 1], $kept['delivery setting']);
            $this->assertSame('Standard', $value('carriers/flatrate/title'));

            // An admin's "Use system value" removes the row: it stays removed.
            $db->delete($table, ['path = ?' => 'carriers/freeshipping/sort_order', 'scope = ?' => 'default']);
            $removed = $this->installer()->install();
            $this->assertSame(6, $removed['delivery setting']['unchanged'] ?? 0);
            $this->assertSame(2, $removed['delivery setting']['kept'] ?? 0);
            $this->assertFalse($value('carriers/freeshipping/sort_order'));

            $reset = $this->installer()->install(true);
            $this->assertSame(['unchanged' => 6, 'created' => 1, 'updated' => 1], $reset['delivery setting']);
            $this->assertSame('Flat rate', $value('carriers/flatrate/title'));
            $this->assertSame('1', $value('carriers/freeshipping/sort_order'));
        } finally {
            $db->delete($table, ['path LIKE ?' => 'carriers/%', 'scope = ?' => 'default']);
        }
    }

    /**
     * The demo's offline payment methods and terms (P6-7, #69): Magento's bank transfer and cash on delivery on and
     * titled, checkout agreements on, and one agreement the shopper ticks, created once and left alone after.
     */
    public function testThePaymentMethodsAndTheAgreementAreSetUpOnce(): void
    {
        $db = Bootstrap::getObjectManager()->get(ResourceConnection::class)->getConnection();
        $table = $db->getTableName('core_config_data');
        $agreements = $db->getTableName('checkout_agreement');
        $value = fn (string $path) => $db->fetchOne(
            $db->select()->from($table, 'value')->where('scope = ?', 'default')->where('scope_id = 0')
                ->where('path = ?', $path)
        );
        $paths = [
            'payment/banktransfer/%',
            'payment/cashondelivery/%',
            'payment/checkmo/active',
            'checkout/options/enable_agreements',
        ];
        $clear = function () use ($db, $table, $agreements, $paths): void {
            foreach ($paths as $path) {
                $db->delete($table, ['path LIKE ?' => $path, 'scope = ?' => 'default']);
            }
            $db->delete($agreements, ['name = ?' => Installer::AGREEMENT['name']]);
        };
        try {
            $clear();
            $counts = $this->installer()->install();
            $this->assertSame(['created' => 8], $counts['payment setting']);
            $this->assertSame(['created' => 1], $counts['checkout agreement']);
            $this->assertSame('1', $value('payment/banktransfer/active'));
            $this->assertSame('Bank transfer', $value('payment/banktransfer/title'));
            $this->assertSame('1', $value('payment/cashondelivery/active'));
            $this->assertSame('Cash on delivery', $value('payment/cashondelivery/title'));
            $this->assertSame('1', $value('checkout/options/enable_agreements'));
            $this->assertSame('0', $value('payment/checkmo/active'));
            $row = $db->fetchRow($db->select()->from($agreements)->where('name = ?', Installer::AGREEMENT['name']));
            $this->assertSame(Installer::AGREEMENT['checkbox_text'], $row['checkbox_text'] ?? null);
            $this->assertSame('1', (string) ($row['is_active'] ?? ''));
            $this->assertSame('1', (string) ($row['mode'] ?? ''));

            $second = $this->installer()->install();
            $this->assertSame(['unchanged' => 8], $second['payment setting']);
            $this->assertSame(['unchanged' => 1], $second['checkout agreement']);

            // An admin who deletes the terms keeps them deleted.
            $db->delete($agreements, ['name = ?' => Installer::AGREEMENT['name']]);
            $deleted = $this->installer()->install(true);
            $this->assertSame(['kept' => 1], $deleted['checkout agreement']);
            $this->assertFalse($db->fetchOne(
                $db->select()->from($agreements, 'agreement_id')->where('name = ?', Installer::AGREEMENT['name'])
            ));
        } finally {
            $clear();
        }
    }

    public function testACopyTheDefinitionNoLongerNamesIsKeptForAWhileThenDeletedUnlessEdited(): void
    {
        $media = Bootstrap::getObjectManager()->get(Filesystem::class)->getDirectoryWrite(DirectoryList::MEDIA);
        [$old, $edited] = self::OLD_COPIES;
        $media->writeFile($old, 'old');
        $media->writeFile($edited, 'edited by someone');
        Bootstrap::getObjectManager()->get(FlagManager::class)->saveFlag(Installer::FLAG, ['images' => [
            'demo/demo-test-old.png' => sha1('old'),
            'demo/demo-test-edited.png' => sha1('as this module wrote it'),
        ]]);
        $now = 1_800_000_000;

        $this->installer()->install(false, $now);
        $this->installer()->install(false, $now + Installer::KEEP_SUPERSEDED - 1);
        $this->assertTrue($media->isFile($old) && $media->isFile($edited), 'kept while a cached page may still name it');

        $counts = $this->installer()->install(false, $now + Installer::KEEP_SUPERSEDED);
        $this->assertSame(['deleted' => 1], $counts['demo image']);
        $this->assertFalse($media->isFile($old));
        $this->assertTrue($media->isFile($edited), 'a copy changed since this module wrote it is not deleted');
        $flag = Bootstrap::getObjectManager()->get(FlagManager::class)->getFlagData(Installer::FLAG);
        $this->assertSame([[], []], [$flag['images'], $flag['superseded']]);
    }

    public function testAnEditorsWorkIsKeptUntilReset(): void
    {
        $om = Bootstrap::getObjectManager();
        $this->installer()->install();
        // An editor publishes the block, leaves a draft on the home page and edits the page.
        $block = $om->create(BlockFactory::class)->create();
        $om->get(BlockResource::class)->load($block, $this->blockId(self::SLOT));
        $edited = '{"root":{"props":{}},"content":[{"type":"Notice","props":{"id":"mine","text":"An editor\'s text",'
            . '"action":{"label":"","link":null}}}]}';
        $om->get(TreeInstaller::class)->publish(EntityType::Block, $block, $edited, 1, 'Jane Editor');
        $db = $om->get(ResourceConnection::class)->getConnection();
        $db->update($om->get(ResourceConnection::class)->getTableName(DocumentService::DOCUMENTS),
            ['draft_json' => $edited],
            ['entity_type = ?' => 'cms_page', 'entity_id = ?' => $this->pageId(self::HOME)]);
        $page = $om->create(PageFactory::class)->create();
        $om->get(PageResource::class)->load($page, $this->pageId(self::PAGE));
        $page->setContent('<p>Changed in the admin.</p>');
        $om->get(PageResource::class)->save($page);

        $kept = $this->installer()->install();
        $this->assertSame(['kept' => 1], $kept['cms block tree']);
        $this->assertSame(['kept' => 1], $kept['home page tree']);
        $this->assertSame(['kept' => 1], $kept['cms page']);
        $this->assertSame($edited, $this->document(EntityType::Block, $this->blockId(self::SLOT))['published_json']);
        $this->assertSame($edited, $this->document(EntityType::Page, $this->pageId(self::HOME))['draft_json']);

        $reset = $this->installer()->install(true);
        $this->assertSame(['published' => 1], $reset['cms block tree']);
        $this->assertSame(['published' => 1], $reset['home page tree']);
        $this->assertSame(['updated' => 1], $reset['cms page']);
        $this->assertNull($this->document(EntityType::Page, $this->pageId(self::HOME))['draft_json']);
        $this->assertSame(Installer::AUTHOR, $this->author(EntityType::Block, $this->blockId(self::SLOT)));
        foreach ($this->installer()->install() as $kind => $outcomes) {
            $this->assertSame(['unchanged'], array_keys($outcomes), "$kind after the reset");
        }
    }

    public function testABlockItDidNotCreateIsLeftAloneEvenOnReset(): void
    {
        $om = Bootstrap::getObjectManager();
        $block = $om->create(BlockFactory::class)->create();
        $block->setIdentifier(self::FOREIGN)->setTitle('The shop\'s own')->setContent('<p>Theirs.</p>')
            ->setIsActive(true)->setStores([Store::DEFAULT_STORE_ID]);
        $om->get(BlockResource::class)->save($block);
        $counts = $this->installer(true)->install(true);
        $this->assertSame(['created' => 1, 'kept' => 1], $counts['cms block']);
        $this->assertSame(['published' => 1], $counts['cms block tree']);
        $this->assertFalse($this->document(EntityType::Block, (int) $block->getId()));
    }

    public function testAMissingDemoPageOrBlockIsSkippedAndNamed(): void
    {
        $definition = new class extends TestDefinition {
            public function textPages(): array
            {
                return parent::textPages() + ['demo-test-no-such-page' => $this->tree([])];
            }

            public function landingBlocks(): array
            {
                return ['demo-test-no-such-block' => $this->tree([])];
            }
        };
        $installer = Bootstrap::getObjectManager()->create(Installer::class, ['definition' => $definition]);
        $counts = $installer->install();
        $this->assertSame(['published' => 1, 'missing' => 1], $counts['text page tree']);
        $this->assertSame(['missing' => 1], $counts['landing block tree']);
        $this->assertSame(['page demo-test-no-such-page', 'block demo-test-no-such-block'], $installer->missing());
        $this->assertSame(['published' => 1], $counts['home page tree'], 'The rest of the install ran.');
    }

    public function testAMissingReferenceFailsTheInstall(): void
    {
        $definition = new class extends TestDefinition {
            public function home(): array
            {
                return $this->tree([['type' => 'ProductCarousel', 'props' => ['id' => 'x', 'heading' => '',
                    'products' => [['@product' => 'NO-SUCH-SKU']], 'viewAll' => $this->link('', null)]]]);
            }
        };
        $this->expectException(LocalizedException::class);
        Bootstrap::getObjectManager()->create(Installer::class, ['definition' => $definition])->install();
    }

    private function installer(bool $withForeign = false): Installer
    {
        $definition = $withForeign ? new class extends TestDefinition {
            public function blocks(): array
            {
                return parent::blocks() + [InstallerTest::foreign() => ['title' => 'x', 'tree' => $this->tree([])]];
            }
        } : new TestDefinition();
        return Bootstrap::getObjectManager()->create(Installer::class, ['definition' => $definition]);
    }

    public static function foreign(): string
    {
        return self::FOREIGN;
    }

    /** @return array<string, mixed>|false */
    private function document(EntityType $type, int $id): array|false
    {
        $resource = Bootstrap::getObjectManager()->get(ResourceConnection::class);
        $db = $resource->getConnection();
        return $db->fetchRow($db->select()->from($resource->getTableName(DocumentService::DOCUMENTS))
            ->where('entity_type = ?', $type->value)->where('entity_id = ?', $id));
    }

    private function author(EntityType $type, int $id): string
    {
        $resource = Bootstrap::getObjectManager()->get(ResourceConnection::class);
        $db = $resource->getConnection();
        return (string) $db->fetchOne($db->select()
            ->from($resource->getTableName(DocumentService::REVISIONS), ['author_name'])
            ->where('revision_id = ?', (int) $this->document($type, $id)['published_revision_id']));
    }

    private function pageId(string $identifier): int
    {
        return (int) Bootstrap::getObjectManager()->create(PageCollectionFactory::class)->create()
            ->addFieldToFilter('identifier', $identifier)->getFirstItem()->getId();
    }

    private function blockId(string $identifier): int
    {
        return (int) Bootstrap::getObjectManager()->create(BlockCollectionFactory::class)->create()
            ->addFieldToFilter('identifier', $identifier)->getFirstItem()->getId();
    }

    private static function area(): void
    {
        $om = Bootstrap::getObjectManager();
        try {
            $om->get(State::class)->setAreaCode(Area::AREA_ADMINHTML);
        } catch (LocalizedException) {
            // Already set.
        }
        $om->get(StoreManagerInterface::class)->setCurrentStore(Store::ADMIN_CODE);
    }

    /** Deletes the test's pages and blocks (Shubo_Content's observers delete their documents) and the flag. */
    private static function cleanUp(): void
    {
        $om = Bootstrap::getObjectManager();
        $registry = $om->get(Registry::class);
        $registry->unregister('isSecureArea');
        $registry->register('isSecureArea', true);
        foreach ([self::HOME, self::PAGE] as $identifier) {
            foreach ($om->create(PageCollectionFactory::class)->create()->addFieldToFilter('identifier', $identifier) as $page) {
                $om->get(PageResource::class)->delete($page);
            }
        }
        foreach ([self::SLOT, self::FOREIGN] as $identifier) {
            foreach ($om->create(BlockCollectionFactory::class)->create()->addFieldToFilter('identifier', $identifier) as $block) {
                $om->get(BlockResource::class)->delete($block);
            }
        }
        $om->get(FlagManager::class)->deleteFlag(Installer::FLAG);
        // The agreement the install creates: with the flag gone, a later run would read it as an admin's.
        $resource = $om->get(ResourceConnection::class);
        $resource->getConnection()->delete(
            $resource->getTableName('checkout_agreement'),
            ['name = ?' => Installer::AGREEMENT['name']]
        );
        $media = $om->get(Filesystem::class)->getDirectoryWrite(DirectoryList::MEDIA);
        foreach (self::OLD_COPIES as $path) {
            if ($media->isFile($path)) {
                $media->delete($path);
            }
        }
        $registry->unregister('isSecureArea');
    }
}

/** A definition of the test's own: no images, one page, one block, a home tree with a product and a category. */
class TestDefinition extends Definition
{
    public function homePage(): string
    {
        return 'demo-test-home';
    }

    public function images(): array
    {
        return [];
    }

    public function pages(): array
    {
        return ['demo-test-terms' => ['title' => 'Test terms', 'content' => '<p>Test terms.</p>']];
    }

    public function home(): array
    {
        return $this->tree([
            ['type' => 'ProductCarousel', 'props' => ['id' => 'home-carousel', 'heading' => 'Test',
                'products' => [['@product' => 'E2E-SIMPLE']], 'viewAll' => $this->link('', null)]],
            ['type' => 'CategoryTiles', 'props' => ['id' => 'home-tiles', 'heading' => 'Test',
                'categories' => [['@category' => 'e2e/types']]]],
        ]);
    }

    public function textPages(): array
    {
        return ['demo-test-terms' => $this->tree([
            ['type' => 'RichText', 'props' => ['id' => 'terms-text', 'body' => '<p>Test terms.</p>']],
        ])];
    }

    public function landingBlocks(): array
    {
        return [];
    }

    public function blocks(): array
    {
        return ['demo-test-slot' => ['title' => 'Test slot', 'tree' => $this->tree([
            ['type' => 'LinkList', 'props' => ['id' => 'slot-list', 'heading' => 'Test', 'category' => [],
                'links' => [$this->link('Terms', $this->page('demo-test-terms'))]]],
        ])]];
    }
}
