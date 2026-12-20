<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Plugin;

use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Quote\Model\Quote\Address\RateRequest;
use Magento\Shipping\Model\Shipping;
use Shubo\E2eFixtures\Model\DeliverySwitch;

/**
 * While a test has the delivery switch on (#68, DeliverySwitch), Magento finds no shipping method for any address: the
 * rates every carrier collected are dropped, as if no carrier shipped there. Off, Magento's rates are untouched.
 * Magento 2.4.9's result is a `CarrierResult`, which holds each carrier's answer apart until its rates are first read.
 * Off, it reads the flag once per request and touches nothing. While on, it affects every shopper of that Magento for up
 * to ten minutes, so the tests switch it on only against a local or runner's Magento, never staging (README).
 */
class NoDeliveryRates implements ResetAfterRequestInterface
{
    /** The switch as this request first read it: one flag read per request, not one per rate collection. */
    private ?bool $on = null;

    public function __construct(private readonly DeliverySwitch $switch)
    {
    }

    /** A long-lived process (the GraphQL application server) reads the switch again for each request. */
    public function _resetState(): void
    {
        $this->on = null;
    }

    /**
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterCollectRates(Shipping $subject, Shipping $result, RateRequest $request): Shipping
    {
        $this->on ??= $this->switch->isOn();
        if ($this->on) {
            $rates = $result->getResult();
            // A CarrierResult keeps each carrier's answer apart until its rates are read: read them
            // first, so the reset drops them too (Result::reset() empties only the merged list).
            $rates->getAllRates();
            $rates->reset();
        }
        return $result;
    }
}
