<?php
declare(strict_types=1);

namespace Shubo\HeadlessGraphQl\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\GraphQl\Exception\GraphQlAuthorizationException;
use Magento\Framework\GraphQl\Exception\GraphQlNoSuchEntityException;
use Magento\Quote\Model\MaskedQuoteIdToQuoteIdInterface;
use Magento\Sales\Api\Data\OrderInterface;
use Magento\Sales\Api\OrderRepositoryInterface;
use Magento\Store\Model\ScopeInterface;

/**
 * The order placed from a cart, by the cart's masked ID (spec 08 section 5, spec 06 section 5.2): what the storefront
 * asks after a `placeOrder` whose answer it never got, so it never sends `placeOrder` again. Read-only.
 *
 * Authorised as core's cart queries are, but on a quote that may no longer be active: an unknown masked ID or a quote
 * of another store answers core's "Could not find a cart" refusal; a customer's quote is the signed-in customer's own,
 * else core's authorisation refusal; a guest's quote is open to whoever holds its masked ID, as `cart` is before the
 * order. A guest's order is answered only while it is younger than `shubo_headless/order_by_cart/guest_max_age`
 * seconds (24 h by default), so an old leaked ID does not show an order for ever; an older one answers as unknown.
 */
class OrderByCart
{
    public const GUEST_MAX_AGE = 'shubo_headless/order_by_cart/guest_max_age';

    public function __construct(
        private readonly MaskedQuoteIdToQuoteIdInterface $maskedQuoteIdToQuoteId,
        private readonly OrderRepositoryInterface $orderRepository,
        private readonly ResourceConnection $resource,
        private readonly ScopeConfigInterface $config
    ) {
    }

    /**
     * The newest order placed from the cart, or null when the cart has none.
     *
     * @param int|null $customerId the signed-in customer, or null for a guest
     * @param int|null $now Unix seconds, for tests
     * @throws GraphQlNoSuchEntityException
     * @throws GraphQlAuthorizationException
     */
    public function find(string $maskedId, int $storeId, ?int $customerId, ?int $now = null): ?OrderInterface
    {
        $missing = new GraphQlNoSuchEntityException(
            __('Could not find a cart with ID "%masked_cart_id"', ['masked_cart_id' => $maskedId])
        );
        try {
            $quoteId = $this->maskedQuoteIdToQuoteId->execute($maskedId);
        } catch (NoSuchEntityException) {
            throw $missing;
        }
        $connection = $this->resource->getConnection();
        // Read as stored: the quote may be inactive, which core's cart loading refuses.
        $quote = $connection->fetchRow(
            $connection->select()
                ->from($this->resource->getTableName('quote'), ['store_id', 'customer_id'])
                ->where('entity_id = ?', $quoteId)
        );
        if (!is_array($quote) || (int) $quote['store_id'] !== $storeId) {
            throw $missing;
        }
        $owner = (int) ($quote['customer_id'] ?? 0);
        if ($owner !== 0 && $owner !== $customerId) {
            throw new GraphQlAuthorizationException(
                __('The current user cannot perform operations on cart "%masked_cart_id"', ['masked_cart_id' => $maskedId])
            );
        }
        $row = $connection->fetchRow(
            $connection->select()
                ->from($this->resource->getTableName('sales_order'), ['entity_id', 'created_at'])
                ->where('quote_id = ?', $quoteId)
                ->order('entity_id DESC')
                ->limit(1)
        );
        if (!is_array($row) || !isset($row['entity_id'])) {
            return null;
        }
        if ($owner === 0) {
            $maxAge = (int) $this->config->getValue(self::GUEST_MAX_AGE, ScopeInterface::SCOPE_STORE, $storeId);
            // Magento's connection runs in UTC, so `created_at` is UTC.
            $placed = strtotime((string) $row['created_at'] . ' UTC');
            if ($placed === false || ($now ?? time()) - $placed > $maxAge) {
                throw $missing;
            }
        }
        return $this->orderRepository->get((int) $row['entity_id']);
    }
}
