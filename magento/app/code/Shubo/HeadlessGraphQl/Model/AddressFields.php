<?php
declare(strict_types=1);

namespace Shubo\HeadlessGraphQl\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Model\ScopeInterface;

/**
 * Whether the address form shows the company and the VAT number, and whether it requires them, as
 * the store's own settings say (spec 06 section 3): core GraphQL exposes neither setting. Read
 * only; it changes nothing Magento does.
 */
class AddressFields
{
    /** Customers > Name and Address Options > Show Company: empty (hidden), `opt` or `req`. */
    public const COMPANY_SHOW = 'customer/address/company_show';

    /** Create New Account Options > Show VAT Number on Storefront. */
    public const VAT_VISIBLE = 'customer/create_account/vat_frontend_visibility';

    public const HIDDEN = 'HIDDEN';
    public const OPTIONAL = 'OPTIONAL';
    public const REQUIRED = 'REQUIRED';

    public function __construct(private readonly ScopeConfigInterface $config)
    {
    }

    /**
     * @return array{company: string, vat_id: string}
     */
    public function forStore(int $storeId): array
    {
        $company = (string) $this->config->getValue(self::COMPANY_SHOW, ScopeInterface::SCOPE_STORE, $storeId);
        $vat = $this->config->isSetFlag(self::VAT_VISIBLE, ScopeInterface::SCOPE_STORE, $storeId);
        return [
            'company' => match ($company) {
                'req' => self::REQUIRED,
                'opt' => self::OPTIONAL,
                default => self::HIDDEN,
            },
            'vat_id' => $vat ? self::OPTIONAL : self::HIDDEN,
        ];
    }
}
