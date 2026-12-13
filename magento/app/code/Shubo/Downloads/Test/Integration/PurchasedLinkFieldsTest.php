<?php
declare(strict_types=1);

namespace Shubo\Downloads\Test\Integration;

use Laminas\Http\Headers;
use Magento\Customer\Test\Fixture\Customer as CustomerFixture;
use Magento\Framework\App\Request\Http;
use Magento\Framework\App\ResourceConnection;
use Magento\GraphQl\Controller\GraphQl;
use Magento\Integration\Api\CustomerTokenServiceInterface;
use Magento\TestFramework\Fixture\AppArea;
use Magento\TestFramework\Fixture\DataFixture;
use Magento\TestFramework\Fixture\DataFixtureStorage;
use Magento\TestFramework\Fixture\DataFixtureStorageManager;
use Magento\TestFramework\Fixture\DbIsolation;
use Magento\TestFramework\Helper\Bootstrap;
use PHPUnit\Framework\TestCase;

/**
 * `customerDownloadableProducts` through Magento's GraphQL controller: each item carries its purchase's `title`,
 * `link_title` and `link_hash`, the key its `download_url` ends in (D-177).
 */
#[AppArea('graphql')]
#[DbIsolation(true)]
class PurchasedLinkFieldsTest extends TestCase
{
    private const PASSWORD = 'Shubo-downloads-1';

    private const QUERY = '{ customerDownloadableProducts { items {'
        . ' order_increment_id date status download_url remaining_downloads title link_title link_hash } } }';

    private DataFixtureStorage $fixtures;

    protected function setUp(): void
    {
        $this->fixtures = DataFixtureStorageManager::getStorage();
    }

    private function addLink(int $customerId, string $product, string $link, string $hash, string $status): void
    {
        $resource = Bootstrap::getObjectManager()->get(ResourceConnection::class);
        $connection = $resource->getConnection();
        $connection->insert($resource->getTableName('downloadable_link_purchased'), [
            'order_id' => null,
            'order_increment_id' => '000000902',
            'order_item_id' => 0,
            'customer_id' => $customerId,
            'product_name' => $product,
            'product_sku' => 'shubo-it',
        ]);
        $connection->insert($resource->getTableName('downloadable_link_purchased_item'), [
            'purchased_id' => (int) $connection->lastInsertId(),
            // No order item (the column's default, 0, would fail its foreign key).
            'order_item_id' => null,
            'link_hash' => $hash,
            'number_of_downloads_bought' => 3,
            'number_of_downloads_used' => 1,
            'link_title' => $link,
            'link_file' => '/s/h/shubo.pdf',
            'link_type' => 'file',
            'status' => $status,
        ]);
    }

    #[DataFixture(CustomerFixture::class, ['password' => self::PASSWORD], 'customer')]
    public function testEachItemCarriesItsTitlesAndKey(): void
    {
        $customer = $this->fixtures->get('customer');
        $this->addLink((int) $customer->getId(), 'Pattern A', 'Sizes 34-40', 'c2h1Ym8tYQ,,', 'available');
        $this->addLink((int) $customer->getId(), 'Pattern B', 'Instructions', 'c2h1Ym8tYg,,', 'pending');
        $om = Bootstrap::getObjectManager();
        $token = $om->get(CustomerTokenServiceInterface::class)
            ->createCustomerAccessToken($customer->getEmail(), self::PASSWORD);
        $request = $om->create(Http::class);
        $request->setPathInfo('/graphql');
        $request->setMethod('POST');
        $request->setContent(json_encode(['query' => self::QUERY]));
        $request->setHeaders($om->create(Headers::class)->addHeaders([
            'Content-Type' => 'application/json',
            'Authorization' => 'Bearer ' . $token,
        ]));
        $output = json_decode((string) $om->create(GraphQl::class)->dispatch($request)->getContent(), true);
        $this->assertArrayNotHasKey('errors', $output, json_encode($output['errors'] ?? null));
        $items = $output['data']['customerDownloadableProducts']['items'];
        usort($items, static fn (array $a, array $b) => strcmp((string) $a['link_title'], (string) $b['link_title']));
        $items = array_reverse($items);
        $this->assertSame(['Pattern A', 'Pattern B'], array_column($items, 'title'));
        $this->assertSame(['Sizes 34-40', 'Instructions'], array_column($items, 'link_title'));
        $this->assertSame(['c2h1Ym8tYQ,,', 'c2h1Ym8tYg,,'], array_column($items, 'link_hash'));
        $this->assertSame(['available', 'pending'], array_column($items, 'status'));
        $this->assertSame(['2', '2'], array_column($items, 'remaining_downloads'));
        foreach ($items as $item) {
            $this->assertStringContainsString('/downloadable/download/link/id/', $item['download_url']);
        }
    }
}
