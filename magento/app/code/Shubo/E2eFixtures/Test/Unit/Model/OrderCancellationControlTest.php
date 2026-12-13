<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Test\Unit\Model;

use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\Exception\StateException;
use Magento\Framework\FlagManager;
use PHPUnit\Framework\TestCase;
use ReflectionClass;
use ReflectionNamedType;
use Shubo\E2eFixtures\Model\CancellationSwitch;
use Shubo\E2eFixtures\Model\Control;
use Shubo\E2eFixtures\Model\OrderFixtures;

/**
 * The control routes of #401: `PUT order-cancellation` refuses (StateException, which the web API answers with 400)
 * unless the switch is in the state the caller expects, and `POST orders/place` places nothing for an address that is
 * not a test customer's. Every other collaborator is a stub that is never called.
 */
class OrderCancellationControlTest extends TestCase
{
    private ?array $flag = null;

    /**
     * @param array<class-string, object> $given
     */
    private function build(string $class, array $given): object
    {
        $args = [];
        foreach ((new ReflectionClass($class))->getConstructor()->getParameters() as $parameter) {
            $type = $parameter->getType();
            $this->assertInstanceOf(ReflectionNamedType::class, $type);
            $name = $type->getName();
            $args[] = $given[$name] ?? $this->createStub($name);
        }
        return new $class(...$args);
    }

    private function cancellation(): CancellationSwitch
    {
        $flags = $this->createStub(FlagManager::class);
        $flags->method('getFlagData')->willReturnCallback(fn () => $this->flag);
        $flags->method('saveFlag')->willReturnCallback(function ($code, $data) {
            $this->flag = $data;
            return true;
        });
        $flags->method('deleteFlag')->willReturnCallback(function () {
            $this->flag = null;
            return true;
        });
        return new CancellationSwitch($flags);
    }

    public function testTheSwitchIsCompareAndSetOverTheRoute(): void
    {
        $switch = $this->cancellation();
        /** @var Control $control */
        $control = $this->build(Control::class, [CancellationSwitch::class => $switch]);
        $this->assertTrue($control->setOrderCancellation(true, false));
        try {
            $control->setOrderCancellation(true, false);
            $this->fail('a second run took the switch another run holds');
        } catch (StateException $refused) {
            $this->assertStringContainsString('another test run holds it', (string) $refused->getMessage());
        }
        $this->assertTrue($switch->isOn(), 'the refusal changed nothing');
        $this->assertFalse($control->setOrderCancellation(false, true));
        $this->expectException(StateException::class);
        $control->setOrderCancellation(false, true);
    }

    public function testAnOrderIsPlacedOnlyForATestCustomer(): void
    {
        /** @var OrderFixtures $orders */
        $orders = $this->build(OrderFixtures::class, []);
        foreach (['roni_cost@example.com', 'e2e-a@example.org'] as $email) {
            foreach ([true, false] as $shipped) {
                try {
                    $orders->place($email, $shipped);
                    $this->fail("an order was placed for {$email}");
                } catch (NoSuchEntityException $refused) {
                    $this->assertSame('Not a test customer.', (string) $refused->getMessage());
                }
            }
        }
    }
}
