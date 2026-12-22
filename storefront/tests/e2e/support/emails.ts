import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

import { graphqlPost } from "./magento";
import type { Mail } from "./mailpit";

// The customer e-mails' spec (P6-16, #223) needs what no control route does: the store's settings
// (the e-mails' theme among them), and an order invoiced, shipped and refunded with Magento's own e-mails. It runs
// Magento's services in the local stack's php container (magento/cli/docker/shell), so only against
// local or a runner's Magento, never staging.

const run = promisify(execFile);

const BOOTSTRAP = `
require 'app/bootstrap.php';
$om = \\Magento\\Framework\\App\\Bootstrap::create(BP, $_SERVER)->getObjectManager();
$om->get(\\Magento\\Framework\\App\\State::class)->setAreaCode('adminhtml');
`;

/** Runs PHP in Magento's root with its object manager in `$om`; answers what it printed. */
async function magentoPhp(code: string, ...args: string[]): Promise<string> {
  const { stdout } = await run(
    path.join(process.cwd(), "../magento/cli/docker/shell"),
    ["-c", 'exec php -d memory_limit=-1 -r "$0" -- "$@"', BOOTSTRAP + code, ...args],
    { maxBuffer: 1024 * 1024 },
  );
  return stdout.trim();
}

/** A store view's own settings, by path; "" for none of its own. */
export type StoreSettings = Record<string, string>;

/**
 * Writes the store view "default"'s own settings and answers the ones it had, so the spec can put
 * them back. A theme may be named by its path (`Shubo/north-loom`).
 *
 * Magento rebuilds its cleaned configuration in the next request, which takes about 3 s longer on a
 * runner (#662). That request is made here, so no test's timed step pays for it.
 */
export async function setStoreSettings(settings: StoreSettings): Promise<StoreSettings> {
  const before = await writeStoreSettings(settings);
  try {
    await graphqlPost("{ storeConfig { store_code } }");
  } catch (error) {
    await writeStoreSettings(before);
    throw error;
  }
  return before;
}

async function writeStoreSettings(settings: StoreSettings): Promise<StoreSettings> {
  const before = await magentoPhp(
    `
$store = $om->get(\\Magento\\Store\\Model\\StoreManagerInterface::class)->getStore('default')->getId();
$resource = $om->get(\\Magento\\Framework\\App\\ResourceConnection::class);
$db = $resource->getConnection();
$writer = $om->get(\\Magento\\Framework\\App\\Config\\Storage\\WriterInterface::class);
$before = [];
foreach (json_decode($argv[1], true) as $path => $value) {
    $before[$path] = (string) $db->fetchOne(
        $db->select()->from($resource->getTableName('core_config_data'), 'value')
            ->where('path = ?', $path)->where('scope = ?', 'stores')->where('scope_id = ?', $store)
    );
    if ($path === 'design/theme/theme_id' && $value !== '' && !is_numeric($value)) {
        $value = $om->get(\\Magento\\Framework\\View\\Design\\Theme\\ThemeProviderInterface::class)
            ->getThemeByFullPath('frontend/' . $value)->getId();
        if (!$value) { fwrite(STDERR, 'no such theme'); exit(1); }
    }
    $value === '' ? $writer->delete($path, 'stores', $store) : $writer->save($path, $value, 'stores', $store);
}
$om->get(\\Magento\\Framework\\App\\Cache\\TypeListInterface::class)->cleanType('config');
echo json_encode($before);`,
    JSON.stringify(settings),
  );
  return JSON.parse(before) as StoreSettings;
}

/**
 * Magento's own e-mails, which a real shop sends until it chooses otherwise. Local Magento has the
 * demo's theme selected (cli/setup, D-214), so a test about Magento's e-mails selects this one.
 */
export const MAGENTO_EMAILS: StoreSettings = { "design/theme/theme_id": "Magento/luma" };

/** Runs `run` with the store view's settings changed, and puts its own back. */
export async function withStoreSettings<T>(
  settings: StoreSettings,
  run: () => Promise<T>,
): Promise<T> {
  const before = await setStoreSettings(settings);
  try {
    return await run();
  } finally {
    await setStoreSettings(before);
  }
}

/** Invoices the order (no e-mail), then ships and refunds the lines named, each with its e-mail. */
export async function shipAndRefund(
  number: string,
  lines: { ship?: string[]; refund?: string[] },
): Promise<void> {
  await magentoPhp(
    `
[, $number, $ship, $refund] = $argv;
$order = $om->create(\\Magento\\Sales\\Model\\Order::class)->loadByIncrementId($number);
$id = (int) $order->getId();
$pick = static function (string $names, string $factory) use ($om, $order): array {
    $items = [];
    foreach ($order->getAllVisibleItems() as $item) {
        if (in_array($item->getName(), json_decode($names, true), true)) {
            $items[] = $om->get($factory)->create()
                ->setOrderItemId((int) $item->getId())->setQty((float) $item->getQtyOrdered());
        }
    }
    return $items;
};
$om->get(\\Magento\\Sales\\Api\\InvoiceOrderInterface::class)->execute($id, true);
if ($items = $pick($ship, \\Magento\\Sales\\Api\\Data\\ShipmentItemCreationInterfaceFactory::class)) {
    $track = $om->get(\\Magento\\Sales\\Api\\Data\\ShipmentTrackCreationInterfaceFactory::class)->create()
        ->setCarrierCode('custom')->setTitle('E2E Carrier')->setTrackNumber('1Z999AA10123456784');
    $om->get(\\Magento\\Sales\\Api\\ShipOrderInterface::class)->execute($id, $items, true, false, null, [$track]);
}
if ($items = $pick($refund, \\Magento\\Sales\\Api\\Data\\CreditmemoItemCreationInterfaceFactory::class)) {
    $om->get(\\Magento\\Sales\\Api\\RefundOrderInterface::class)->execute($id, $items, true);
}`,
    number,
    JSON.stringify(lines.ship ?? []),
    JSON.stringify(lines.refund ?? []),
  );
}

export type OrderLine = { sku: string; options?: string[]; quantity: number };

const ADDRESS = {
  firstname: "Anna",
  lastname: "Berg",
  street: ["24 Harbour Street"],
  city: "Portland",
  region: "OR",
  postcode: "97204",
  country_code: "US",
  telephone: "+1 503 555 0142",
};

/** A guest's order by bank transfer with free delivery, as the storefront's requests place one. */
export async function placeGuestOrder(
  email: string,
  lines: OrderLine[],
  coupon?: string,
): Promise<string> {
  const { cart } = (
    await graphqlPost<{ createGuestCart: { cart: { id: string } } }>(
      `mutation E2eCart { createGuestCart { cart { id } } }`,
    )
  ).createGuestCart;
  const items = await Promise.all(
    lines.map(async ({ sku, options = [], quantity }) => ({
      sku,
      quantity,
      selected_options: await optionUids(sku, options),
    })),
  );
  const added = await graphqlPost<{
    addProductsToCart: { user_errors: { message: string }[] };
  }>(
    `mutation E2eAdd($cart: String!, $items: [CartItemInput!]!) {
      addProductsToCart(cartId: $cart, cartItems: $items) { user_errors { message } }
    }`,
    { cart: cart.id, items },
  );
  if (added.addProductsToCart.user_errors.length)
    throw new Error(JSON.stringify(added.addProductsToCart.user_errors));
  if (coupon)
    await graphqlPost(
      `mutation E2eCoupon($cart: String!, $coupon: String!) {
        applyCouponToCart(input: { cart_id: $cart, coupon_code: $coupon }) { cart { id } }
      }`,
      { cart: cart.id, coupon },
    );
  await graphqlPost(
    `mutation E2eAddress($cart: String!, $email: String!, $address: CartAddressInput!) {
      setGuestEmailOnCart(input: { cart_id: $cart, email: $email }) { cart { id } }
      setShippingAddressesOnCart(
        input: { cart_id: $cart, shipping_addresses: [{ address: $address }] }
      ) { cart { id } }
      setBillingAddressOnCart(
        input: { cart_id: $cart, billing_address: { address: $address } }
      ) { cart { id } }
    }`,
    { cart: cart.id, email, address: ADDRESS },
  );
  const placed = await graphqlPost<{
    placeOrder: { orderV2: { number: string } | null; errors: { message: string }[] };
  }>(
    `mutation E2ePlace($cart: String!) {
      setShippingMethodsOnCart(input: {
        cart_id: $cart
        shipping_methods: [{ carrier_code: "freeshipping", method_code: "freeshipping" }]
      }) { cart { id } }
      setPaymentMethodOnCart(
        input: { cart_id: $cart, payment_method: { code: "banktransfer" } }
      ) { cart { id } }
      placeOrder(input: { cart_id: $cart }) { orderV2 { number } errors { message } }
    }`,
    { cart: cart.id },
  );
  const number = placed.placeOrder.orderV2?.number;
  if (!number) throw new Error(JSON.stringify(placed.placeOrder.errors));
  return number;
}

async function optionUids(sku: string, labels: string[]): Promise<string[]> {
  if (!labels.length) return [];
  const { products } = await graphqlPost<{
    products: {
      items: { configurable_options?: { values: { uid: string; label: string }[] }[] }[];
    };
  }>(
    `query E2eOptions($sku: String!) {
      products(filter: { sku: { eq: $sku } }) {
        items { ... on ConfigurableProduct { configurable_options { values { uid label } } } }
      }
    }`,
    { sku },
  );
  const values = (products.items[0]?.configurable_options ?? []).flatMap((option) => option.values);
  return labels.map((label) => {
    const value = values.find((candidate) => candidate.label === label);
    if (!value) throw new Error(`${sku} has no option ${label}`);
    return value.uid;
  });
}

/**
 * An e-mail's HTML with what changes from run to run (numbers, dates, addresses, keys, the picture
 * cache's paths) replaced by fixed values, as `tests/fixtures/emails/` keeps it.
 */
export function steadyHtml(mail: Mail, order?: string): string {
  let html = mail.HTML.replaceAll("\r\n", "\n");
  if (order) html = html.replaceAll(order, "000000042");
  return html
    .replace(/\b[A-Z][a-z]{2} \d{1,2}, 20\d\d\b/g, "Nov 22, 2026")
    .replace(/e2e-[a-z0-9-]+(@|%40)example\.com/g, "anna.berg$1example.com")
    .replace(/([?&;](?:key|token)=)[^&"<\s]+/g, "$1e2e")
    .replace(/([?&;]id=)\d+/g, "$11")
    .replace(/\/id\/\d+\/code\/[a-z0-9]+/gi, "/id/1/code/e2e")
    .replace(/src="[^"]*\/media\/catalog\/[^"]*"/g, 'src="/e2e-picture.jpg"');
}
