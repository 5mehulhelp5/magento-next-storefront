<?php
declare(strict_types=1);

namespace Shubo\Downloads\Test\Integration;

use Laminas\Http\Headers;
use Magento\Customer\Test\Fixture\Customer as CustomerFixture;
use Magento\Downloadable\Model\Link\Purchased\Item;
use Magento\Downloadable\Model\Link\Purchased\ItemFactory;
use Magento\Framework\App\Config\MutableScopeConfigInterface;
use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Filesystem;
use Magento\Integration\Api\CustomerTokenServiceInterface;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Fixture\DataFixture;
use Magento\TestFramework\Fixture\DataFixtureStorage;
use Magento\TestFramework\Fixture\DataFixtureStorageManager;
use Magento\TestFramework\Fixture\DbIsolation;
use Magento\TestFramework\Helper\Bootstrap;
use PHPUnit\Framework\TestCase;
use Shubo\Downloads\Controller\Link\Download;
use Shubo\Downloads\Model\DownloadRefused;
use Shubo\Downloads\Model\LinkAccess;
use Shubo\Downloads\Model\LinkDownload;
use Shubo\Downloads\Model\PurchasedLinks;

/**
 * The purchased-link endpoint's rules against the test database (D-177): the rows Magento writes when an order with
 * a downloadable product is placed, written here directly, and a file under pub/media's `downloadable/files/links`.
 * The happy path streams through LinkDownload; the controller itself ends with `exit`, as core's does, so its
 * refusals are dispatched here and its 200 is the browser test's (`tests/e2e/magento/downloads.spec.ts`).
 */
#[AppArea('frontend')]
#[DbIsolation(true)]
class PurchasedDownloadsTest extends TestCase
{
    private const PASSWORD = 'Shubo-downloads-1';

    private const FILE = '/s/h/shubo-it-download.txt';

    private const CONTENT = "Shubo_Downloads integration test file\n";

    private DataFixtureStorage $fixtures;

    protected function setUp(): void
    {
        $this->fixtures = DataFixtureStorageManager::getStorage();
        Bootstrap::getObjectManager()->get(Filesystem::class)->getDirectoryWrite(DirectoryList::MEDIA)
            ->writeFile('downloadable/files/links' . self::FILE, self::CONTENT);
    }

    protected function tearDown(): void
    {
        Bootstrap::getObjectManager()->get(Filesystem::class)->getDirectoryWrite(DirectoryList::MEDIA)
            ->delete('downloadable/files/links' . self::FILE);
    }

    private function customerId(string $name): int
    {
        return (int) $this->fixtures->get($name)->getId();
    }

    private function token(string $name): string
    {
        return Bootstrap::getObjectManager()->get(CustomerTokenServiceInterface::class)
            ->createCustomerAccessToken($this->fixtures->get($name)->getEmail(), self::PASSWORD);
    }

    /** A purchased link as Magento writes one for an order's downloadable item. Answers its key. */
    private function addLink(
        ?int $customerId,
        string $status,
        int $bought,
        int $used,
        string $title = 'Pattern',
        ?string $url = null
    ): string {
        $resource = Bootstrap::getObjectManager()->get(ResourceConnection::class);
        $connection = $resource->getConnection();
        $connection->insert($resource->getTableName('downloadable_link_purchased'), [
            'order_id' => null,
            'order_increment_id' => '000000901',
            'order_item_id' => 0,
            'customer_id' => $customerId,
            'product_name' => 'Shubo IT Download',
            'product_sku' => 'shubo-it-download',
            'link_section_title' => 'Files',
        ]);
        $purchasedId = (int) $connection->lastInsertId();
        $hash = strtr(base64_encode(uniqid('shubo-it', true)), '+/=', '-_,');
        $connection->insert($resource->getTableName('downloadable_link_purchased_item'), [
            'purchased_id' => $purchasedId,
            'order_item_id' => null,
            'product_id' => 0,
            'link_hash' => $hash,
            'number_of_downloads_bought' => $bought,
            'number_of_downloads_used' => $used,
            'link_id' => 0,
            'link_title' => $title,
            'is_shareable' => 0,
            'link_file' => $url === null ? self::FILE : null,
            'link_url' => $url,
            'link_type' => $url === null ? 'file' : 'url',
            'status' => $status,
        ]);
        return $hash;
    }

    private function item(string $hash): Item
    {
        return Bootstrap::getObjectManager()->create(ItemFactory::class)->create()->load($hash, 'link_hash');
    }

    private function refusal(int $customerId, string $hash): ?string
    {
        try {
            Bootstrap::getObjectManager()->create(PurchasedLinks::class)->find($customerId, $hash);
            return null;
        } catch (DownloadRefused $refused) {
            return $refused->reason;
        }
    }

    /**
     * The controller's answer to a POST with this key and authorization.
     *
     * @return array{int, ?string}
     */
    private function dispatch(?string $authorization, string $hash): array
    {
        $om = Bootstrap::getObjectManager();
        $request = $om->create(HttpRequest::class);
        $request->setMethod('POST');
        $request->setPostValue('id', $hash);
        $headers = $om->create(Headers::class);
        if ($authorization !== null) {
            $headers->addHeaders(['Authorization' => $authorization]);
        }
        $request->setHeaders($headers);
        $response = $om->create(HttpResponse::class);
        $result = $om->create(Download::class, ['request' => $request, 'response' => $response])->execute();
        $this->assertInstanceOf(Raw::class, $result);
        $result->renderResult($response);
        $cache = $response->getHeader('Cache-Control');
        $this->assertStringContainsString('no-store', $cache ? $cache->getFieldValue() : '');
        $refused = $response->getHeader('X-Shubo-Download-Refused');
        return [$response->getHttpResponseCode(), $refused ? $refused->getFieldValue() : null];
    }

    #[
        DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner'),
        DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'other'),
    ]
    public function testAnotherCustomersLinkIsNotFound(): void
    {
        $hash = $this->addLink($this->customerId('owner'), 'available', 0, 0);
        $this->assertSame(LinkAccess::MISSING, $this->refusal($this->customerId('other'), $hash));
        $this->assertSame([404, null], $this->dispatch('Bearer ' . $this->token('other'), $hash));
        $this->assertSame(0, (int) $this->item($hash)->getNumberOfDownloadsUsed());
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testAGuestGetsNoFile(): void
    {
        $hash = $this->addLink($this->customerId('owner'), 'available', 0, 0);
        $this->assertSame([401, null], $this->dispatch(null, $hash));
        $this->assertSame([401, null], $this->dispatch('Bearer not-a-token', $hash));
        // A guest order's link is nobody's here, whatever its key.
        $guest = $this->addLink(null, 'available', 0, 0);
        $this->assertSame([404, null], $this->dispatch('Bearer ' . $this->token('owner'), $guest));
        $this->assertSame(0, (int) $this->item($hash)->getNumberOfDownloadsUsed());
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testARevokedTokenGetsNoFile(): void
    {
        $hash = $this->addLink($this->customerId('owner'), 'available', 0, 0);
        $token = $this->token('owner');
        Bootstrap::getObjectManager()->get(CustomerTokenServiceInterface::class)
            ->revokeCustomerAccessToken($this->customerId('owner'));
        $this->assertSame([401, null], $this->dispatch('Bearer ' . $token, $hash));
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testALinkWithNoDownloadsLeftIsRefused(): void
    {
        $spent = $this->addLink($this->customerId('owner'), 'available', 2, 2);
        $expired = $this->addLink($this->customerId('owner'), 'expired', 2, 2);
        $token = 'Bearer ' . $this->token('owner');
        $this->assertSame([403, LinkAccess::EXPIRED], $this->dispatch($token, $spent));
        $this->assertSame([403, LinkAccess::EXPIRED], $this->dispatch($token, $expired));
        $this->assertSame(2, (int) $this->item($spent)->getNumberOfDownloadsUsed());
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testALinkOfAnOrderNotYetPaidIsRefused(): void
    {
        $pending = $this->addLink($this->customerId('owner'), 'pending', 0, 0);
        $payment = $this->addLink($this->customerId('owner'), 'pending_payment', 0, 0);
        $token = 'Bearer ' . $this->token('owner');
        $this->assertSame([403, LinkAccess::PENDING], $this->dispatch($token, $pending));
        $this->assertSame([403, LinkAccess::PENDING], $this->dispatch($token, $payment));
        $this->assertSame(0, (int) $this->item($pending)->getNumberOfDownloadsUsed());
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testAKeyThatIsNoLinkIsNotFound(): void
    {
        $token = 'Bearer ' . $this->token('owner');
        $this->assertSame([404, null], $this->dispatch($token, 'no-such-link'));
        $this->assertSame([404, null], $this->dispatch($token, '../../etc/env.php'));
        $this->assertSame([404, null], $this->dispatch($token, ''));
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testTheOwnersDownloadIsCountedAndStreamed(): void
    {
        $om = Bootstrap::getObjectManager();
        $owner = $this->customerId('owner');
        $hash = $this->addLink($owner, 'available', 3, 1);
        $item = $om->create(PurchasedLinks::class)->find($owner, $hash);
        $download = $om->create(LinkDownload::class);
        $download->prepare($item);
        $this->assertTrue($download->claim($item, $owner));
        $response = $om->create(HttpResponse::class);
        ob_start();
        try {
            $download->send($response);
        } finally {
            $body = ob_get_clean();
        }
        $this->assertSame(self::CONTENT, $body);
        $this->assertSame(200, $response->getHttpResponseCode());
        $this->assertSame(
            'attachment; filename="shubo-it-download.txt"',
            $response->getHeader('Content-Disposition')->getFieldValue()
        );
        $this->assertSame('nosniff', $response->getHeader('X-Content-Type-Options')->getFieldValue());
        $cache = $response->getHeader('Cache-Control')->getFieldValue();
        $this->assertStringContainsString('private', $cache);
        $this->assertStringContainsString('no-store', $cache);
        $this->assertSame((string) strlen(self::CONTENT), $response->getHeader('Content-Length')->getFieldValue());
        $saved = $this->item($hash);
        $this->assertSame(2, (int) $saved->getNumberOfDownloadsUsed());
        $this->assertSame('available', $saved->getStatus());

        // The last download expires the link in the same step; nothing more can be taken.
        $this->assertTrue($download->claim($saved, $owner));
        $last = $this->item($hash);
        $this->assertSame(3, (int) $last->getNumberOfDownloadsUsed());
        $this->assertSame('expired', $last->getStatus());
        $this->assertFalse($download->claim($last, $owner));
        $this->assertSame(LinkAccess::EXPIRED, $this->refusal($owner, $hash));
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testALinkWithNoLimitStaysAvailable(): void
    {
        $owner = $this->customerId('owner');
        $hash = $this->addLink($owner, 'available', 0, 5);
        $this->assertTrue(Bootstrap::getObjectManager()->create(LinkDownload::class)->claim($this->item($hash), $owner));
        $saved = $this->item($hash);
        $this->assertSame(6, (int) $saved->getNumberOfDownloadsUsed());
        $this->assertSame('available', $saved->getStatus());
        $this->assertNull($this->refusal($owner, $hash));
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testTwoRequestsForTheLastDownloadServeOne(): void
    {
        $owner = $this->customerId('owner');
        $hash = $this->addLink($owner, 'available', 2, 1);
        $download = Bootstrap::getObjectManager()->create(LinkDownload::class);
        // Both requests read the link, with one download left, before either took it.
        $first = $this->item($hash);
        $second = $this->item($hash);
        $this->assertTrue($download->claim($first, $owner));
        $this->assertFalse($download->claim($second, $owner));
        $saved = $this->item($hash);
        $this->assertSame(2, (int) $saved->getNumberOfDownloadsUsed());
        $this->assertSame('expired', $saved->getStatus());
    }

    #[
        DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner'),
        DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'other'),
    ]
    public function testAClaimNeedsTheLinkAsItIsNowAndItsOwner(): void
    {
        $owner = $this->customerId('owner');
        $hash = $this->addLink($owner, 'available', 0, 0);
        $download = Bootstrap::getObjectManager()->create(LinkDownload::class);
        $read = $this->item($hash);
        $this->assertFalse($download->claim($read, $this->customerId('other')));
        // A refund while the request ran: the link is no longer available, and stays so.
        $resource = Bootstrap::getObjectManager()->get(ResourceConnection::class);
        $resource->getConnection()->update(
            $resource->getTableName('downloadable_link_purchased_item'),
            ['status' => 'expired'],
            ['link_hash = ?' => $hash]
        );
        $this->assertFalse($download->claim($read, $owner));
        $saved = $this->item($hash);
        $this->assertSame(0, (int) $saved->getNumberOfDownloadsUsed());
        $this->assertSame('expired', $saved->getStatus());
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testAReleaseGivesTheDownloadBack(): void
    {
        $owner = $this->customerId('owner');
        $hash = $this->addLink($owner, 'available', 1, 0);
        $download = Bootstrap::getObjectManager()->create(LinkDownload::class);
        $this->assertTrue($download->claim($this->item($hash), $owner));
        $this->assertSame('expired', $this->item($hash)->getStatus());
        $download->release($this->item($hash));
        $saved = $this->item($hash);
        $this->assertSame(0, (int) $saved->getNumberOfDownloadsUsed());
        $this->assertSame('available', $saved->getStatus());
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testAReleaseKeepsAnExpiryThatCameOtherwise(): void
    {
        $owner = $this->customerId('owner');
        $hash = $this->addLink($owner, 'available', 5, 1);
        $download = Bootstrap::getObjectManager()->create(LinkDownload::class);
        $this->assertTrue($download->claim($this->item($hash), $owner));
        // A refund while the file failed to send: the link is expired with downloads left.
        $resource = Bootstrap::getObjectManager()->get(ResourceConnection::class);
        $resource->getConnection()->update(
            $resource->getTableName('downloadable_link_purchased_item'),
            ['status' => 'expired'],
            ['link_hash = ?' => $hash]
        );
        $download->release($this->item($hash));
        $saved = $this->item($hash);
        $this->assertSame(1, (int) $saved->getNumberOfDownloadsUsed());
        $this->assertSame('expired', $saved->getStatus());
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testAUrlLinkIsNotServedWhileUrlLinksAreOff(): void
    {
        // The default, whatever ran before: no test leaves the setting changed.
        $this->assertFalse(
            Bootstrap::getObjectManager()->get(\Magento\Framework\App\Config\ScopeConfigInterface::class)
                ->isSetFlag(LinkDownload::URL_LINKS_PATH, \Magento\Store\Model\ScopeInterface::SCOPE_STORE)
        );
        $hash = $this->addLink($this->customerId('owner'), 'available', 0, 0, 'Pattern', 'https://example.com/a.pdf');
        $this->assertSame(
            [403, LinkAccess::UNAVAILABLE],
            $this->dispatch('Bearer ' . $this->token('owner'), $hash)
        );
        $this->assertSame(0, (int) $this->item($hash)->getNumberOfDownloadsUsed());
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'owner')]
    public function testAUrlLinkOffTheDownloadableDomainsIsNotRead(): void
    {
        $config = Bootstrap::getObjectManager()->get(MutableScopeConfigInterface::class);
        $before = [
            'default' => $config->getValue(LinkDownload::URL_LINKS_PATH, 'default'),
            'store' => $config->getValue(LinkDownload::URL_LINKS_PATH, 'store', 'default'),
        ];
        $config->setValue(LinkDownload::URL_LINKS_PATH, 1, 'default');
        $config->setValue(LinkDownload::URL_LINKS_PATH, 1, 'store', 'default');
        try {
            $this->assertUrlLinkOffTheDomainsIsNotRead();
        } finally {
            // Put back what was there, not a value of this test's choosing.
            $config->setValue(LinkDownload::URL_LINKS_PATH, $before['default'], 'default');
            $config->setValue(LinkDownload::URL_LINKS_PATH, $before['store'], 'store', 'default');
        }
    }

    private function assertUrlLinkOffTheDomainsIsNotRead(): void
    {
        $hash = $this->addLink(
            $this->customerId('owner'),
            'available',
            0,
            0,
            'Pattern',
            'http://169.254.169.254/latest/meta-data/'
        );
        $this->assertSame([503, null], $this->dispatch('Bearer ' . $this->token('owner'), $hash));
        $this->assertSame(0, (int) $this->item($hash)->getNumberOfDownloadsUsed());
    }
}
