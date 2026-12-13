<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Model;

/**
 * The test-only switch that turns customers' order cancellation on (#401), for the storefront's browser test of an
 * order's cancellation (spec 05 section 5). Magento 2.4.9 ships it off (`sales/cancellation/enabled`). While on, the
 * plugin `ForcedOrderCancellation` answers `Magento\OrderCancellation\Model\Config\Config::
 * isOrderCancellationEnabledForStore()` with true, which both the order's `available_actions` (`CANCEL`) and the
 * `cancelOrder` mutation ask (TimedSwitch: no configuration written, ten minutes at most, compare-and-set).
 */
class CancellationSwitch extends TimedSwitch
{
    protected function flag(): string
    {
        return 'shubo_e2efixtures_order_cancellation';
    }
}
