<?php
declare(strict_types=1);

namespace Shubo\HeadlessGraphQl\Model\Resolver;

use Magento\Framework\GraphQl\Config\Element\Field;
use Magento\Framework\GraphQl\Query\ResolverInterface;
use Magento\Framework\GraphQl\Schema\Type\ResolveInfo;
use Magento\Sales\Api\Data\OrderInterface;

/**
 * `CustomerOrder.payment_instructions` (P6-9): the instructions Magento stored on the order's payment when it was placed
 * (`additional_information['instructions']`, which core's `BeforeOrderPaymentSaveObserver` copies from the bank transfer
 * and cash on delivery settings), for the storefront's confirmation page. Read-only, on the order core's resolvers
 * already loaded (`$value['model']`, as core's token resolver reads it); null when there are none.
 */
class PaymentInstructions implements ResolverInterface
{
    /**
     * @param array<string, mixed>|null $value
     * @param array<string, mixed>|null $args
     */
    public function resolve(Field $field, $context, ResolveInfo $info, ?array $value = null, ?array $args = null): ?string
    {
        $order = $value['model'] ?? null;
        if (!$order instanceof OrderInterface) {
            return null;
        }
        $payment = $order->getPayment();
        if ($payment === null) {
            return null;
        }
        $information = $payment->getAdditionalInformation();
        $instructions = is_array($information) ? ($information['instructions'] ?? null) : null;
        if (!is_string($instructions)) {
            return null;
        }
        $instructions = trim($instructions);
        return $instructions === '' ? null : $instructions;
    }
}
