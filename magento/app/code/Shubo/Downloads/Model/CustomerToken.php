<?php
declare(strict_types=1);

namespace Shubo\Downloads\Model;

use Magento\Authorization\Model\UserContextInterface;
use Magento\Framework\Exception\AuthorizationException;
use Magento\Integration\Api\Exception\UserTokenException;
use Magento\Integration\Api\UserTokenReaderInterface;
use Magento\Integration\Api\UserTokenValidatorInterface;

/**
 * The customer an `Authorization: Bearer <token>` header names, read and validated as Magento's web API reads it
 * (`Magento\Webapi\Model\Authorization\TokenUserContext::processRequest()`, 2.4.9): the reader, then the validator,
 * which refuses an expired or revoked token. Only a customer's token counts; an admin's or an integration's does not.
 */
class CustomerToken
{
    public function __construct(
        private readonly UserTokenReaderInterface $reader,
        private readonly UserTokenValidatorInterface $validator
    ) {
    }

    /** The customer's ID, or null for no header, a malformed one, or a token Magento does not take. */
    public function customerId(?string $authorization): ?int
    {
        if ($authorization === null || !preg_match('/^Bearer ([^\s]+)$/i', trim($authorization), $match)) {
            return null;
        }
        try {
            $token = $this->reader->read($match[1]);
            $this->validator->validate($token);
        } catch (UserTokenException | AuthorizationException) {
            return null;
        }
        $context = $token->getUserContext();
        if ((int) $context->getUserType() !== UserContextInterface::USER_TYPE_CUSTOMER) {
            return null;
        }
        $id = (int) $context->getUserId();
        return $id > 0 ? $id : null;
    }
}
