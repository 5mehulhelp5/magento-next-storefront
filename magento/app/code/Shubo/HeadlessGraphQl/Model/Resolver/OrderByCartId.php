<?php
declare(strict_types=1);

namespace Shubo\HeadlessGraphQl\Model\Resolver;

use Magento\Framework\GraphQl\Config\Element\Field;
use Magento\Framework\GraphQl\Exception\GraphQlInputException;
use Magento\Framework\GraphQl\Query\ResolverInterface;
use Magento\Framework\GraphQl\Schema\Type\ResolveInfo;
use Shubo\HeadlessGraphQl\Model\OrderByCart;

/**
 * `orderByCartId(cart_id)` (spec 08 section 5): `PLACED` with the order's number and token (core's token resolver, as on
 * `placeOrder`'s `orderV2`), or `NOT_PLACED` while the cart has no order. Nothing else of the order is answered: a guest's
 * masked cart ID is all it takes to ask. The storefront asks it after a `placeOrder` whose answer it lost; it never
 * sends `placeOrder` again (spec 06 section 5.2).
 */
class OrderByCartId implements ResolverInterface
{
    public function __construct(private readonly OrderByCart $orders)
    {
    }

    /**
     * @param array<string, mixed>|null $value
     * @param array<string, mixed>|null $args
     * @return array{status: string, order: array<string, mixed>|null}
     */
    public function resolve(Field $field, $context, ResolveInfo $info, ?array $value = null, ?array $args = null): array
    {
        $cartId = is_string($args['cart_id'] ?? null) ? trim($args['cart_id']) : '';
        if ($cartId === '') {
            throw new GraphQlInputException(__('Required parameter "cart_id" is missing'));
        }
        $storeId = (int) $context->getExtensionAttributes()->getStore()->getId();
        $customer = $context->getExtensionAttributes()->getIsCustomer() ? (int) $context->getUserId() : null;
        $order = $this->orders->find($cartId, $storeId, $customer ?: null);
        return $order === null
            ? ['status' => 'NOT_PLACED', 'order' => null]
            // `model` is what core's token resolver reads, as it does on `orderV2`.
            : ['status' => 'PLACED', 'order' => ['number' => (string) $order->getIncrementId(), 'model' => $order]];
    }
}
