<?php
declare(strict_types=1);

namespace Shubo\Downloads\Model;

use Magento\Downloadable\Model\Link\Purchased\Item;

/**
 * Whether a customer may download a purchased link now: Magento's own rules from
 * `Magento\Downloadable\Controller\Download\Link::execute()` (2.4.9), with one change. Core serves a shareable link
 * to anyone who has its URL; here every link needs its owner's token, shareable or not, since the storefront lists
 * only the customer's own links.
 *
 * - Not the customer's (another customer's, or a guest order's): `missing`, as core answers an unknown link, so the
 *   answer does not tell a link that exists from one that does not.
 * - `available` with downloads left, or bought with no limit (`number_of_downloads_bought` 0): allowed.
 * - `expired`, or `available` with none left: `expired` (core sets `expired` when the last download is counted).
 * - `pending` (the order item not yet in the state the store's "Order Item Status to Enable Downloads" names,
 *   invoiced by default), `pending_payment` or `payment_review`: `pending`.
 * - Any other status: `unavailable`.
 */
class LinkAccess
{
    public const MISSING = 'missing';
    public const PENDING = 'pending';
    public const EXPIRED = 'expired';
    public const UNAVAILABLE = 'unavailable';

    /**
     * Null when the download may go ahead, else the reason it does not.
     */
    public static function refusal(
        ?int $ownerId,
        int $customerId,
        ?string $status,
        int $bought,
        int $used
    ): ?string {
        if ($customerId <= 0 || $ownerId === null || $ownerId !== $customerId) {
            return self::MISSING;
        }
        $left = $bought - $used;
        if ($status === Item::LINK_STATUS_AVAILABLE) {
            return ($left > 0 || $bought === 0) ? null : self::EXPIRED;
        }
        if ($status === Item::LINK_STATUS_EXPIRED) {
            return self::EXPIRED;
        }
        if (in_array(
            $status,
            [Item::LINK_STATUS_PENDING, Item::LINK_STATUS_PENDING_PAYMENT, Item::LINK_STATUS_PAYMENT_REVIEW],
            true
        )) {
            return self::PENDING;
        }
        return self::UNAVAILABLE;
    }
}
