<?php
declare(strict_types=1);

namespace Shubo\HeadlessGraphQl\Test\Unit\Model\Resolver;

use Magento\Framework\GraphQl\Config\Element\Field;
use Magento\Framework\GraphQl\Schema\Type\ResolveInfo;
use Magento\Sales\Api\Data\OrderInterface;
use Magento\Sales\Api\Data\OrderPaymentInterface;
use PHPUnit\Framework\TestCase;
use Shubo\HeadlessGraphQl\Model\Resolver\PaymentInstructions;

/**
 * `CustomerOrder.payment_instructions` (P6-9): the instructions stored on the order's payment, trimmed, or null.
 */
class PaymentInstructionsTest extends TestCase
{
    /**
     * @param array<string, mixed>|null $information
     */
    private function resolve(?array $information, bool $payment = true): ?string
    {
        $order = $this->createStub(OrderInterface::class);
        if ($payment) {
            $orderPayment = $this->createStub(OrderPaymentInterface::class);
            $orderPayment->method('getAdditionalInformation')->willReturn($information);
            $order->method('getPayment')->willReturn($orderPayment);
        } else {
            $order->method('getPayment')->willReturn(null);
        }
        return (new PaymentInstructions())->resolve(
            $this->createStub(Field::class),
            null,
            $this->createStub(ResolveInfo::class),
            ['model' => $order]
        );
    }

    public function testAnswersTheStoredInstructionsTrimmed(): void
    {
        $this->assertSame(
            "Pay to North Loom\nIBAN GB00 0000",
            $this->resolve(['method_title' => 'Bank transfer', 'instructions' => " Pay to North Loom\nIBAN GB00 0000 \n"])
        );
    }

    public function testAnswersNullWithoutInstructions(): void
    {
        $this->assertNull($this->resolve(['method_title' => 'Cash on delivery']));
        $this->assertNull($this->resolve(['instructions' => '   ']));
        $this->assertNull($this->resolve(['instructions' => ['not', 'text']]));
        $this->assertNull($this->resolve(null));
        $this->assertNull($this->resolve(null, false));
    }

    public function testAnswersNullWithoutTheOrderModel(): void
    {
        $this->assertNull((new PaymentInstructions())->resolve(
            $this->createStub(Field::class),
            null,
            $this->createStub(ResolveInfo::class),
            ['number' => '000000042']
        ));
    }
}
