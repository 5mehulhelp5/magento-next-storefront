<?php
declare(strict_types=1);

namespace Shubo\HeadlessGraphQl\Test\Unit\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\DB\Adapter\AdapterInterface;
use Magento\Framework\DB\Select;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\GraphQl\Exception\GraphQlAuthorizationException;
use Magento\Framework\GraphQl\Exception\GraphQlNoSuchEntityException;
use Magento\Quote\Model\MaskedQuoteIdToQuoteIdInterface;
use Magento\Sales\Api\Data\OrderInterface;
use Magento\Sales\Api\OrderRepositoryInterface;
use PHPUnit\Framework\TestCase;
use Shubo\HeadlessGraphQl\Model\OrderByCart;

/**
 * `orderByCartId`'s lookup (spec 08 section 5): who may ask, and what it answers, with the quote and order rows the
 * test sets.
 */
class OrderByCartTest extends TestCase
{
    private const NOW = 1_800_000_000;

    /** @var array<string, mixed>|false */
    private array|false $quote = ['store_id' => '1', 'customer_id' => null];
    /** @var array<string, mixed>|false */
    private array|false $order = false;
    /** @var list<int> */
    private array $loaded = [];

    private function lookup(bool $known = true): OrderByCart
    {
        $masked = $this->createStub(MaskedQuoteIdToQuoteIdInterface::class);
        $masked->method('execute')->willReturnCallback(function (string $id): int {
            if (!str_starts_with($id, 'known')) {
                throw new NoSuchEntityException(__('No such entity'));
            }
            return 42;
        });
        $select = $this->createStub(Select::class);
        $tables = [];
        $select->method('from')->willReturnCallback(function (string $table) use ($select, &$tables): Select {
            $tables[] = $table;
            return $select;
        });
        $select->method('where')->willReturnSelf();
        $select->method('order')->willReturnSelf();
        $select->method('limit')->willReturnSelf();
        $connection = $this->createStub(AdapterInterface::class);
        $connection->method('select')->willReturn($select);
        $connection->method('fetchRow')->willReturnCallback(function () use (&$tables): array|false {
            return array_pop($tables) === 'quote' ? $this->quote : $this->order;
        });
        $resource = $this->createStub(ResourceConnection::class);
        $resource->method('getConnection')->willReturn($connection);
        $resource->method('getTableName')->willReturnArgument(0);
        $orders = $this->createStub(OrderRepositoryInterface::class);
        $orders->method('get')->willReturnCallback(function (int $id): OrderInterface {
            $this->loaded[] = $id;
            return $this->createStub(OrderInterface::class);
        });
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('getValue')->willReturn('86400');
        return new OrderByCart($masked, $orders, $resource, $config);
    }

    public function testAnUnknownCartIsRefusedAsCoreRefusesIt(): void
    {
        $this->expectException(GraphQlNoSuchEntityException::class);
        $this->expectExceptionMessage('Could not find a cart with ID "nope"');
        $this->lookup()->find('nope', 1, null, self::NOW);
    }

    public function testACartOfAnotherStoreIsUnknown(): void
    {
        $this->quote = ['store_id' => '2', 'customer_id' => null];
        $this->expectException(GraphQlNoSuchEntityException::class);
        $this->lookup()->find('known', 1, null, self::NOW);
    }

    public function testACustomersCartIsOnlyItsCustomers(): void
    {
        $this->quote = ['store_id' => '1', 'customer_id' => '7'];
        foreach ([null, 8] as $caller) {
            try {
                $this->lookup()->find('known', 1, $caller, self::NOW);
                $this->fail('Answered another caller');
            } catch (GraphQlAuthorizationException) {
                $this->addToAssertionCount(1);
            }
        }
        $this->assertNull($this->lookup()->find('known', 1, 7, self::NOW));
    }

    public function testACartWithoutAnOrderIsNotPlaced(): void
    {
        $this->assertNull($this->lookup()->find('known', 1, null, self::NOW));
        $this->assertSame([], $this->loaded);
    }

    public function testTheCartsNewestOrderIsAnswered(): void
    {
        $this->order = ['entity_id' => '15', 'created_at' => gmdate('Y-m-d H:i:s', self::NOW - 60)];
        $this->assertNotNull($this->lookup()->find('known', 1, null, self::NOW));
        $this->assertSame([15], $this->loaded);
    }

    public function testAGuestsOrderOlderThanTheLimitIsUnknown(): void
    {
        $this->order = ['entity_id' => '15', 'created_at' => gmdate('Y-m-d H:i:s', self::NOW - 86401)];
        $this->expectException(GraphQlNoSuchEntityException::class);
        $this->lookup()->find('known', 1, null, self::NOW);
    }

    public function testACustomersOrderHasNoAgeLimit(): void
    {
        $this->quote = ['store_id' => '1', 'customer_id' => '7'];
        $this->order = ['entity_id' => '15', 'created_at' => gmdate('Y-m-d H:i:s', self::NOW - 30 * 86400)];
        $this->assertNotNull($this->lookup()->find('known', 1, 7, self::NOW));
    }
}
