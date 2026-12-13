<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Test\Unit\Model;

use Magento\Framework\FlagManager;
use Magento\OrderCancellation\Model\Config\Config;
use PHPUnit\Framework\TestCase;
use Shubo\E2eFixtures\Model\CancellationSwitch;
use Shubo\E2eFixtures\Model\ConfirmationSwitch;
use Shubo\E2eFixtures\Plugin\ForcedOrderCancellation;

class CancellationSwitchTest extends TestCase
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
        $switch = new CancellationSwitch($this->flagManager());
        $this->assertSame(600, CancellationSwitch::TTL);
        $this->assertFalse($switch->isOn(100));
        $this->assertFalse($switch->change(false, true, 100), 'it cannot be turned off while off');
        $this->assertTrue($switch->change(true, false, 100));
        $this->assertFalse($switch->change(true, false, 101), 'a second run cannot take it while on');
        $this->assertTrue($switch->isOn(100 + CancellationSwitch::TTL - 1));
        $this->assertFalse($switch->isOn(100 + CancellationSwitch::TTL));
        $this->assertTrue($switch->change(true, false, 100 + CancellationSwitch::TTL), 'a lapsed switch is off');
        $this->assertTrue($switch->change(false, true, 101 + CancellationSwitch::TTL));
        $this->assertFalse($switch->isOn(101 + CancellationSwitch::TTL));
    }

    public function testItIsNotTheAccountConfirmationSwitch(): void
    {
        $flags = $this->flagManager();
        $cancellation = new CancellationSwitch($flags);
        $confirmation = new ConfirmationSwitch($flags);
        $this->assertTrue($cancellation->change(true, false));
        $this->assertFalse($confirmation->isOn());
        $this->assertTrue($confirmation->change(true, false));
        $this->assertTrue($cancellation->change(false, true));
        $this->assertTrue($confirmation->isOn());
    }

    public function testThePluginEnablesCancellationOnlyWhileOn(): void
    {
        $switch = new CancellationSwitch($this->flagManager());
        $plugin = new ForcedOrderCancellation($switch);
        $subject = $this->createStub(Config::class);
        $this->assertFalse($plugin->afterIsOrderCancellationEnabledForStore($subject, false));
        $this->assertTrue($plugin->afterIsOrderCancellationEnabledForStore($subject, true), "the shop's own setting stays");
        $switch->change(true, false);
        $this->assertTrue($plugin->afterIsOrderCancellationEnabledForStore($subject, false));
    }

    /**
     * An after-plugin on a method Magento does not have is never called: the switch would do nothing, and the browser
     * test would only find out as a missing button. This names the method Magento 2.4.9 has.
     */
    public function testThePluginsMethodIsMagentos(): void
    {
        $methods = get_class_methods(Config::class);
        $this->assertContains(
            'isOrderCancellationEnabledForStore',
            $methods,
            'Config\'s public methods: ' . implode(', ', $methods)
        );
        $returns = (new \ReflectionMethod(Config::class, 'isOrderCancellationEnabledForStore'))->getReturnType();
        $this->assertSame('bool', (string) $returns);
    }
}
