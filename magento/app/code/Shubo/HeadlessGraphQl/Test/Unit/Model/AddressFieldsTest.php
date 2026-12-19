<?php
declare(strict_types=1);

namespace Shubo\HeadlessGraphQl\Test\Unit\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Shubo\HeadlessGraphQl\Model\AddressFields;

/**
 * The address form's company and VAT number, from the store's settings (spec 06 section 3).
 */
class AddressFieldsTest extends TestCase
{
    /** @return array<string, array{string|null, bool, string, string}> */
    public static function settings(): array
    {
        return [
            'company hidden, VAT hidden' => ['', false, AddressFields::HIDDEN, AddressFields::HIDDEN],
            'company unset' => [null, false, AddressFields::HIDDEN, AddressFields::HIDDEN],
            'company optional, VAT shown' => ['opt', true, AddressFields::OPTIONAL, AddressFields::OPTIONAL],
            'company required' => ['req', false, AddressFields::REQUIRED, AddressFields::HIDDEN],
        ];
    }

    #[DataProvider('settings')]
    public function testMapsTheStoresSettings(?string $company, bool $vat, string $expectedCompany, string $expectedVat): void
    {
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('getValue')->willReturnMap([
            [AddressFields::COMPANY_SHOW, 'store', 3, $company],
        ]);
        $config->method('isSetFlag')->willReturnMap([
            [AddressFields::VAT_VISIBLE, 'store', 3, $vat],
        ]);
        self::assertSame(
            ['company' => $expectedCompany, 'vat_id' => $expectedVat],
            (new AddressFields($config))->forStore(3),
        );
    }
}
