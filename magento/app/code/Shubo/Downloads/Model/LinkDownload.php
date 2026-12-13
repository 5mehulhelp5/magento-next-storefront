<?php
declare(strict_types=1);

namespace Shubo\Downloads\Model;

use Magento\Downloadable\Helper\Download as DownloadHelper;
use Magento\Downloadable\Helper\DownloadFactory as DownloadHelperFactory;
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
        private readonly Link $link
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
        if ($item->getLinkType() === DownloadHelper::LINK_TYPE_URL) {
            $this->helper->setResource((string) $item->getLinkUrl(), DownloadHelper::LINK_TYPE_URL);
        } elseif ($item->getLinkType() === DownloadHelper::LINK_TYPE_FILE) {
            $this->helper->setResource(
                $this->fileHelper->getFilePath($this->link->getBasePath(), (string) $item->getLinkFile()),
                DownloadHelper::LINK_TYPE_FILE
            );
        } else {
            throw new \InvalidArgumentException('The purchased link has no download type.');
        }
        // Opens the file (or the URL) now, so a missing one fails before anything is sent.
        $this->helper->getFilename();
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

    /** One more download used; the last one expires the link. Core's count, line for line. */
    public function count(Item $item): void
    {
        $bought = (int) $item->getNumberOfDownloadsBought();
        $left = $bought - (int) $item->getNumberOfDownloadsUsed();
        $item->setNumberOfDownloadsUsed((int) $item->getNumberOfDownloadsUsed() + 1);
        if ($bought !== 0 && !($left - 1)) {
            $item->setStatus(Item::LINK_STATUS_EXPIRED);
        }
        $item->save();
    }
}
