<?php
declare(strict_types=1);

namespace Shubo\NorthLoomEmails\Test\Integration;

use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Customer\Model\CustomerRegistry;
use Magento\Customer\Model\EmailNotificationInterface;
use Magento\Framework\App\Config\MutableScopeConfigInterface;
use Magento\Framework\Component\ComponentRegistrar;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\View\DesignInterface;
use Magento\Newsletter\Model\SubscriberFactory;
use Magento\Sales\Api\Data\CreditmemoInterface;
use Magento\Sales\Api\Data\ShipmentInterface;
use Magento\Sales\Model\Order;
use Magento\Sales\Model\Order\Email\Sender\CreditmemoSender;
use Magento\Sales\Model\Order\Email\Sender\InvoiceSender;
use Magento\Sales\Model\Order\Email\Sender\OrderSender;
use Magento\Sales\Model\Order\Email\Sender\ShipmentSender;
use Magento\Sales\Model\Order\Shipment\TrackFactory;
use Magento\Sales\Model\OrderFactory;
use Magento\Store\Model\ScopeInterface;
use Magento\TestFramework\Helper\Bootstrap;
use Magento\TestFramework\Mail\Template\TransportBuilderMock;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The theme Shubo/north-loom: Magento's own senders with the theme selected for the store, and
 * without it (stock's e-mails, untouched).
 *
 * @magentoAppArea frontend
 * @magentoAppIsolation enabled
 * @magentoDbIsolation enabled
 */
final class EmailsTest extends TestCase
{
    private const THEME = 'Shubo/north-loom';

    /** A colour only our header sets: the vermilion of the button. */
    private const OURS = '#cf3b1d';

    private ObjectManagerInterface $objects;

    protected function setUp(): void
    {
        $this->objects = Bootstrap::getObjectManager();
        $config = $this->objects->get(MutableScopeConfigInterface::class);
        $config->setValue('general/store_information/name', 'Loom & Co', ScopeInterface::SCOPE_STORE, 'default');
        $config->setValue('general/store_information/street_line1', '1 Loom Street', ScopeInterface::SCOPE_STORE, 'default');
        $config->setValue('trans_email/ident_support/email', 'help@example.com', ScopeInterface::SCOPE_STORE, 'default');
        $config->setValue(
            'payment/checkmo/title',
            'Check by post',
            ScopeInterface::SCOPE_STORE,
            'default'
        );
    }

    /**
     * @magentoDataFixture Magento/Sales/_files/order.php
     */
    public function testNothingChangesUntilAStoreSelectsTheTheme(): void
    {
        $html = $this->sendOrder('100000001');

        self::assertStringNotContainsString(self::OURS, $html);
        self::assertStringContainsString('email-items', $html);
    }

    /**
     * @magentoDataFixture Magento/Sales/_files/order.php
     */
    public function testAGuestsOrder(): void
    {
        $this->selectTheme();

        $html = $this->sendOrder('100000001');

        $this->assertOurs($html, 'Your Loom & Co order 100000001');
        self::assertStringContainsString('Thanks for your order, firstname.', $html);
        self::assertStringContainsString('/sales/guest/view"', $html);
        self::assertStringNotContainsString('account/orders/', $html);
        self::assertStringContainsString('Simple Product', $html);
        self::assertStringContainsString('Qty 2', $html);
        self::assertMatchesRegularExpression('~Subtotal</td>.*?\$100\.00~s', $html);
        self::assertMatchesRegularExpression('~>Total</td>.*?\$100\.00~s', $html);
        self::assertStringContainsString('Check by post', $html);
        self::assertStringContainsString('1 Loom Street', $html);
        self::assertStringContainsString('because you placed an order at Loom &amp; Co.', $html);
        self::assertStringNotContainsString('Unsubscribe', $html);
    }

    /**
     * @magentoDataFixture Magento/Sales/_files/order_with_customer.php
     */
    public function testACustomersOrderWithPaymentInstructions(): void
    {
        $this->selectTheme();
        $order = $this->order('100000001');
        $order->setCustomerFirstname('Anna');
        $order->getPayment()->setMethod('banktransfer')
            ->setAdditionalInformation('method_title', 'Bank transfer')
            ->setAdditionalInformation('instructions', "IBAN: DE00 <1>\nReference: the order number");
        $order->save();

        $html = $this->sendOrder('100000001');

        $this->assertOurs($html, 'Your Loom & Co order 100000001');
        self::assertStringContainsString('Thanks for your order, Anna.', $html);
        self::assertStringContainsString('/account/orders/100000001"', $html);
        self::assertStringContainsString('Pay by bank transfer', $html);
        self::assertStringContainsString('IBAN: DE00 &lt;1&gt;<br />', $html);
    }

    /**
     * @magentoDataFixture Magento/Sales/_files/order.php
     */
    public function testAChecksPayeeAndAddressAreNamed(): void
    {
        $this->selectTheme();
        $order = $this->order('100000001');
        $order->getPayment()->setAdditionalInformation('payable_to', 'Loom Ltd')
            ->setAdditionalInformation('mailing_address', '1 Loom Street');
        $order->save();

        $html = $this->sendOrder('100000001');

        self::assertStringContainsString('Make Check payable to: Loom Ltd<br />', $html);
        self::assertStringContainsString('Send Check to: 1 Loom Street', $html);
    }

    /**
     * @magentoDataFixture Magento/Sales/_files/order_with_bundle.php
     */
    public function testABundlesParts(): void
    {
        $this->selectTheme();

        $html = $this->sendOrder('100000001');

        self::assertStringContainsString('bundle_1', $html);
        self::assertStringContainsString('5 × bundle_simple_1', $html);
    }

    /**
     * @magentoDataFixture Magento/Sales/_files/order_with_invoice_shipment_creditmemo.php
     */
    public function testAShipmentARefundAndAnInvoice(): void
    {
        $this->selectTheme();
        $order = $this->order('100000111');

        /** @var ShipmentInterface&Order\Shipment $shipment */
        $shipment = $order->getShipmentsCollection()->getFirstItem();
        $shipment->addTrack($this->objects->get(TrackFactory::class)->create()
            ->setTitle('Harbour Post')->setNumber('HP-42')->setCarrierCode('custom'))->save();
        self::assertTrue($this->objects->create(ShipmentSender::class)->send($shipment, true));
        $html = $this->sent();
        $this->assertOurs($html, 'Your order 100000111 is on its way');
        self::assertStringContainsString('Track the parcel with the number below.', $html);
        self::assertStringContainsString('Harbour Post', $html);
        self::assertStringContainsString('HP-42', $html);
        self::assertStringNotContainsString('shipping/tracking', $html);
        self::assertStringContainsString('Test item', $html);

        /** @var CreditmemoInterface&Order\Creditmemo $creditmemo */
        $creditmemo = $order->getCreditmemosCollection()->getFirstItem();
        self::assertTrue($this->objects->create(CreditmemoSender::class)->send($creditmemo, true));
        $html = $this->sent();
        $this->assertOurs($html, 'Refund for order 100000111');
        self::assertStringContainsString('Refunded subtotal', $html);
        self::assertStringContainsString('Total refunded', $html);

        // The e-mails without a board: stock's words between our header and footer.
        self::assertTrue($this->objects->create(InvoiceSender::class)
            ->send($order->getInvoiceCollection()->getFirstItem(), true));
        $html = $this->sent();
        self::assertStringContainsString('Your Invoice', $html);
        self::assertStringContainsString('Find a guest order', $html);
        self::assertStringNotContainsString('You get this email because', $html);
    }

    /**
     * @magentoDataFixture Magento/Customer/_files/customer.php
     */
    #[DataProvider('accountEmails')]
    public function testTheAccountEmails(string $type, string $subject, string $title, string $path, array $query): void
    {
        $this->selectTheme();
        $customer = $this->objects->get(CustomerRepositoryInterface::class)->get('customer@example.com');
        // The secrets the links carry, as Magento keeps them while a link is open.
        $this->objects->get(CustomerRegistry::class)->retrieveSecureData($customer->getId())
            ->setRpToken('reset-token');
        $customer->setConfirmation('confirm-key');
        $notification = $this->objects->get(EmailNotificationInterface::class);

        if ($type === 'reset') {
            $notification->passwordResetConfirmation($customer);
        } else {
            $notification->newAccount($customer, $type, '', $customer->getStoreId());
        }

        $html = $this->sent();
        $this->assertOurs($html, $subject);
        self::assertStringContainsString($title, $html);
        self::assertSame(1, preg_match('~href="([^"]*' . preg_quote($path, '~') . '[^"]*)"~', $html, $link), $path);
        parse_str((string) parse_url(html_entity_decode($link[1]), PHP_URL_QUERY), $sent);
        self::assertSame($query, array_intersect_key($sent, $query));
    }

    /**
     * @return array<string, array{string, string, string, string, array<string, string>}>
     */
    public static function accountEmails(): array
    {
        $setPassword = '/customer/account/createPassword/';
        $token = ['id' => '1', 'token' => 'reset-token'];
        $email = ['email' => 'customer@example.com'];

        return [
            'welcome' => ['registered', 'Welcome to Loom & Co', 'Welcome, John.', '/sign-in', []],
            'welcome after confirming' => ['confirmed', 'Welcome to Loom & Co', 'Welcome, John.', '/sign-in', []],
            'made by an admin' => ['registered_no_password', 'Welcome to Loom & Co', 'Welcome, John.', $setPassword, $token],
            'confirm' => ['confirmation', 'Confirm your email for Loom & Co', 'Confirm your email.', '/customer/account/confirm/', $email + ['id' => '1', 'key' => 'confirm-key']],
            'reset' => ['reset', 'Reset your Loom & Co password', 'Reset your password.', $setPassword, $email + $token],
        ];
    }

    /**
     * @magentoConfigFixture current_store newsletter/subscription/confirm 1
     * @magentoDataFixture Magento/Newsletter/_files/subscribers.php
     */
    public function testTheNewsletterConfirmation(): void
    {
        $this->selectTheme();
        $subscriber = $this->objects->get(SubscriberFactory::class)->create();
        $subscriber->subscribe('customer_confirm@example.com');

        $html = $this->sent();
        $this->assertOurs($html, 'Confirm your newsletter subscription');
        $code = '/id/' . $subscriber->getId() . '/code/' . $subscriber->getCode() . '/"';
        self::assertStringContainsString('/newsletter/subscriber/confirm' . $code, $html);
        self::assertStringContainsString('/newsletter/subscriber/unsubscribe' . $code, $html);
    }

    /**
     * The theme's copies replace these stock files while it is selected, so a Magento upgrade that
     * changes one must be read and carried over: then update its hash here.
     */
    #[DataProvider('replacedFiles')]
    public function testTheStockFilesTheThemeReplacesAreTheOnesItWasWrittenFrom(string $hash, string $module, string $file): void
    {
        $path = $this->objects->get(ComponentRegistrar::class)->getPath(ComponentRegistrar::MODULE, $module);

        self::assertSame($hash, hash_file('sha256', "$path/view/frontend/$file"), "$module $file changed");
    }

    /**
     * @return array<string, array{string, string, string}>
     */
    public static function replacedFiles(): array
    {
        $files = [
            ['7e7dc332530149ece86a1c772f05288c99cc3ce62e972d0d5c9ea75b69fb0808', 'Magento_Email', 'email/header.html'],
            ['2595e01d11cfb320fd0c8913d9a16dee8f79dfe312e01f07cd607b4ce0028ee9', 'Magento_Email', 'email/footer.html'],
            ['a6f8e60a796978581361f7636ea7786fbba4b06dfe9fef7d0aa8b474d69902e9', 'Magento_Sales', 'email/order_new.html'],
            ['6561dd449bbed29393a3b88fc589e4f2f501712a17b48425f7dce404bb6288d8', 'Magento_Sales', 'email/order_new_guest.html'],
            ['662ee7e5ea87c28c071cf74b66eed875219b4437ca77d7ff6ab0740ca4da3c92', 'Magento_Sales', 'email/shipment_new.html'],
            ['dc931e17f4be80e5b5a279a3b7129fe347573ff9e54c7a7fb3a48c4a38dfdd99', 'Magento_Sales', 'email/shipment_new_guest.html'],
            ['f32610a36a2c736d67cea683de2e6d291e5d27c7a73ba432bb58cf59a99dcfd5', 'Magento_Sales', 'email/creditmemo_new.html'],
            ['0b591453db8693410bd5e4dd0e7147246d3ad592980a78d44ce60e1b6cf7bd81', 'Magento_Sales', 'email/creditmemo_new_guest.html'],
            ['8b5860ac836d8be01e597a86ea812ab79f480b6e180ed3da4a258a48176e48df', 'Magento_Sales', 'layout/sales_email_order_items.xml'],
            ['bea124d8dd2c8af22041c9e8ec2fccfce259abb3e83759d266047206733fd8ca', 'Magento_Sales', 'layout/sales_email_order_shipment_items.xml'],
            ['105832d792f455f77ce22cf6ac48bbeba99d581ee9a540e80c9261e2115e449f', 'Magento_Sales', 'layout/sales_email_order_creditmemo_items.xml'],
            ['7c7361acee257b3829721faffa6a7e8c4ade7d67f6d81112d4088fb89e2e4b72', 'Magento_Customer', 'email/account_new.html'],
            ['2daf83a50905492d6c64dddd38268e081b2d252c3263167622b3e454d736e042', 'Magento_Customer', 'email/account_new_confirmed.html'],
            ['4e9718b5327bde6de1344bd57bdc21eb566a0e768f2525295560b116b10f54c2', 'Magento_Customer', 'email/account_new_no_password.html'],
            ['2aee92bb79c94b2a5d3ba95d43992808418c41b16eb7c549ea5b54f91e2bbe9a', 'Magento_Customer', 'email/account_new_confirmation.html'],
            ['4d83150b5b3ee1658d3ed9cd401468b2c32c1d480a98e70e92058711f39a7b1c', 'Magento_Customer', 'email/password_reset_confirmation.html'],
            ['d377c83b0a60a297d84f83d9311837c4aa22df88f58b6061b63a9c8f7706cbaa', 'Magento_Newsletter', 'email/subscr_confirm.html'],
        ];

        return array_combine(array_map(static fn (array $file): string => "$file[1] $file[2]", $files), $files);
    }

    private function selectTheme(): void
    {
        $config = $this->objects->get(MutableScopeConfigInterface::class);
        // A single-store Magento reads the website's value, any other the store view's.
        $config->setValue(DesignInterface::XML_PATH_THEME_ID, self::THEME, ScopeInterface::SCOPE_STORE, 'default');
        $config->setValue(DesignInterface::XML_PATH_THEME_ID, self::THEME, ScopeInterface::SCOPE_WEBSITE, 'base');
    }

    private function order(string $number): Order
    {
        return $this->objects->get(OrderFactory::class)->create()->loadByIncrementId($number);
    }

    private function sendOrder(string $number): string
    {
        self::assertTrue($this->objects->create(OrderSender::class)->send($this->order($number), true));

        return $this->sent();
    }

    private function sent(): string
    {
        $message = $this->objects->get(TransportBuilderMock::class)->getSentMessage();
        self::assertNotNull($message, 'Magento sent no e-mail');

        return quoted_printable_decode($message->getBody()->bodyToString());
    }

    private function assertOurs(string $html, string $subject): void
    {
        $message = $this->objects->get(TransportBuilderMock::class)->getSentMessage();
        self::assertSame($subject, html_entity_decode($message->getSubject(), ENT_QUOTES));
        self::assertStringContainsString(self::OURS, $html);
        self::assertStringNotContainsString('{{', $html);
        self::assertStringNotContainsString('Error filtering template', $html);
        self::assertStringNotContainsString('Error in template processing', $html);
    }
}
