<?php
declare(strict_types=1);

namespace Shubo\Downloads\Model;

/**
 * Magento's download helper, telling which resource it will read: for a URL link, `setResource()` asks the URL for
 * its headers and takes the `Location` it answers in its place (2.4.9), so the address actually read can differ
 * from the link's. LinkDownload checks that address too.
 */
class DownloadHelper extends \Magento\Downloadable\Helper\Download
{
    /** The resource the helper will read, after `setResource()`. */
    public function resource(): string
    {
        return (string) $this->_resourceFile;
    }
}
