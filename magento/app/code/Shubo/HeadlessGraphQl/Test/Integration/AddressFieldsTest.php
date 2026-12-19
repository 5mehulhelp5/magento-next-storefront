<?php
declare(strict_types=1);

namespace Shubo\HeadlessGraphQl\Test\Integration;

use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Fixture\Config;
use Magento\TestFramework\Helper\Bootstrap;
use PHPUnit\Framework\TestCase;
use Shubo\HeadlessGraphQl\Model\AddressFields;

/**
 * `storefront_address_fields`: the store's own company and VAT number settings, read as they are.
 */
#[AppArea('graphql')]
class AddressFieldsTest extends TestCase
{
    private function model(): AddressFields
    {
        return Bootstrap::getObjectManager()->get(AddressFields::class);
    }

    #[Config(AddressFields::COMPANY_SHOW, 'req', 'store', 'default')]
    #[Config(AddressFields::VAT_VISIBLE, '1', 'store', 'default')]
    public function testReadsTheStoresSettings(): void
    {
        self::assertSame(
            ['company' => AddressFields::REQUIRED, 'vat_id' => AddressFields::OPTIONAL],
            $this->model()->forStore(1),
        );
    }

    #[Config(AddressFields::COMPANY_SHOW, '', 'store', 'default')]
    #[Config(AddressFields::VAT_VISIBLE, '0', 'store', 'default')]
    public function testHidesWhatTheStoreHides(): void
    {
        self::assertSame(
            ['company' => AddressFields::HIDDEN, 'vat_id' => AddressFields::HIDDEN],
            $this->model()->forStore(1),
        );
    }
}
