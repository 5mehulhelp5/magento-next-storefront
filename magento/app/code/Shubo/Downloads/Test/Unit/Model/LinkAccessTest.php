<?php
declare(strict_types=1);

namespace Shubo\Downloads\Test\Unit\Model;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Shubo\Downloads\Model\LinkAccess;

class LinkAccessTest extends TestCase
{
    /**
     * @return array<string, array{?int, int, ?string, int, int, ?string}>
     */
    public static function cases(): array
    {
        return [
            'own link, downloads left' => [7, 7, 'available', 3, 2, null],
            'own link, no limit' => [7, 7, 'available', 0, 40, null],
            'another customer\'s link' => [8, 7, 'available', 3, 0, LinkAccess::MISSING],
            'a guest order\'s link' => [0, 7, 'available', 3, 0, LinkAccess::MISSING],
            'no such link' => [null, 7, null, 0, 0, LinkAccess::MISSING],
            'no customer' => [0, 0, 'available', 0, 0, LinkAccess::MISSING],
            'no downloads left' => [7, 7, 'available', 2, 2, LinkAccess::EXPIRED],
            'expired' => [7, 7, 'expired', 2, 2, LinkAccess::EXPIRED],
            'order not yet invoiced' => [7, 7, 'pending', 3, 0, LinkAccess::PENDING],
            'payment pending' => [7, 7, 'pending_payment', 3, 0, LinkAccess::PENDING],
            'payment in review' => [7, 7, 'payment_review', 3, 0, LinkAccess::PENDING],
            'unknown status' => [7, 7, 'refunded', 3, 0, LinkAccess::UNAVAILABLE],
            'another customer\'s pending link' => [8, 7, 'pending', 3, 0, LinkAccess::MISSING],
        ];
    }

    #[DataProvider('cases')]
    public function testRefusal(?int $owner, int $customer, ?string $status, int $bought, int $used, ?string $want): void
    {
        $this->assertSame($want, LinkAccess::refusal($owner, $customer, $status, $bought, $used));
    }
}
