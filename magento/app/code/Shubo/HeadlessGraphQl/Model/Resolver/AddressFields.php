<?php
declare(strict_types=1);

namespace Shubo\HeadlessGraphQl\Model\Resolver;

use Magento\Framework\GraphQl\Config\Element\Field;
use Magento\Framework\GraphQl\Query\ResolverInterface;
use Magento\Framework\GraphQl\Schema\Type\ResolveInfo;
use Shubo\HeadlessGraphQl\Model\AddressFields as AddressFieldsModel;

/**
 * `StoreConfig.storefront_address_fields`: the store's company and VAT number settings.
 */
class AddressFields implements ResolverInterface
{
    public function __construct(private readonly AddressFieldsModel $addressFields)
    {
    }

    /**
     * @param array<string, mixed>|null $value
     * @param array<string, mixed>|null $args
     * @return array{company: string, vat_id: string}
     */
    public function resolve(Field $field, $context, ResolveInfo $info, ?array $value = null, ?array $args = null): array
    {
        $storeId = (int) $context->getExtensionAttributes()->getStore()->getId();
        return $this->addressFields->forStore($storeId);
    }
}
