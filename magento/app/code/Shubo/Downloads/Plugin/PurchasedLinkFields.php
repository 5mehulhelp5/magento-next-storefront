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
 * (2.4.9) reads the purchased rows and keeps five of their columns; this reads the same rows with core's own query
 * and finds each item's row by the `download_url` core built from it, built here the same way, so the match does
 * not depend on the order of the rows or on how the URL encodes the key.
 */
class PurchasedLinkFields
{
    public function __construct(
        private readonly GetPurchasedDownloadableProducts $purchased,
        private readonly UrlInterface $urlBuilder
    ) {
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
        $rows = [];
        foreach ($this->purchased->execute((int) $context->getUserId()) as $row) {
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
        return $result;
    }

    /** The URL core's resolver builds for a key. */
    private function urlOf(string $hash): string
    {
        return $this->urlBuilder->getUrl('downloadable/download/link', ['id' => $hash, '_secure' => true]);
    }
}
