<?php
declare(strict_types=1);

namespace Shubo\HeadlessGraphQl\Test\Integration;

use Laminas\Http\Headers;
use Magento\Framework\App\Request\Http;
use Magento\Framework\GraphQl\Schema\Type\TypeRegistry;
use Magento\Framework\ObjectManagerInterface;
use Magento\GraphQl\Controller\GraphQl;
use Magento\Quote\Api\CartRepositoryInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\QuoteFactory;
use Magento\Quote\Model\QuoteIdMaskFactory;
use Magento\TestFramework\Helper\Bootstrap;
use PHPUnit\Framework\TestCase;

/**
 * `orderByCartId` through Magento's GraphQL controller (spec 08 section 5): the schema and resolver wired, a guest's
 * cart with no order answers NOT_PLACED, also once it is no longer active, and an unknown ID is refused as core's
 * `cart` refuses it. The answer with an order is the browser tests' (a real placement against Magento).
 *
 * @magentoAppArea graphql
 * @magentoDbIsolation enabled
 */
class OrderByCartIdTest extends TestCase
{
    private ObjectManagerInterface $om;

    protected function setUp(): void
    {
        $this->om = Bootstrap::getObjectManager();
    }

    private function guestCart(bool $active): string
    {
        /** @var Quote $quote */
        $quote = $this->om->create(QuoteFactory::class)->create();
        $quote->setStoreId(1);
        $quote->setIsActive($active);
        $this->om->get(CartRepositoryInterface::class)->save($quote);
        $mask = $this->om->create(QuoteIdMaskFactory::class)->create();
        $mask->setQuoteId((int) $quote->getId());
        $mask->save();
        return (string) $mask->getMaskedId();
    }

    /**
     * @return array{data?: array<string, mixed>, errors?: list<array<string, mixed>>}
     */
    private function ask(string $cartId): array
    {
        $this->om->get(TypeRegistry::class)->_resetState();
        $request = $this->om->create(Http::class);
        $request->setPathInfo('/graphql');
        $request->setMethod('POST');
        $request->setContent(json_encode([
            'query' => 'query Order($cartId: String!) { orderByCartId(cart_id: $cartId) { status order { number token } } }',
            'variables' => ['cartId' => $cartId],
        ], JSON_THROW_ON_ERROR));
        $request->setHeaders($this->om->create(Headers::class)->addHeaders(['Content-Type' => 'application/json']));
        $response = $this->om->create(GraphQl::class)->dispatch($request);
        return json_decode((string) $response->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }

    public function testAGuestCartWithoutAnOrderIsNotPlaced(): void
    {
        foreach ([true, false] as $active) {
            $output = $this->ask($this->guestCart($active));
            $this->assertSame(
                ['status' => 'NOT_PLACED', 'order' => null],
                $output['data']['orderByCartId'] ?? null,
                json_encode($output)
            );
        }
    }

    public function testAnUnknownCartIsRefused(): void
    {
        $output = $this->ask('shubo-it-unknown-cart-' . bin2hex(random_bytes(4)));
        $this->assertSame('graphql-no-such-entity', $output['errors'][0]['extensions']['category'] ?? null, json_encode($output));
    }
}
