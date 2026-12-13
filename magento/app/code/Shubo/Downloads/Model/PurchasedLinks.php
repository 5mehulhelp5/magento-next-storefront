<?php
declare(strict_types=1);

namespace Shubo\Downloads\Model;

use Magento\Downloadable\Model\Link\Purchased;
use Magento\Downloadable\Model\Link\Purchased\Item;
use Magento\Downloadable\Model\Link\Purchased\ItemFactory;
use Magento\Downloadable\Model\Link\PurchasedFactory;

/**
 * A purchased link by its key (`link_hash`, the `id` of Magento's `/downloadable/download/link/id/<hash>/`), for the
 * customer a token names, loaded as Magento's own controller loads it.
 */
class PurchasedLinks
{
    /** Magento's keys: `strtr(base64_encode(…), '+/=', '-_,')` (SaveDownloadableOrderItemObserver), a varchar(255). */
    public const HASH_PATTERN = '/^[A-Za-z0-9_,-]{1,255}$/';

    public function __construct(
        private readonly ItemFactory $itemFactory,
        private readonly PurchasedFactory $purchasedFactory
    ) {
    }

    /**
     * The link, when the customer may download it now.
     *
     * @throws DownloadRefused
     */
    public function find(int $customerId, string $hash): Item
    {
        if (!preg_match(self::HASH_PATTERN, $hash)) {
            throw new DownloadRefused(LinkAccess::MISSING);
        }
        /** @var Item $item */
        $item = $this->itemFactory->create()->load($hash, 'link_hash');
        $ownerId = null;
        if ($item->getId()) {
            /** @var Purchased $purchased */
            $purchased = $this->purchasedFactory->create()->load($item->getPurchasedId());
            $owner = $purchased->getId() ? $purchased->getCustomerId() : null;
            $ownerId = $owner === null ? null : (int) $owner;
        }
        $reason = LinkAccess::refusal(
            $ownerId,
            $customerId,
            $item->getId() ? (string) $item->getStatus() : null,
            (int) $item->getNumberOfDownloadsBought(),
            (int) $item->getNumberOfDownloadsUsed()
        );
        if ($reason !== null) {
            throw new DownloadRefused($reason);
        }
        return $item;
    }
}
