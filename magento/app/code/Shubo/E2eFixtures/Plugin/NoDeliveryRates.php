<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Plugin;

use Magento\Quote\Model\Quote\Address\RateRequest;
use Magento\Shipping\Model\Shipping;
use Shubo\E2eFixtures\Model\DeliverySwitch;

/**
 * While a test has the delivery switch on (#68, DeliverySwitch), Magento finds no shipping method for any address: the
 * rates every carrier collected are dropped, as if no carrier shipped there. Off, Magento's rates are untouched.
 * Magento 2.4.9's result is a `CarrierResult`, which holds each carrier's answer apart until its rates are first read.
 */
class NoDeliveryRates
{
    public function __construct(private readonly DeliverySwitch $switch)
    {
    }

    /**
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterCollectRates(Shipping $subject, Shipping $result, RateRequest $request): Shipping
    {
        if ($this->switch->isOn()) {
            $rates = $result->getResult();
            // A CarrierResult keeps each carrier's answer apart until its rates are read: read them
            // first, so the reset drops them too (Result::reset() empties only the merged list).
            $rates->getAllRates();
            $rates->reset();
        }
        return $result;
    }
}
