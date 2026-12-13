<?php
declare(strict_types=1);

namespace Shubo\Downloads\Test\Unit\Model;

use Magento\Authorization\Model\UserContextInterface;
use Magento\Framework\Exception\AuthorizationException;
use Magento\Integration\Api\Data\UserToken;
use Magento\Integration\Api\Data\UserTokenDataInterface;
use Magento\Integration\Api\Exception\UserTokenException;
use Magento\Integration\Api\UserTokenReaderInterface;
use Magento\Integration\Api\UserTokenValidatorInterface;
use PHPUnit\Framework\TestCase;
use Shubo\Downloads\Model\CustomerToken;

class CustomerTokenTest extends TestCase
{
    private function token(int $type, int $id): UserToken
    {
        $user = $this->createMock(UserContextInterface::class);
        $user->method('getUserType')->willReturn($type);
        $user->method('getUserId')->willReturn($id);
        return new UserToken($user, $this->createMock(UserTokenDataInterface::class));
    }

    private function subject(?UserToken $token, bool $valid = true): CustomerToken
    {
        $reader = $this->createMock(UserTokenReaderInterface::class);
        if ($token === null) {
            $reader->method('read')->willThrowException(new UserTokenException(__('bad')));
        } else {
            $reader->method('read')->willReturn($token);
        }
        $validator = $this->createMock(UserTokenValidatorInterface::class);
        if (!$valid) {
            $validator->method('validate')->willThrowException(new AuthorizationException(__('revoked')));
        }
        return new CustomerToken($reader, $validator);
    }

    public function testACustomersTokenNamesTheCustomer(): void
    {
        $subject = $this->subject($this->token(UserContextInterface::USER_TYPE_CUSTOMER, 42));
        $this->assertSame(42, $subject->customerId('Bearer abc.def'));
        $this->assertSame(42, $subject->customerId('bearer abc.def'));
    }

    public function testNoHeaderOrAnotherSchemeNamesNobody(): void
    {
        $subject = $this->subject($this->token(UserContextInterface::USER_TYPE_CUSTOMER, 42));
        $this->assertNull($subject->customerId(null));
        $this->assertNull($subject->customerId(''));
        $this->assertNull($subject->customerId('Basic abc'));
        $this->assertNull($subject->customerId('Bearer a b'));
    }

    public function testATokenMagentoDoesNotTakeNamesNobody(): void
    {
        $this->assertNull($this->subject(null)->customerId('Bearer abc'));
        $this->assertNull(
            $this->subject($this->token(UserContextInterface::USER_TYPE_CUSTOMER, 42), false)->customerId('Bearer abc')
        );
    }

    public function testAnAdminsTokenNamesNobody(): void
    {
        $this->assertNull($this->subject($this->token(UserContextInterface::USER_TYPE_ADMIN, 1))->customerId('Bearer a'));
        $this->assertNull(
            $this->subject($this->token(UserContextInterface::USER_TYPE_INTEGRATION, 1))->customerId('Bearer a')
        );
    }
}
