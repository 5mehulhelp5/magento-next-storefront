<?php
declare(strict_types=1);

namespace Shubo\Downloads\Model;

use Magento\Downloadable\Helper\Download as CoreDownload;
use Magento\Downloadable\Model\Url\DomainValidator;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\DB\Sql\Expression;
use Magento\Downloadable\Helper\File as FileHelper;
use Magento\Downloadable\Model\Link;
use Magento\Downloadable\Model\Link\Purchased\Item;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\HTTP\Mime;

/**
 * Sends a purchased link's file and counts the download, as `Magento\Downloadable\Controller\Download\Link::execute()`
 * and its parent's `_processDownload()` do (2.4.9): the resource is the file under `downloadable/files/links` in
 * pub/media for a file link, or the link's URL for a URL link, which Magento's download helper reads and passes on
 * (so the storefront never sees the URL, as on Magento's own page); the count goes up by one after the whole body
 * was written, and the link becomes `expired` when that was its last download.
 *
 * Two differences from core: the file is always an attachment (core uses the store's "Use Content-Disposition"
 * setting, `inline` included), and `Cache-Control` is `private, no-store` (core: `must-revalidate`), since the answer
 * belongs to one customer.
 */
class LinkDownload
{
    /** The helper of the prepared link: a new one per link, since it keeps its open handle. */
    private ?DownloadHelper $helper = null;

    public function __construct(
        private readonly DownloadHelperFactory $helperFactory,
        private readonly FileHelper $fileHelper,
        private readonly Link $link,
        private readonly DomainValidator $domains,
        private readonly ResourceConnection $resource
    ) {
    }

    /**
     * Prepares the helper for the link's resource (core's `setResource`, which also checks a file path for "../").
     *
     * @throws \Exception when the link has no resource Magento can read
     */
    public function prepare(Item $item): void
    {
        $this->helper = $this->helperFactory->create();
        if ($item->getLinkType() === CoreDownload::LINK_TYPE_URL) {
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
        // Opens the file (or the URL) now, so a missing one fails before anything is sent.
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
     * Sends the headers and the body of the prepared link, then counts the download. Nothing is counted when the
     * body could not be written to the end.
     */
    public function send(Item $item, HttpResponse $response): void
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
        $this->count($item);
    }

    /**
     * One more download used; the download that uses the last one expires the link: core's count, made atomic. One
     * UPDATE that adds to the stored count, so two downloads at once are both counted, and that sets `expired` only
     * from the stored row, so a status changed while the file was streaming (a refund) is not written back.
     */
    public function count(Item $item): void
    {
        $connection = $this->resource->getConnection();
        $connection->update(
            $this->resource->getTableName('downloadable_link_purchased_item'),
            [
                // Before the count in the SET list, so it reads the count as it was.
                'status' => new Expression(sprintf(
                    'IF(number_of_downloads_bought > 0 AND number_of_downloads_used + 1 >= number_of_downloads_bought'
                    . ' AND status = %s, %s, status)',
                    $connection->quote(Item::LINK_STATUS_AVAILABLE),
                    $connection->quote(Item::LINK_STATUS_EXPIRED)
                )),
                'number_of_downloads_used' => new Expression('number_of_downloads_used + 1'),
            ],
            ['item_id = ?' => (int) $item->getId()]
        );
    }
}
