<?php
declare(strict_types=1);

namespace Shubo\Downloads\Controller\Link;

use Magento\Framework\App\Action\HttpPostActionInterface;
use Magento\Framework\App\CsrfAwareActionInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Request\InvalidRequestException;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Psr\Log\LoggerInterface;
use Shubo\Downloads\Model\CustomerToken;
use Shubo\Downloads\Model\DownloadRefused;
use Shubo\Downloads\Model\LinkAccess;
use Shubo\Downloads\Model\LinkDownload;
use Shubo\Downloads\Model\PurchasedLinks;

/**
 * `POST /shubo-downloads/link/download` with `id=<link_hash>` and `Authorization: Bearer <customer token>`: the
 * customer's purchased link, streamed, and the download counted (spec 05 section 5, D-177). The storefront's route
 * handler is its only caller, with the origin secret, so the browser never calls Magento.
 *
 * A POST, because it counts a download, and because Varnish passes a POST and could otherwise hash a GET. No form
 * key: the caller is a server with the customer's token, and no cookie authenticates anything here.
 *
 * Answers: 200 and the file, its download counted before it is sent; 401 for no token or one Magento does not take
 * (a customer's only); 404 for a key that is not one of this customer's links; 403 with
 * `X-Shubo-Download-Refused: pending|expired|unavailable` for a link that cannot be downloaded now (a URL link while
 * URL links are off is `unavailable`); 503 when the file cannot be read, never an empty 200. Every answer is
 * `private, no-store`.
 */
class Download implements HttpPostActionInterface, CsrfAwareActionInterface
{
    public function __construct(
        private readonly RequestInterface $request,
        private readonly HttpResponse $response,
        private readonly RawFactory $rawFactory,
        private readonly CustomerToken $customerToken,
        private readonly PurchasedLinks $links,
        private readonly LinkDownload $download,
        private readonly LoggerInterface $logger
    ) {
    }

    public function execute()
    {
        /** @var HttpRequest $request */
        $request = $this->request;
        $authorization = $request->getHeader('Authorization');
        $customerId = $this->customerToken->customerId(is_string($authorization) ? $authorization : null);
        if ($customerId === null) {
            return $this->answer(401);
        }
        $hash = $request->getPost('id');
        try {
            $item = $this->links->find($customerId, is_string($hash) ? $hash : '');
        } catch (DownloadRefused $refused) {
            return $refused->reason === LinkAccess::MISSING
                ? $this->answer(404)
                : $this->answer(403, $refused->reason);
        }
        try {
            $this->download->prepare($item);
        } catch (DownloadRefused $refused) {
            return $this->answer(403, $refused->reason);
        } catch (\Throwable $error) {
            $this->logger->error('Shubo_Downloads: the purchased link has no readable file', [
                'item_id' => $item->getId(),
                'exception' => $error,
            ]);
            return $this->answer(503);
        }
        // The count is taken before the file is sent (D-177): a request that loses the race for the last
        // download, or whose link changed since it was read, is refused as the link is now.
        if (!$this->download->claim($item, $customerId)) {
            try {
                $this->links->find($customerId, (string) $hash);
            } catch (DownloadRefused $refused) {
                return $refused->reason === LinkAccess::MISSING
                    ? $this->answer(404)
                    : $this->answer(403, $refused->reason);
            }
            return $this->answer(403, LinkAccess::EXPIRED);
        }
        try {
            $this->download->send($this->response);
        } catch (\Throwable $error) {
            $this->logger->error('Shubo_Downloads: the download stopped', [
                'item_id' => $item->getId(),
                'exception' => $error,
            ]);
            // Before the headers went out nothing was sent: the download is given back and the caller told.
            // After, nothing more can be said, and the download stays counted.
            if (!headers_sent()) {
                $this->download->release($item);
                // send() may have set the file's headers (its length, its name) before it failed.
                $this->response->clearHeaders();
                return $this->answer(503);
            }
        }
        // As core's controller: the body is written, so end here rather than let Magento send a response after it.
        // phpcs:ignore Magento2.Security.LanguageConstruct.ExitUsage
        exit(0);
    }

    private function answer(int $status, ?string $reason = null): Raw
    {
        $result = $this->rawFactory->create();
        $result->setHttpResponseCode($status);
        $result->setHeader('Cache-Control', 'private, no-store', true);
        $result->setHeader('Content-Type', 'text/plain; charset=utf-8', true);
        if ($reason !== null) {
            $result->setHeader('X-Shubo-Download-Refused', $reason, true);
        }
        $result->setContents('');
        return $result;
    }

    public function createCsrfValidationException(RequestInterface $request): ?InvalidRequestException
    {
        return null;
    }

    public function validateForCsrf(RequestInterface $request): ?bool
    {
        return true;
    }
}
