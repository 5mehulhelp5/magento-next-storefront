<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Plugin;

use Magento\Quote\Api\CartManagementInterface;
use Shubo\E2eFixtures\Model\SlowPlacement;

/**
 * While a test has set a slow placement for a cart (#69, SlowPlacement), the order placed from that cart is placed and
 * its answer then waits, so the storefront times out on an order Magento has (spec 06 section 8, case 11). Every other
 * placement reads the flag once and is untouched; there is no flag without a test's call behind the test token.
 */
class SlowOrderAnswer
{
    public function __construct(private readonly SlowPlacement $slow)
    {
    }

    /**
     * @param int $cartId the quote's ID
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterPlaceOrder(CartManagementInterface $subject, mixed $result, $cartId, $paymentMethod = null): mixed
    {
        $seconds = $this->slow->take((int) $cartId);
        if ($seconds > 0) {
            sleep($seconds);
        }
        return $result;
    }
}
