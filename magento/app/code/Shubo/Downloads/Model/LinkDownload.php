<?php
declare(strict_types=1);

namespace Shubo\Downloads\Model;

use Magento\Downloadable\Helper\Download as CoreDownload;
use Magento\Downloadable\Helper\File as FileHelper;
use Magento\Downloadable\Model\Link;
use Magento\Downloadable\Model\Link\Purchased\Item;
use Magento\Downloadable\Model\Url\DomainValidator;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\DB\Sql\Expression;
use Magento\Framework\HTTP\Mime;
use Magento\Store\Model\ScopeInterface;

/**
 * Sends a purchased link's file, as `Magento\Downloadable\Controller\Download\Link::execute()` and its parent's
 * `_processDownload()` do (2.4.9): the resource is the file under `downloadable/files/links` in pub/media for a file
 * link, read through Magento's download helper.
 *
 * Differences from core, on purpose (D-177):
 * - **The count is claimed before the file is sent,** in one conditional UPDATE that only an available link of this
 *   customer with a download left passes, and that expires the link with its last download. Core counts after the
 *   file, from the row it read before: parallel requests could each be served past the limit and lose counts, and a
 *   status changed meanwhile was written back. So a download cut off mid-way is counted here; one that fails before
 *   anything is sent is given back (`release`).
 * - **A URL link is served only when `catalog/downloadable/shubo_serve_url_links` is on** (off by default). Core's
 *   helper fetches the URL with `get_headers()` and the http stream wrapper, which follow redirects, and takes a
 *   redirect's `Location` as the resource, so the linked host decides what Magento reads and passes on. When a shop
 *   turns it on, the link's URL and the first redirect's `Location` must be http or https on the downloadable domains.
 * - The file is always an attachment with `nosniff` (core follows the store's Content-Disposition setting), and
 *   `Cache-Control` is `private, no-store` (core: `must-revalidate`).
 */
class LinkDownload
{
    public const URL_LINKS_PATH = 'catalog/downloadable/shubo_serve_url_links';

    /** The helper of the prepared link: a new one per link, since it keeps its open handle. */
    private ?DownloadHelper $helper = null;

    public function __construct(
        private readonly DownloadHelperFactory $helperFactory,
        private readonly FileHelper $fileHelper,
        private readonly Link $link,
        private readonly DomainValidator $domains,
        private readonly ResourceConnection $resource,
        private readonly ScopeConfigInterface $config
    ) {
    }

    /**
     * Prepares the helper for the link's resource and opens it, so a missing file fails before anything is counted
     * or sent (core's `setResource`, which also refuses a file path with "../").
     *
     * @throws DownloadRefused for a URL link while URL links are off
     * @throws \Exception when the link has no resource Magento can read
     */
    public function prepare(Item $item): void
    {
        $this->helper = $this->helperFactory->create();
        if ($item->getLinkType() === CoreDownload::LINK_TYPE_URL) {
            if (!$this->config->isSetFlag(self::URL_LINKS_PATH, ScopeInterface::SCOPE_STORE)) {
                throw new DownloadRefused(LinkAccess::UNAVAILABLE);
            }
            $url = (string) $item->getLinkUrl();
            $this->checkUrl($url);
            $this->helper->setResource($url, CoreDownload::LINK_TYPE_URL);
            // The helper took the first redirect's Location in the link's place: that address must pass too.
            $this->checkUrl($this->helper->resource());
        } elseif ($item->getLinkType() === CoreDownload::LINK_TYPE_FILE) {
            $this->helper->setResource(
                $this->fileHelper->getFilePath($this->link->getBasePath(), (string) $item->getLinkFile()),
                CoreDownload::LINK_TYPE_FILE
            );
        } else {
            throw new \InvalidArgumentException('The purchased link has no download type.');
        }
        $this->helper->getFilename();
    }

    /**
     * A URL Magento may read for a URL link: http or https, on a host of the store's downloadable domains (the list
     * `downloadable:domains:add` keeps, which core checks only when the link is saved).
     *
     * @throws \InvalidArgumentException
     */
    private function checkUrl(string $url): void
    {
        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
        if (!in_array($scheme, ['http', 'https'], true) || !$this->domains->isValid($url)) {
            throw new \InvalidArgumentException('The purchased link\'s URL is not on the downloadable domains.');
        }
    }

    /**
     * Takes one download of the customer's link, atomically: one UPDATE that passes only while the link is
     * `available`, belongs to the customer and has a download left (or no limit), adds one to the stored count and
     * sets `expired` when that was the last one. Answers whether it took one; two requests for the last download
     * cannot both pass.
     */
    public function claim(Item $item, int $customerId): bool
    {
        $connection = $this->resource->getConnection();
        $purchased = $connection->select()
            ->from($this->resource->getTableName('downloadable_link_purchased'), ['purchased_id'])
            ->where('customer_id = ?', $customerId);
        $changed = $connection->update(
            $this->resource->getTableName('downloadable_link_purchased_item'),
            [
                // Before the count in the SET list, so it reads the count as it was.
                'status' => new Expression(sprintf(
                    'IF(number_of_downloads_bought > 0 AND number_of_downloads_used + 1 >= number_of_downloads_bought,'
                    . ' %s, status)',
                    $connection->quote(Item::LINK_STATUS_EXPIRED)
                )),
                'number_of_downloads_used' => new Expression('number_of_downloads_used + 1'),
            ],
            [
                'item_id = ?' => (int) $item->getId(),
                'status = ?' => Item::LINK_STATUS_AVAILABLE,
                '(number_of_downloads_bought = 0 OR number_of_downloads_used < number_of_downloads_bought)',
                'purchased_id IN (?)' => $purchased,
            ]
        );
        return $changed === 1;
    }

    /**
     * Gives back a download claimed for a file that then could not be sent at all. The link is made available again
     * only from the state this claim's own expiry leaves (`expired` with every download used); an expiry that came
     * otherwise meanwhile (a refund, a cancellation, an admin) stays.
     */
    public function release(Item $item): void
    {
        $connection = $this->resource->getConnection();
        $connection->update(
            $this->resource->getTableName('downloadable_link_purchased_item'),
            [
                // Before the count in the SET list, so it reads the count as it was.
                'status' => new Expression(sprintf(
                    'IF(status = %s AND number_of_downloads_bought > 0'
                    . ' AND number_of_downloads_used = number_of_downloads_bought, %s, status)',
                    $connection->quote(Item::LINK_STATUS_EXPIRED),
                    $connection->quote(Item::LINK_STATUS_AVAILABLE)
                )),
                'number_of_downloads_used' => new Expression('number_of_downloads_used - 1'),
            ],
            ['item_id = ?' => (int) $item->getId(), 'number_of_downloads_used > 0']
        );
    }

    /** Sends the headers and the body of the prepared link. */
    public function send(HttpResponse $response): void
    {
        if ($this->helper === null) {
            throw new \LogicException('LinkDownload::send() before prepare().');
        }
        $fileName = str_replace(['"', "\r", "\n", '\\'], '', (string) $this->helper->getFilename());
        $response->setHttpResponseCode(200)
            ->setHeader('Pragma', 'public', true)
            ->setHeader('Cache-Control', 'private, no-store', true)
            ->setHeader('Content-Type', (string) $this->helper->getContentType(), true)
            ->setHeader('X-Content-Type-Options', 'nosniff', true)
            ->setHeader('Content-Disposition', Mime::DISPOSITION_ATTACHMENT . '; filename="' . $fileName . '"', true);
        try {
            $size = $this->helper->getFileSize();
        } catch (\Throwable) {
            // A URL link whose server sent no length.
            $size = null;
        }
        if ($size) {
            $response->setHeader('Content-Length', (string) $size, true);
        }
        $response->clearBody();
        $response->sendHeaders();
        $this->helper->output();
    }
}
