<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Model;

use Magento\Bundle\Api\Data\LinkInterfaceFactory as BundleLinkFactory;
use Magento\Bundle\Api\Data\OptionInterfaceFactory as BundleOptionFactory;
use Magento\Catalog\Api\CategoryLinkRepositoryInterface;
use Magento\Catalog\Api\CategoryRepositoryInterface;
use Magento\Catalog\Api\Data\CategoryInterfaceFactory;
use Magento\Catalog\Api\Data\CategoryProductLinkInterfaceFactory;
use Magento\Catalog\Api\Data\ProductCustomOptionInterfaceFactory;
use Magento\Catalog\Api\Data\ProductCustomOptionValuesInterfaceFactory;
use Magento\Catalog\Api\Data\ProductInterfaceFactory;
use Magento\Catalog\Api\Data\ProductLinkExtensionFactory;
use Magento\Catalog\Api\Data\ProductLinkInterfaceFactory;
use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\Product\Attribute\Source\Status;
use Magento\Catalog\Model\Product\Type;
use Magento\Catalog\Model\Product\Visibility;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\CatalogInventory\Api\Data\StockItemInterface;
use Magento\CatalogInventory\Api\StockRegistryInterface;
use Magento\ConfigurableProduct\Helper\Product\Options\Factory as ConfigurableOptionsFactory;
use Magento\Downloadable\Api\Data\File\ContentInterfaceFactory as FileContentFactory;
use Magento\Downloadable\Api\Data\LinkInterfaceFactory as DownloadableLinkFactory;
use Magento\Framework\App\Cache\TypeListInterface;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\FlagManager;
use Magento\Framework\Registry;
use Magento\Store\Model\StoreManagerInterface;
use Magento\UrlRewrite\Model\ResourceModel\UrlRewrite as UrlRewriteResource;
use Magento\UrlRewrite\Model\UrlRewriteFactory;
use Shubo\SampleCatalog\Model\Image\PlaceholderPdf;

/**
 * Installs the fixtures and puts their price and stock back (spec 10, section 2). Idempotent: a product, category or
 * rewrite is saved only when it is missing or differs from its definition, so a second run changes nothing and emits
 * no cache tags. It writes nothing but its own entities (SKU prefix E2E-, the e2e categories, the e2e rewrites, the
 * e2e CMS pages and their documents).
 */
class Installer
{
    private const FLAG = 'shubo_e2e_fixtures';

    /** @var array<string, array<string, int>> kind => outcome => count */
    private array $counts = [];

    public function __construct(
        private readonly Lookups $lookups,
        private readonly ProductRepositoryInterface $productRepository,
        private readonly ProductInterfaceFactory $productFactory,
        private readonly CategoryRepositoryInterface $categoryRepository,
        private readonly CategoryInterfaceFactory $categoryFactory,
        private readonly CategoryCollectionFactory $categoryCollectionFactory,
        private readonly CategoryLinkRepositoryInterface $categoryLinkRepository,
        private readonly CategoryProductLinkInterfaceFactory $categoryLinkFactory,
        private readonly ProductLinkInterfaceFactory $productLinkFactory,
        private readonly ProductLinkExtensionFactory $productLinkExtensionFactory,
        private readonly ConfigurableOptionsFactory $configurableOptionsFactory,
        private readonly BundleOptionFactory $bundleOptionFactory,
        private readonly BundleLinkFactory $bundleLinkFactory,
        private readonly DownloadableLinkFactory $downloadableLinkFactory,
        private readonly FileContentFactory $fileContentFactory,
        private readonly ProductCustomOptionInterfaceFactory $customOptionFactory,
        private readonly ProductCustomOptionValuesInterfaceFactory $customOptionValueFactory,
        private readonly StockRegistryInterface $stockRegistry,
        private readonly UrlRewriteFactory $urlRewriteFactory,
        private readonly UrlRewriteResource $urlRewriteResource,
        private readonly StoreManagerInterface $storeManager,
        private readonly FlagManager $flagManager,
        private readonly Registry $registry,
        private readonly CmsInstaller $cms,
        private readonly CmsBlocksPage $blocksPage,
        private readonly CmsContentFixtures $contentFixtures,
        private readonly TypeListInterface $cacheTypeList,
        private readonly CartFixtures $carts,
        private readonly OrderFixtures $orders,
        private readonly NewsletterFixtures $newsletter,
        private readonly SalableIndexes $salableIndexes
    ) {
    }

    /**
     * @return array<string, array<string, int>> kind => outcome (created, updated, unchanged, reset) => count
     */
    public function install(): array
    {
        $this->counts = [];
        $this->lookups->check();
        $categoryIds = $this->categories();
        $hashes = (array) ($this->flagManager->getFlagData(self::FLAG) ?? []);
        foreach (Definition::products() as $sku => $d) {
            $hash = hash('sha256', (string) json_encode([$d, array_map(fn (string $p): int => $categoryIds[$p], $d['categories'])]));
            $exists = $this->exists($sku);
            if ($exists && ($hashes[$sku] ?? null) === $hash) {
                $this->count('product', 'unchanged');
                continue;
            }
            $this->saveProduct($sku, $d, $categoryIds);
            $hashes[$sku] = $hash;
            $this->flagManager->saveFlag(self::FLAG, $hashes);
            $this->count('product', $exists ? 'updated' : 'created');
        }
        $this->rewrites();
        $cms = $this->cms->install();
        // After the pages and products it refers to exist.
        $this->counts += $this->cms->installPage(
            CmsBlocksPage::IDENTIFIER,
            CmsBlocksPage::TITLE,
            $this->blocksPage->tree(),
            $cms
        );
        $this->counts = $this->contentFixtures->install($this->counts);
        $this->reset();
        // The carts and the order take only salable products: the stock and price indexes first (#458).
        foreach ($this->salableIndexes->refresh() as $rebuilt) {
            $this->count('indexer', 'updated');
        }
        // After the reset: the board carts hold E2E-LOWSTOCK past its stock.
        $this->counts = $this->carts->install($this->counts);
        // After the customers, and after the reset, so the stock it takes is put back by the next one.
        $this->counts = $this->orders->install($this->counts);
        return $this->counts;
    }

    /**
     * Puts every fixture's price and stock back to its definition, and enables it again, saving only the products
     * that differ.
     *
     * @return string[] the SKUs that were changed
     */
    public function reset(): array
    {
        $changed = [];
        $reenabled = false;
        foreach (Definition::resettable() as $sku => $target) {
            $product = $this->load($sku);
            if ($product->getId() === null) {
                continue;
            }
            if (!$target['stock']) {
                // A product without stock of its own (a configurable, bundle or grouped parent): only
                // its status is put back.
                if ((int) $product->getStatus() === Status::STATUS_ENABLED) {
                    continue;
                }
                $reenabled = true;
                $product->setStatus(Status::STATUS_ENABLED);
                $this->productRepository->save($product);
                $changed[] = $sku;
                $this->count('product', 'reset');
                continue;
            }
            $stock = $this->stockRegistry->getStockItemBySku($sku);
            $priceDiffers = abs((float) $product->getPrice() - (float) $target['price']) > 0.001;
            $stockDiffers = (int) $stock->getQty() !== $target['qty']
                || (bool) $stock->getIsInStock() !== ($target['qty'] > 0 || $target['backorders'])
                || ((int) $stock->getBackorders() > 0) !== $target['backorders'];
            $disabled = (int) $product->getStatus() !== Status::STATUS_ENABLED;
            if (!$priceDiffers && !$stockDiffers && !$disabled) {
                continue;
            }
            $reenabled = $reenabled || $disabled;
            $product->setStatus(Status::STATUS_ENABLED);
            $product->setPrice($target['price']);
            $this->setStock($product, $target['qty'], true, $target['backorders']);
            $this->productRepository->save($product);
            $changed[] = $sku;
            $this->count('product', 'reset');
        }
        if ($reenabled) {
            $this->purgeAnswersWithoutIt();
        }
        return $changed;
    }

    /**
     * A product enabled again is in catalogue answers that were cached while it was disabled (Varnish and Magento's
     * page cache); those answers carry no tag of it, so its save purges none of them. The fixtures clean the whole
     * page cache then, which also purges Varnish (spec 04 check 5's browser test re-enables a product).
     */
    public function purgeAnswersWithoutIt(): void
    {
        $this->cacheTypeList->cleanType('full_page');
    }

    /**
     * Deletes every fixture product, category and rewrite, and forgets the definition hashes.
     *
     * @return array<string, array<string, int>> kind => ['deleted' => count]
     */
    public function remove(): array
    {
        $this->counts = [];
        $secure = $this->registry->registry('isSecureArea');
        $this->registry->unregister('isSecureArea');
        $this->registry->register('isSecureArea', true);
        try {
            // The orders and the board carts first: they hold fixture products.
            $this->counts['order']['deleted'] = $this->orders->remove();
            $this->counts['customer']['deleted'] = count($this->carts->remove());
            $subscribers = $this->newsletter->remove();
            if ($subscribers > 0) {
                $this->counts['newsletter subscriber']['deleted'] = $subscribers;
            }
            $this->removeEntities();
        } finally {
            $this->registry->unregister('isSecureArea');
            if ($secure !== null) {
                $this->registry->register('isSecureArea', $secure);
            }
        }
        $this->flagManager->deleteFlag(self::FLAG);
        return $this->counts + $this->cms->remove();
    }

    private function removeEntities(): void
    {
        foreach (array_reverse(Definition::products(), true) as $sku => $d) {
            $skus = $d['type'] === 'configurable' ? array_merge([$sku], array_keys(Definition::children($sku, $d))) : [$sku];
            foreach ($skus as $one) {
                try {
                    $this->productRepository->deleteById($one);
                    $this->count('product', 'deleted');
                } catch (NoSuchEntityException) {
                    // Not installed.
                }
            }
        }
        $rootId = (int) $this->storeManager->getStore('default')->getRootCategoryId();
        foreach (array_reverse(array_keys(Definition::CATEGORIES)) as $path) {
            $id = $this->findCategory($path, $rootId);
            if ($id !== null) {
                $this->categoryRepository->deleteByIdentifier($id);
                $this->count('category', 'deleted');
            }
        }
        $connection = $this->urlRewriteResource->getConnection();
        $deleted = $connection->delete($this->urlRewriteResource->getMainTable(), [
            'entity_type = ?' => 'custom',
            'request_path IN (?)' => array_keys(Definition::REWRITES),
        ]);
        if ($deleted > 0) {
            $this->counts['rewrite']['deleted'] = $deleted;
        }
    }

    public function load(string $sku): Product
    {
        try {
            /** @var Product $product */
            $product = $this->productRepository->get($sku, true, 0, true);
            return $product;
        } catch (NoSuchEntityException) {
            /** @var Product $product */
            $product = $this->productFactory->create();
            return $product;
        }
    }

    /** `$backorders`: sold beyond its quantity (Magento's "Allow Qty Below 0", without notifying the customer). */
    public function setStock(Product $product, float|int $qty, bool $manage = true, bool $backorders = false): void
    {
        $product->setStockData([
            'use_config_manage_stock' => $manage ? 1 : 0,
            'manage_stock' => $manage ? 1 : 0,
            'use_config_backorders' => $backorders ? 0 : 1,
            'backorders' => $backorders ? StockItemInterface::BACKORDERS_YES_NONOTIFY : StockItemInterface::BACKORDERS_NO,
            'qty' => $qty,
            'is_in_stock' => ($qty > 0 || !$manage || $backorders) ? 1 : 0,
        ]);
    }

    /** @return array<string, int> URL path => category ID */
    private function categories(): array
    {
        $rootId = (int) $this->storeManager->getStore('default')->getRootCategoryId();
        $ids = [];
        foreach (Definition::CATEGORIES as $path => $c) {
            $parentId = $c['parent'] === null ? $rootId : $ids[$c['parent']];
            $urlKey = basename($path);
            $existing = $this->findCategory($path, $rootId);
            /** @var Category $category */
            $category = $existing === null ? $this->categoryFactory->create() : $this->categoryRepository->get($existing, 0);
            // A category with a landing block shows it above its products; the block's ID once it exists
            // (CmsContentFixtures creates it after the products it refers to, then sets it here).
            $landing = isset($c['landing']) ? $this->cms->findBlock($c['landing'])?->getId() : null;
            $wanted = ['name' => $c['name'], 'is_active' => 1, 'include_in_menu' => 0, 'is_anchor' => 1,
                'url_key' => $urlKey, 'position' => $c['position'],
                'display_mode' => isset($c['landing']) ? Category::DM_MIXED : Category::DM_PRODUCT,
                'landing_page' => $landing === null ? '' : (int) $landing];
            $same = $existing !== null && (int) $category->getParentId() === $parentId;
            foreach ($wanted as $field => $value) {
                $same = $same && (string) $category->getData($field) === (string) $value;
            }
            if ($same) {
                $ids[$path] = $existing;
                $this->count('category', 'unchanged');
                continue;
            }
            if ($existing !== null && (int) $category->getParentId() !== $parentId) {
                $category->move($parentId, null);
            }
            $category->setStoreId(0);
            $category->setParentId($parentId);
            $category->setName($c['name']);
            $category->setIsActive(true);
            $category->setIncludeInMenu(false);
            $category->setPosition($c['position']);
            $category->setData('url_key', $urlKey);
            $category->setData('is_anchor', 1);
            $category->setData('display_mode', $wanted['display_mode']);
            $category->setData('landing_page', $landing === null ? null : (int) $landing);
            $ids[$path] = (int) $this->categoryRepository->save($category)->getId();
            $this->count('category', $existing === null ? 'created' : 'updated');
        }
        return $ids;
    }

    private function findCategory(string $path, int $rootId): ?int
    {
        $collection = $this->categoryCollectionFactory->create()
            ->setStoreId(0)
            ->addAttributeToFilter('url_path', $path)
            ->addFieldToFilter('path', ['like' => "1/$rootId/%"]);
        $id = $collection->getFirstItem()->getId();
        return $id === null ? null : (int) $id;
    }

    private function exists(string $sku): bool
    {
        return $this->load($sku)->getId() !== null;
    }

    /** @param array<string, int> $categoryIds */
    private function saveProduct(string $sku, array $d, array $categoryIds): void
    {
        $product = $this->load($sku);
        $this->base($product, $sku, $d['name'], $d['type'], $d['set'], $d['visible'] ?? true);
        $this->attributes($product, $d['attributes']);
        $product->setCategoryIds(array_map(fn (string $p): int => $categoryIds[$p], $d['categories']));
        switch ($d['type']) {
            case 'configurable':
                $this->configurable($product, $sku, $d);
                break;
            case 'grouped':
                $this->setStock($product, 0, false);
                break;
            case 'bundle':
                $this->bundle($product, $sku, $d['bundle']);
                break;
            default:
                $product->setPrice($d['price']);
                $this->setStock($product, $d['qty'], true, $d['backorders'] ?? false);
                if ($d['type'] === 'downloadable') {
                    $this->downloadable($product, $d['name']);
                }
                if (isset($d['custom_options'])) {
                    $this->customOptions($product, $sku, $d['custom_options']);
                }
        }
        $saved = $this->productRepository->save($product);
        if ($d['type'] === 'grouped') {
            $this->associate($sku, $d['associated']);
        }
        if (isset($d['position'])) {
            foreach ($d['categories'] as $path) {
                $this->categoryLinkRepository->save($this->categoryLinkFactory->create()
                    ->setSku((string) $saved->getSku())->setCategoryId((string) $categoryIds[$path])->setPosition($d['position']));
            }
        }
    }

    private function base(Product $product, string $sku, string $name, string $type, string $set, bool $visible): void
    {
        $product->setStoreId(0);
        $product->setSku($sku);
        $product->setTypeId($type);
        $product->setName($name);
        $product->setAttributeSetId($this->lookups->setId($set));
        $product->setStatus(Status::STATUS_ENABLED);
        $product->setVisibility($visible ? Visibility::VISIBILITY_BOTH : Visibility::VISIBILITY_NOT_VISIBLE);
        $product->setWebsiteIds([(int) $this->storeManager->getStore('default')->getWebsiteId()]);
        $product->setData('url_key', Definition::urlKey($sku));
        $product->setData('tax_class_id', $this->lookups->taxClassId());
        $product->setData('description', "<p>$name is browser-test data (Shubo_E2eFixtures).</p>");
        $product->setData('short_description', "$name is browser-test data.");
        if (in_array($type, ['simple', 'configurable', 'bundle', 'grouped'], true)) {
            $product->setWeight(1);
            $product->setData('product_has_weight', 1);
        }
    }

    /** @param array<string, string> $values attribute code => option label */
    private function attributes(Product $product, array $values): void
    {
        foreach ($values as $code => $label) {
            $product->setData($code, $this->lookups->optionId($code, $label));
        }
    }

    private function configurable(Product $parent, string $sku, array $d): void
    {
        $childIds = [];
        foreach (Definition::children($sku, $d) as $childSku => $child) {
            $product = $this->load($childSku);
            $label = implode(' / ', $child['values']);
            $this->base($product, $childSku, $d['name'] . ' - ' . $label, Type::TYPE_SIMPLE, $d['set'], false);
            $this->attributes($product, array_intersect_key($d['attributes'], ['brand' => 1]) + $child['values']);
            $product->setPrice($child['price']);
            $this->setStock($product, $child['qty']);
            $childIds[] = (int) $this->productRepository->save($product)->getId();
        }
        $parent->setStockData(['use_config_manage_stock' => 1, 'is_in_stock' => 1]);
        $options = [];
        $position = 0;
        foreach ($d['axes'] as $code => $labels) {
            $options[] = [
                'attribute_id' => $this->lookups->attributeId($code),
                'code' => $code,
                'label' => $code,
                'position' => $position++,
                'values' => array_map(fn (string $l): array => ['value_index' => $this->lookups->optionId($code, $l)], $labels),
            ];
        }
        $extension = $parent->getExtensionAttributes();
        $extension->setConfigurableProductOptions($this->configurableOptionsFactory->create($options));
        $extension->setConfigurableProductLinks($childIds);
        $parent->setExtensionAttributes($extension);
    }

    /** @param string[] $parts */
    private function bundle(Product $product, string $sku, array $parts): void
    {
        foreach (['price_type', 'sku_type', 'weight_type'] as $field) {
            $product->setData($field, 0); // dynamic
        }
        $product->setData('price_view', 0);
        $product->setData('shipment_type', 0);
        $this->setStock($product, 0, false);
        $links = [];
        foreach ($parts as $i => $part) {
            $links[] = $this->bundleLinkFactory->create()->setSku($part)->setQty(1.0)->setCanChangeQuantity(0)
                ->setIsDefault($i === 0)->setPosition($i + 1)->setPrice(0.0)->setPriceType(0);
        }
        $option = $this->bundleOptionFactory->create()->setTitle('Part')->setType('radio')->setRequired(true)
            ->setPosition(1)->setSku($sku)->setProductLinks($links);
        $extension = $product->getExtensionAttributes();
        $extension->setBundleProductOptions([$option]);
        $product->setExtensionAttributes($extension);
    }

    private function downloadable(Product $product, string $name): void
    {
        $product->setData('links_purchased_separately', 0);
        $product->setData('links_title', 'Files');
        $product->setData('links_exist', 1);
        $file = $this->fileContentFactory->create()->setName('e2e-download.pdf')
            ->setFileData(base64_encode(PlaceholderPdf::make($name)));
        $link = $this->downloadableLinkFactory->create()->setTitle('File')->setPrice(0.0)->setNumberOfDownloads(0)
            ->setIsShareable(0)->setSortOrder(1)->setLinkType('file')->setLinkFileContent($file);
        $extension = $product->getExtensionAttributes();
        $extension->setDownloadableProductLinks([$link]);
        $extension->setDownloadableProductSamples([]);
        $product->setExtensionAttributes($extension);
    }

    /**
     * Custom options (P5-10, D-150). An option keeps the ID of the saved option of its title, and a value that of
     * the saved value of its title, so their GraphQL uids (`custom-option/<option>[/<value>]`) survive a save and
     * the recordings stay valid; one the definition drops is deleted.
     *
     * @param array<int, array<string, mixed>> $definitions
     */
    private function customOptions(Product $product, string $sku, array $definitions): void
    {
        $saved = [];
        foreach ($product->getId() ? ($product->getOptions() ?? []) : [] as $existing) {
            $saved[(string) $existing->getTitle()] = $existing;
        }
        $options = [];
        $required = false;
        foreach ($definitions as $i => $o) {
            $existing = $saved[$o['title']] ?? null;
            $option = $this->customOptionFactory->create();
            $option->setProductSku($sku)->setTitle($o['title'])->setType($o['type'])
                ->setIsRequire($o['required'])->setSortOrder($i + 1);
            if ($existing !== null && $existing->getType() === $o['type']) {
                $option->setOptionId((int) $existing->getOptionId());
            }
            if (isset($o['values'])) {
                $savedValues = [];
                foreach ($existing?->getValues() ?? [] as $value) {
                    $savedValues[(string) $value->getTitle()] = (int) $value->getOptionTypeId();
                }
                $values = [];
                foreach ($o['values'] as $j => $v) {
                    $value = $this->customOptionValueFactory->create()->setTitle($v['title'])
                        ->setPrice((float) $v['price'])->setPriceType('fixed')->setSortOrder($j + 1);
                    if ($option->getOptionId() && isset($savedValues[$v['title']])) {
                        $value->setOptionTypeId($savedValues[$v['title']]);
                    }
                    $values[] = $value;
                }
                $option->setValues($values);
            } else {
                $option->setPrice((float) $o['price'])->setPriceType('fixed')
                    ->setMaxCharacters($o['max_characters'] ?? 0);
                if ($o['type'] === 'file') {
                    $option->setFileExtension('png, jpg');
                }
            }
            $required = $required || $o['required'];
            $options[] = $option;
        }
        $product->setOptions($options);
        $product->setCanSaveCustomOptions(true);
        $product->setHasOptions($options !== [] ? 1 : 0);
        $product->setRequiredOptions($required ? 1 : 0);
    }

    /** @param string[] $skus */
    private function associate(string $sku, array $skus): void
    {
        $product = $this->load($sku);
        $links = [];
        foreach ($product->getProductLinks() ?? [] as $existing) {
            if ($existing->getLinkType() !== 'associated') {
                $links[] = $existing;
            }
        }
        foreach ($skus as $position => $linked) {
            $links[] = $this->productLinkFactory->create()->setSku($sku)->setLinkType('associated')
                ->setLinkedProductSku($linked)->setLinkedProductType('simple')->setPosition($position + 1)
                ->setExtensionAttributes($this->productLinkExtensionFactory->create()->setQty(1.0));
        }
        $product->setProductLinks($links);
        $this->productRepository->save($product);
    }

    private function rewrites(): void
    {
        $storeId = (int) $this->storeManager->getStore('default')->getId();
        foreach (Definition::REWRITES as $requestPath => $r) {
            $rewrite = $this->urlRewriteFactory->create();
            $connection = $this->urlRewriteResource->getConnection();
            $id = $connection->fetchOne(
                $connection->select()
                    ->from($this->urlRewriteResource->getMainTable(), ['url_rewrite_id'])
                    ->where('request_path = ?', $requestPath)
                    ->where('store_id = ?', $storeId)
            );
            if ($id !== false) {
                $this->urlRewriteResource->load($rewrite, (int) $id);
                if ($rewrite->getEntityType() !== 'custom') {
                    throw new \RuntimeException("URL $requestPath belongs to a {$rewrite->getEntityType()}, not to the fixtures");
                }
                if ($rewrite->getTargetPath() === $r['target'] && (int) $rewrite->getRedirectType() === $r['code']) {
                    $this->count('rewrite', 'unchanged');
                    continue;
                }
            }
            $rewrite->setEntityType('custom')->setEntityId(0)->setRequestPath($requestPath)->setTargetPath($r['target'])
                ->setRedirectType($r['code'])->setStoreId($storeId)->setIsAutogenerated(0)
                ->setDescription('Shubo_E2eFixtures');
            $this->urlRewriteResource->save($rewrite);
            $this->count('rewrite', $id === false ? 'created' : 'updated');
        }
    }

    private function count(string $kind, string $outcome): void
    {
        $this->counts[$kind][$outcome] = ($this->counts[$kind][$outcome] ?? 0) + 1;
    }
}
