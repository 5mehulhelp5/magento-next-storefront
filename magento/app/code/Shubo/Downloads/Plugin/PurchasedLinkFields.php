<?php
declare(strict_types=1);

namespace Shubo\Downloads\Plugin;

use Magento\CustomerDownloadableGraphQl\Model\Resolver\CustomerDownloadableProducts;
use Magento\DownloadableGraphQl\Model\ResourceModel\GetPurchasedDownloadableProducts;
use Magento\Framework\GraphQl\Config\Element\Field;
use Magento\Framework\GraphQl\Schema\Type\ResolveInfo;
use Magento\Framework\UrlInterface;
use Magento\GraphQl\Model\Query\ContextInterface;

/**
 * Adds `title`, `link_title` and `link_hash` to each item of `customerDownloadableProducts` (D-177). Core's resolver
 * (2.4.9) reads the purchased rows with `GetPurchasedDownloadableProducts` and keeps five of their columns; this
 * keeps the rows that query answered (an after plugin on it, the same instance, graphql area only), so nothing is
 * read twice, and finds each item's row by the `download_url` core built from it, built here the same way, so the
 * match does not depend on the order of the rows or on how the URL encodes the key.
 */
class PurchasedLinkFields
{
    /** @var array<int, list<array<string, mixed>>> the rows core's query answered, by customer */
    private array $rows = [];

    public function __construct(
        private readonly GetPurchasedDownloadableProducts $purchased,
        private readonly UrlInterface $urlBuilder
    ) {
    }

    /**
     * @param list<array<string, mixed>> $result
     * @return list<array<string, mixed>>
     */
    public function afterExecute(GetPurchasedDownloadableProducts $subject, array $result, int $customerId): array
    {
        $this->rows[$customerId] = $result;
        return $result;
    }

    /**
     * @param array<string, mixed>|mixed $result
     * @return array<string, mixed>|mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterResolve(
        CustomerDownloadableProducts $subject,
        $result,
        Field $field,
        $context,
        ResolveInfo $info,
        ?array $value = null,
        ?array $args = null
    ) {
        if (!is_array($result) || empty($result['items']) || !$context instanceof ContextInterface) {
            return $result;
        }
        $customerId = (int) $context->getUserId();
        $rows = [];
        foreach ($this->rows[$customerId] ?? $this->purchased->execute($customerId) as $row) {
            if (!empty($row['link_hash'])) {
                $rows[$this->urlOf((string) $row['link_hash'])] = $row;
            }
        }
        foreach ($result['items'] as $index => $item) {
            $row = $rows[(string) ($item['download_url'] ?? '')] ?? null;
            $result['items'][$index]['title'] = $row['product_name'] ?? null;
            $result['items'][$index]['link_title'] = $row['link_title'] ?? null;
            $result['items'][$index]['link_hash'] = $row['link_hash'] ?? null;
        }
        unset($this->rows[$customerId]);
        return $result;
    }

    /** The URL core's resolver builds for a key. */
    private function urlOf(string $hash): string
    {
        return $this->urlBuilder->getUrl('downloadable/download/link', ['id' => $hash, '_secure' => true]);
    }
}
