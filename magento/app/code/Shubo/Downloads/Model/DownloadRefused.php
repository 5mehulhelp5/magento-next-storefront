<?php
declare(strict_types=1);

namespace Shubo\Downloads\Model;

/**
 * Why a purchased link is not downloaded now. The reason is one of LinkAccess's constants; the endpoint answers it
 * as a status and a header the storefront reads.
 */
class DownloadRefused extends \RuntimeException
{
    public function __construct(public readonly string $reason)
    {
        parent::__construct("Download refused: $reason");
    }
}
