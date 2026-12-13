<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Plugin;

use Magento\OrderCancellation\Model\Config\Config;
use Shubo\E2eFixtures\Model\CancellationSwitch;

/**
 * While a test has the cancellation switch on (#401, CancellationSwitch), customers may cancel their orders, as with
 * `sales/cancellation/enabled` set. Magento's order cancellation asks `Config::isOrderCancellationEnabledForStore()`
 * both for an order's `available_actions` and in `cancelOrder`; whether the order itself can still be canceled (its
 * state, its shipments) stays Magento's.
 */
class ForcedOrderCancellation
{
    public function __construct(private readonly CancellationSwitch $switch)
    {
    }

    /**
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterIsOrderCancellationEnabledForStore(Config $subject, bool $result): bool
    {
        return $result || $this->switch->isOn();
    }
}
