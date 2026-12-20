<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Model;

/**
 * The test-only switch under which Magento finds no shipping method for any address (P6-6, #68), for the storefront's
 * browser test of the delivery step's "no delivery to this address" state (spec 06 section 8, case 6). While on, the
 * plugin `NoDeliveryRates` empties the result of `Magento\Shipping\Model\Shipping::collectRates()`, which every
 * carrier's rates go through, so `available_shipping_methods` answers none (TimedSwitch: no configuration written, ten
 * minutes at most, compare-and-set).
 */
class DeliverySwitch extends TimedSwitch
{
    protected function flag(): string
    {
        return 'shubo_e2efixtures_no_delivery';
    }
}
