<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Model;

use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Directory\Model\RegionFactory;
use Magento\Framework\Api\SearchCriteriaBuilder;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\DataObject;
use Magento\Framework\Exception\LocalizedException;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Quote\Api\CartManagementInterface;
use Magento\Quote\Api\CartRepositoryInterface;
use Magento\Quote\Api\Data\CartInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\QuoteFactory;
use Magento\Sales\Api\Data\OrderInterface;
use Magento\Sales\Api\Data\ShipmentTrackCreationInterfaceFactory;
use Magento\Sales\Api\InvoiceOrderInterface;
use Magento\Sales\Api\OrderRepositoryInterface;
use Magento\Sales\Api\ShipOrderInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;

/**
 * The account's orders (P5-4, spec 05 section 5): a placed, invoiced and shipped order with a tracking number. The
 * first fixture customer has one from the install; a test places one for a customer it registered through the
 * control route, so a test that reorders or reads an order never shares it. Every such order carries the marker in
 * `ext_order_id`, which is how the install finds it and how `--remove` deletes them. Payment is the first offline method the
 * store has on (Check / Money order in a fresh Magento, bank transfer in the demo), and shipping Flat rate; placing an
 * order sends Magento's own e-mails to the mail catcher.
 */
class OrderFixtures
{
    public const MARKER = 'e2e-order';

    /** The fixture customer whose order the install places. */
    public const CUSTOMER = 'e2e-customer-1@example.com';

    /** SKU => quantity. */
    public const LINES = ['E2E-SIMPLE' => 1, 'E2E-PART-A' => 2];

    /** The downloadable product a download order holds (Definition). */
    public const DOWNLOAD = 'E2E-DOWNLOAD';

    public const TRACK = ['carrier' => 'custom', 'title' => 'E2E Carrier', 'number' => '1Z999AA10123456784'];

    private const ADDRESS = [
        'street' => '24 Harbour Street',
        'city' => 'Portland',
        'region' => 'OR',
        'postcode' => '97204',
        'country_id' => 'US',
        'telephone' => '5035550100',
    ];

    /** The quote this request is placing an order from, while it does (FixtureOrderQuoteAccess). */
    private ?int $placing = null;

    public function __construct(
        private readonly StoreManagerInterface $storeManager,
        private readonly CustomerRepositoryInterface $customerRepository,
        private readonly ProductRepositoryInterface $productRepository,
        private readonly QuoteFactory $quoteFactory,
        private readonly CartRepositoryInterface $cartRepository,
        private readonly CartManagementInterface $cartManagement,
        private readonly OrderRepositoryInterface $orderRepository,
        private readonly SearchCriteriaBuilder $searchCriteria,
        private readonly InvoiceOrderInterface $invoiceOrder,
        private readonly ShipOrderInterface $shipOrder,
        private readonly ShipmentTrackCreationInterfaceFactory $trackFactory,
        private readonly RegionFactory $regionFactory,
        private readonly ResourceConnection $resource,
        private readonly ScopeConfigInterface $config
    ) {
    }

    /** Offline methods a fixture order may be paid with, in order of preference. */
    private const PAYMENT_METHODS = ['checkmo', 'banktransfer', 'cashondelivery'];

    /**
     * The first offline method the store has on: Check / Money order in a fresh Magento, bank transfer in the demo,
     * which turns Check / Money order off (`Shubo_DemoContent`, #69).
     *
     * @throws LocalizedException when none is on
     */
    private function paymentMethod(int $storeId): string
    {
        foreach (self::PAYMENT_METHODS as $code) {
            if ($this->config->isSetFlag("payment/$code/active", ScopeInterface::SCOPE_STORE, $storeId)) {
                return $code;
            }
        }
        throw new LocalizedException(__('Order fixture: no offline payment method is on.'));
    }

    /**
     * @param array<string, array<string, int>> $counts
     * @return array<string, array<string, int>>
     */
    public function install(array $counts): array
    {
        $outcome = $this->orders(self::CUSTOMER) === [] ? 'created' : 'unchanged';
        if ($outcome === 'created') {
            $this->place(self::CUSTOMER);
        }
        $counts['order'][$outcome] = ($counts['order'][$outcome] ?? 0) + 1;
        return $counts;
    }

    /**
     * Places, invoices and ships an order for a test customer (an address `e2e-…@example.com`); with `$shipped` false,
     * places it only (`pending`: not invoiced, not shipped), or with `$paid` invoices it without shipping it
     * (`processing`): orders Magento can still cancel (#401), the paid one by a refund. Answers its number.
     *
     * @throws NoSuchEntityException for an address that is not a test customer's, or has no account
     */
    public function place(string $email, bool $shipped = true, bool $paid = false): string
    {
        return $this->placeLines($email, self::LINES, $shipped || $paid, $shipped);
    }

    /**
     * Places an order of the downloadable fixture product (`E2E-DOWNLOAD`, its one file link) for a test customer
     * (#441, spec 05 section 5): invoiced, so Magento makes its link available, or left unpaid, so the link stays
     * `pending`. `$downloads` above 0 sets the number of downloads bought on the order's links (the product's own
     * link has no limit). Answers the order's number.
     *
     * @throws NoSuchEntityException for an address that is not a test customer's, or has no account
     */
    public function placeDownload(string $email, bool $invoiced, int $downloads): string
    {
        if ($downloads < 0 || $downloads > 100) {
            throw new LocalizedException(__('Order fixture: downloads must be 0 to 100.'));
        }
        $number = $this->placeLines($email, [self::DOWNLOAD => 1], $invoiced);
        if ($downloads > 0) {
            $connection = $this->resource->getConnection();
            $purchased = $this->resource->getTableName('downloadable_link_purchased');
            $ids = $connection->fetchCol(
                $connection->select()->from($purchased, ['purchased_id'])->where('order_increment_id = ?', $number)
            );
            $connection->update(
                $this->resource->getTableName('downloadable_link_purchased_item'),
                ['number_of_downloads_bought' => $downloads],
                ['purchased_id IN (?)' => $ids]
            );
        }
        return $number;
    }

    /**
     * @param array<string, int> $lines SKU => quantity
     * @throws NoSuchEntityException
     */
    private function placeLines(string $email, array $lines, bool $invoiced, bool $ship = true): string
    {
        if (!CartLifecycle::isTestAddress($email)) {
            throw new NoSuchEntityException(__('Not a test customer.'));
        }
        $store = $this->storeManager->getStore('default');
        $storeId = (int) $store->getId();
        $customer = $this->customerRepository->get($email, (int) $store->getWebsiteId());
        /** @var Quote $quote */
        $quote = $this->quoteFactory->create();
        $quote->setStore($store);
        $quote->setStoreId($storeId);
        $quote->assignCustomer($customer);
        foreach ($lines as $sku => $qty) {
            $product = $this->productRepository->get($sku, false, $storeId, true);
            $item = $quote->addProduct($product, new DataObject(['qty' => $qty]));
            if (is_string($item)) {
                throw new LocalizedException(__('Order fixture: %1', $item));
            }
        }
        $address = self::ADDRESS;
        $region = $this->regionFactory->create()->loadByCode($address['region'], $address['country_id']);
        $address = [
            'firstname' => $customer->getFirstname(),
            'lastname' => $customer->getLastname(),
            'street' => [$address['street']],
            'city' => $address['city'],
            'region_id' => (int) $region->getId(),
            'region' => (string) $region->getName(),
            'postcode' => $address['postcode'],
            'country_id' => $address['country_id'],
            'telephone' => $address['telephone'],
        ];
        $quote->getBillingAddress()->addData($address);
        if (!$quote->isVirtual()) {
            $shipping = $quote->getShippingAddress()->addData($address);
            $shipping->setCollectShippingRates(true)->collectShippingRates()->setShippingMethod('flatrate_flatrate');
        }
        $method = $this->paymentMethod($storeId);
        $quote->setPaymentMethod($method);
        $quote->setInventoryProcessed(false);
        $quote->collectTotals();
        try {
            return $this->submit($quote, $invoiced, $ship, $method);
        } finally {
            $this->placing = null;
        }
    }

    /** Whether this request is placing a fixture order from that quote. */
    public function isPlacing(CartInterface $quote): bool
    {
        return $this->placing !== null && (int) $quote->getId() === $this->placing;
    }

    private function submit(Quote $quote, bool $invoiced, bool $ship, string $method): string
    {
        // The quote has no ID before its first save: the access check lets a new quote through.
        $this->placing = 0;
        // The payment reads the quote's store, which it has only once the quote is saved.
        $this->cartRepository->save($quote);
        $this->placing = (int) $quote->getId();
        $quote = $this->cartRepository->get((int) $quote->getId());
        $quote->getPayment()->importData(['method' => $method]);
        $quote->collectTotals();
        $this->cartRepository->save($quote);
        $order = $this->cartManagement->submit($quote);
        if (!$order instanceof OrderInterface) {
            throw new LocalizedException(__('Order fixture: Magento placed no order.'));
        }
        $order->setExtOrderId(self::MARKER);
        $this->orderRepository->save($order);
        $orderId = (int) $order->getEntityId();
        if (!$invoiced) {
            return (string) $order->getIncrementId();
        }
        $this->invoiceOrder->execute($orderId, true);
        if (!$ship || $order->getIsVirtual()) {
            return (string) $order->getIncrementId();
        }
        $track = $this->trackFactory->create()
            ->setCarrierCode(self::TRACK['carrier'])
            ->setTitle(self::TRACK['title'])
            ->setTrackNumber(self::TRACK['number']);
        $this->shipOrder->execute($orderId, [], false, false, null, [$track]);
        return (string) $order->getIncrementId();
    }

    /** Deletes every order the fixtures or the tests placed. Answers how many. */
    public function remove(): int
    {
        $orders = $this->orderRepository->getList(
            $this->searchCriteria->addFilter('ext_order_id', self::MARKER)->create()
        )->getItems();
        foreach ($orders as $order) {
            $this->orderRepository->delete($order);
        }
        return count($orders);
    }

    /**
     * @return OrderInterface[] the marked orders of a customer
     */
    private function orders(string $email): array
    {
        return array_values($this->orderRepository->getList(
            $this->searchCriteria
                ->addFilter('ext_order_id', self::MARKER)
                ->addFilter('customer_email', $email)
                ->create()
        )->getItems());
    }
}
