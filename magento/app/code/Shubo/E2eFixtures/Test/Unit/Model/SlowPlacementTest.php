<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Test\Unit\Model;

use Magento\Framework\Exception\InputException;
use Magento\Framework\FlagManager;
use Magento\Quote\Model\MaskedQuoteIdToQuoteIdInterface;
use PHPUnit\Framework\TestCase;
use Shubo\E2eFixtures\Model\SlowPlacement;

/**
 * The slow placement of one cart (#69): set for that cart's quote, used once, lapsed after TTL, other carts untouched.
 */
class SlowPlacementTest extends TestCase
{
    private const NOW = 1_800_000_000;

    private mixed $flag = null;

    private function slow(): SlowPlacement
    {
        $flags = $this->createStub(FlagManager::class);
        $flags->method('getFlagData')->willReturnCallback(fn () => $this->flag);
        $flags->method('saveFlag')->willReturnCallback(function (string $code, mixed $data) use ($flags) {
            $this->flag = $data;
            return $flags;
        });
        $flags->method('deleteFlag')->willReturnCallback(function () use ($flags) {
            $this->flag = null;
            return $flags;
        });
        $masked = $this->createStub(MaskedQuoteIdToQuoteIdInterface::class);
        $masked->method('execute')->willReturnCallback(fn (string $id): int => (int) substr($id, 5));
        return new SlowPlacement($flags, $masked);
    }

    public function testTheCartsNextOrderWaitsOnce(): void
    {
        $slow = $this->slow();
        $slow->set('cart-12', 45, self::NOW);
        $this->assertSame(0, $slow->take(13, self::NOW));
        $this->assertSame(45, $slow->take(12, self::NOW + 10));
        $this->assertSame(0, $slow->take(12, self::NOW + 20));
        $this->assertNull($this->flag);
    }

    public function testAnEntryLapses(): void
    {
        $slow = $this->slow();
        $slow->set('cart-12', 45, self::NOW);
        $this->assertSame(0, $slow->take(12, self::NOW + SlowPlacement::TTL));
    }

    public function testZeroRemovesItAndOtherCartsStay(): void
    {
        $slow = $this->slow();
        $slow->set('cart-12', 45, self::NOW);
        $slow->set('cart-13', 30, self::NOW);
        $slow->set('cart-12', 0, self::NOW);
        $this->assertSame(0, $slow->take(12, self::NOW));
        $this->assertSame(30, $slow->take(13, self::NOW));
    }

    public function testSecondsAreBounded(): void
    {
        $this->expectException(InputException::class);
        $this->slow()->set('cart-12', SlowPlacement::MAX_SECONDS + 1, self::NOW);
    }
}
