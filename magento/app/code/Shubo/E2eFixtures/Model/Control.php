<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Model;

use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\Product\Attribute\Source\Status as ProductStatus;
use Magento\CatalogInventory\Api\StockRegistryInterface;
use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Exception\InputException;
use Magento\Framework\Filesystem;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\Exception\StateException;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magento\User\Model\ResourceModel\User\CollectionFactory as AdminCollectionFactory;
use Magento\User\Model\User;
use Shubo\E2eFixtures\Api\ControlInterface;
use Shubo\E2eFixtures\Api\Data\BridgeStatusInterface;
use Shubo\E2eFixtures\Api\Data\ProductStateInterface;
use Shubo\E2eFixtures\Model\Data\BridgeStatus;
use Shubo\E2eFixtures\Model\Data\BridgeTarget;
use Shubo\E2eFixtures\Model\Data\ProductState;
use Shubo\Content\Model\Action;
use Shubo\Content\Model\Admin\EntryLink;
use Shubo\Content\Model\Auth\EditorSessions;
use Shubo\Content\Model\CmsEntities;
use Shubo\Content\Model\EntityType;
use Shubo\Content\Model\Permissions;
use Shubo\NextCache\Model\Status;
use Shubo\NextCache\Model\Worker;

class Control implements ControlInterface
{
    public function __construct(
        private readonly Guard $guard,
        private readonly Installer $installer,
        private readonly ProductRepositoryInterface $productRepository,
        private readonly StockRegistryInterface $stockRegistry,
        private readonly StoreManagerInterface $storeManager,
        private readonly Status $bridgeStatus,
        private readonly AdminCollectionFactory $admins,
        private readonly Permissions $permissions,
        private readonly CmsEntities $cmsEntities,
        private readonly EntryLink $entryLink,
        private readonly EditorSessions $editorSessions,
        private readonly Filesystem $filesystem,
        private readonly EditorAccess $editorAccess,
        private readonly GraphQlFault $graphQlFault,
        private readonly BridgePort $bridgePort,
        private readonly Worker $bridgeWorker,
        private readonly CartFixtures $carts,
        private readonly CartLifecycle $lifecycle,
        private readonly ConfirmationSwitch $confirmation,
        private readonly CancellationSwitch $cancellation,
        private readonly DeliverySwitch $delivery,
        private readonly OrderFixtures $orders,
        private readonly NewsletterFixtures $newsletter,
        private readonly CatalogRulePrices $catalogRulePrices,
        private readonly SlowPlacement $slowPlacement
    ) {
    }

    public function refreshCatalogRulePrices(): string
    {
        $this->guard->check();
        return $this->catalogRulePrices->invalidate();
    }

    public function catalogRulePricesStatus(): string
    {
        $this->guard->check();
        return $this->catalogRulePrices->status();
    }

    public function resetCarts(array $cartIds = []): array
    {
        $this->guard->check();
        $this->asAdmin();
        return $this->carts->resetCarts($cartIds);
    }

    public function customerToken(string $email): string
    {
        $this->guard->check();
        return $this->carts->customerToken($email);
    }

    public function expireCustomerTokens(string $email): bool
    {
        $this->guard->check();
        $this->lifecycle->expireTokens($email);
        return true;
    }

    public function placeOrder(string $email, bool $shipped = true, bool $paid = false): string
    {
        $this->guard->check();
        return $this->orders->place($email, $shipped, $paid);
    }

    public function placeDownloadOrder(string $email, bool $invoiced = true, int $downloads = 0): string
    {
        $this->guard->check();
        return $this->orders->placeDownload($email, $invoiced, $downloads);
    }

    public function requestNewsletterConfirmation(string $email): int
    {
        $this->guard->check();
        return $this->newsletter->requestConfirmation($email);
    }

    public function sendNewsletterIssue(string $email): bool
    {
        $this->guard->check();
        $this->newsletter->sendIssue($email);
        return true;
    }

    public function deleteCart(string $cartId): bool
    {
        $this->guard->check();
        return $this->lifecycle->deleteCart($cartId);
    }

    public function setAccountConfirmation(bool $enabled, bool $expected = false): bool
    {
        $this->guard->check();
        if (!$this->confirmation->change($enabled, $expected)) {
            throw new StateException(__(
                'Account confirmation is %1, not %2: another test run holds it (it switches off after %3 s).',
                $this->confirmation->isOn() ? 'on' : 'off',
                $expected ? 'on' : 'off',
                ConfirmationSwitch::TTL
            ));
        }
        return $this->confirmation->isOn();
    }

    public function setOrderCancellation(bool $enabled, bool $expected = false): bool
    {
        $this->guard->check();
        if (!$this->cancellation->change($enabled, $expected)) {
            throw new StateException(__(
                'Order cancellation is %1, not %2: another test run holds it (it switches off after %3 s).',
                $this->cancellation->isOn() ? 'on' : 'off',
                $expected ? 'on' : 'off',
                CancellationSwitch::TTL
            ));
        }
        return $this->cancellation->isOn();
    }

    public function setNoDelivery(bool $enabled, bool $expected = false): bool
    {
        $this->guard->check();
        if (!$this->delivery->change($enabled, $expected)) {
            throw new StateException(__(
                'No delivery is %1, not %2: another test run holds it (it switches off after %3 s).',
                $this->delivery->isOn() ? 'on' : 'off',
                $expected ? 'on' : 'off',
                DeliverySwitch::TTL
            ));
        }
        return $this->delivery->isOn();
    }

    public function setSlowPlacement(string $cartId, int $seconds): int
    {
        $this->guard->check();
        return $this->slowPlacement->set($cartId, $seconds);
    }

    public function reset(): array
    {
        $this->guard->check();
        $this->asAdmin();
        return $this->installer->reset();
    }

    public function setGraphQlFault(bool $enabled): bool
    {
        $this->guard->check();
        $this->graphQlFault->set($enabled);
        return $this->graphQlFault->isOn();
    }

    public function setCacheBridgePort(int $port, int $expected = 0): int
    {
        $this->guard->check();
        if ($port !== 0 && !BridgePort::valid($port)) {
            throw new InputException(__('The port must be 1 to 65535, or 0.'));
        }
        if (!$this->bridgePort->change($port, $expected)) {
            throw new StateException(__(
                'The cache bridge is pointed at port %1, not %2: another test run holds it (it lapses after %3 s).',
                $this->bridgePort->current() ?? 0,
                $expected,
                BridgePort::TTL
            ));
        }
        // A storefront that was not running on the configured port leaves the target backing off for up to 30
        // minutes; the test's server is up now, so the next tick delivers.
        $this->bridgeWorker->retryNow();
        return $this->bridgePort->current() ?? 0;
    }

    public function getProduct(string $sku): ProductStateInterface
    {
        $this->guard->check();
        return $this->state($this->fixture($sku));
    }

    public function setPrice(string $sku, float $price): ProductStateInterface
    {
        $this->guard->check();
        $product = $this->fixture($sku);
        if (Definition::resettable()[$sku]['price'] === null) {
            throw new InputException(__('%1 takes its price from its parts.', $sku));
        }
        if ($price < 0) {
            throw new InputException(__('The price must not be negative.'));
        }
        $this->asAdmin();
        $product->setPrice($price);
        return $this->state($this->save($product));
    }

    public function setStock(string $sku, float $qty): ProductStateInterface
    {
        $this->guard->check();
        $product = $this->fixture($sku);
        if (!Definition::resettable()[$sku]['stock']) {
            throw new InputException(__('%1 takes its stock from its parts.', $sku));
        }
        if ($qty < 0) {
            throw new InputException(__('The quantity must not be negative.'));
        }
        $this->asAdmin();
        $this->installer->setStock($product, $qty, true, Definition::resettable()[$sku]['backorders']);
        return $this->state($this->save($product));
    }

    public function setStatus(string $sku, bool $enabled): ProductStateInterface
    {
        $this->guard->check();
        $product = $this->fixture($sku);
        $this->asAdmin();
        $product->setStatus($enabled ? ProductStatus::STATUS_ENABLED : ProductStatus::STATUS_DISABLED);
        $state = $this->state($this->save($product));
        if ($enabled) {
            $this->installer->purgeAnswersWithoutIt();
        }
        return $state;
    }

    public function saveProduct(string $sku): ProductStateInterface
    {
        $this->guard->check();
        $product = $this->fixture($sku);
        $this->asAdmin();
        return $this->state($this->save($product));
    }

    public function getCacheBridgeStatus(): BridgeStatusInterface
    {
        $this->guard->check();
        $status = $this->bridgeStatus->read();
        $targets = array_map(fn (array $t): BridgeTarget => new BridgeTarget(
            $t['code'],
            $t['state'],
            (int) $t['queued'],
            (int) $t['failures'],
            $t['last_success'],
            $t['last_error']
        ), $status['targets']);
        return new BridgeStatus($status['enabled'], $status['pending'], $targets);
    }

    public function createEditorEntryCode(string $type, int $id, bool $testEditor = false): string
    {
        $this->guard->check();
        $kind = EntityType::fromUrl($type);
        $this->cmsEntities->load($kind, $id);
        $stores = $this->entryLink->storeViews($kind, $id);
        if ($stores === []) {
            throw new InputException(__('The %1 with ID %2 is in no store view.', $type, $id));
        }
        $admin = $testEditor ? $this->editorAccess->editor() : $this->editor($kind);
        return $this->editorSessions->createCode(
            (int) $admin->getId(),
            $kind,
            $id,
            (int) array_key_first($stores)
        );
    }

    public function createEditorPage(string $name, bool $active = true, string $heading = ''): int
    {
        $this->guard->check();
        return $this->editorAccess->createPage($name, $active, $heading);
    }

    public function deleteEditorPage(string $name): bool
    {
        $this->guard->check();
        return $this->editorAccess->deletePage($name);
    }

    public function setTestEditor(bool $publish): int
    {
        $this->guard->check();
        return $this->editorAccess->setEditor($publish);
    }

    public function deleteTestEditor(): bool
    {
        $this->guard->check();
        return $this->editorAccess->deleteEditor();
    }

    public function deleteUploadedImage(string $path): bool
    {
        $this->guard->check();
        if (preg_match('#^wysiwyg/storefront/[0-9a-f]{2}/e2e(?:-[a-z0-9-]*)?-[0-9a-f]{16}\.(?:jpg|png|gif|webp|mp4|webm)$#', $path) !== 1) {
            throw new InputException(__('Only files the browser tests uploaded (named e2e-…) can be deleted.'));
        }
        $media = $this->filesystem->getDirectoryWrite(DirectoryList::MEDIA);
        if (!$media->isFile($path)) {
            return false;
        }
        $media->delete($path);
        return true;
    }

    private function editor(EntityType $kind): User
    {
        $admins = $this->admins->create()->addFieldToFilter('is_active', 1)->setOrder('user_id', 'ASC');
        foreach ($admins as $admin) {
            if ($this->permissions->isAllowed($admin, $kind, Action::Edit)) {
                return $admin;
            }
        }
        throw new NoSuchEntityException(__('No active admin may edit %1 visually.', $kind->urlName()));
    }

    /** Only the fixtures' own products; a demo product answers 404 like a missing one. */
    private function fixture(string $sku): Product
    {
        if (!Definition::owns($sku)) {
            throw new NoSuchEntityException(__('%1 is not a fixture product.', $sku));
        }
        $product = $this->installer->load($sku);
        if ($product->getId() === null) {
            throw new NoSuchEntityException(__('%1 is not installed; run bin/magento shubo:e2e-fixtures:install.', $sku));
        }
        return $product;
    }

    // The web API runs in the default store view; product values saved there would become store-view overrides.
    private function asAdmin(): void
    {
        $this->storeManager->setCurrentStore(Store::ADMIN_CODE);
    }

    private function save(Product $product): Product
    {
        /** @var Product $saved */
        $saved = $this->productRepository->save($product);
        return $saved;
    }

    private function state(Product $product): ProductStateInterface
    {
        $sku = (string) $product->getSku();
        $stock = $this->stockRegistry->getStockItemBySku($sku);
        $priced = Definition::resettable()[$sku]['price'] !== null;
        return new ProductState(
            $sku,
            (int) $product->getId(),
            (string) $product->getData('url_key'),
            $priced ? (float) $product->getPrice() : null,
            (float) $stock->getQty(),
            (bool) $stock->getIsInStock()
        );
    }
}
