<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Test\Unit\Model;

use Magento\Framework\FlagManager;
use Magento\Quote\Model\Quote\Address\RateRequest;
use Magento\Shipping\Model\Shipping;
use PHPUnit\Framework\TestCase;
use Shubo\E2eFixtures\Model\CancellationSwitch;
use Shubo\E2eFixtures\Model\DeliverySwitch;
use Shubo\E2eFixtures\Plugin\NoDeliveryRates;

class DeliverySwitchTest extends TestCase
{
    /** @var array<string, array<string, mixed>> flag code => data */
    private array $flags = [];

    private function flagManager(): FlagManager
    {
        $flags = $this->createStub(FlagManager::class);
        $flags->method('getFlagData')->willReturnCallback(fn ($code) => $this->flags[$code] ?? null);
        $flags->method('saveFlag')->willReturnCallback(function ($code, $data) {
            $this->flags[$code] = $data;
            return true;
        });
        $flags->method('deleteFlag')->willReturnCallback(function ($code) {
            unset($this->flags[$code]);
            return true;
        });
        return $flags;
    }

    public function testChangeIsCompareAndSetAndLapsesAfterTenMinutes(): void
    {
        $switch = new DeliverySwitch($this->flagManager());
        $this->assertSame(600, DeliverySwitch::TTL);
        $this->assertFalse($switch->isOn(100));
        $this->assertFalse($switch->change(false, true, 100), 'it cannot be turned off while off');
        $this->assertTrue($switch->change(true, false, 100));
        $this->assertFalse($switch->change(true, false, 101), 'a second run cannot take it while on');
        $this->assertTrue($switch->isOn(100 + DeliverySwitch::TTL - 1));
        $this->assertFalse($switch->isOn(100 + DeliverySwitch::TTL));
    }

    public function testItIsNotTheCancellationSwitch(): void
    {
        $flags = $this->flagManager();
        $delivery = new DeliverySwitch($flags);
        $this->assertTrue($delivery->change(true, false));
        $this->assertFalse((new CancellationSwitch($flags))->isOn());
    }

    public function testThePluginDropsTheRatesOnlyWhileOn(): void
    {
        $switch = new DeliverySwitch($this->flagManager());
        $plugin = new NoDeliveryRates($switch);
        $request = $this->createStub(RateRequest::class);
        $shipping = $this->createMock(Shipping::class);
        $shipping->expects($this->once())->method('resetResult')->willReturnSelf();
        $this->assertSame($shipping, $plugin->afterCollectRates($shipping, $shipping, $request), 'off: untouched');
        $switch->change(true, false);
        $this->assertSame($shipping, $plugin->afterCollectRates($shipping, $shipping, $request));
    }

    /**
     * An after-plugin on a method Magento does not have is never called: the switch would do nothing. This names the
     * methods Magento 2.4.9 has, and that `collectRates` answers the Shipping model itself.
     */
    public function testThePluginsMethodsAreMagentos(): void
    {
        $methods = get_class_methods(Shipping::class);
        $this->assertContains('collectRates', $methods);
        $this->assertContains('resetResult', $methods);
        $parameters = (new \ReflectionMethod(Shipping::class, 'collectRates'))->getParameters();
        $this->assertCount(1, $parameters);
    }
}
