<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Model;

/**
 * The fixtures (spec 10, section 2). Tests refer to them by SKU and URL key, so a change here is a change to the tests.
 * Attribute sets and option labels are the demo catalogue's (spec 08, section 7.6).
 */
final class Definition
{
    public const SKU_PREFIX = 'E2E-';

    /** Products in the paging category: a first, a middle and a last page of 24 (spec 03, section 3.1). */
    public const PAGING_COUNT = 50;

    /**
     * URL path => name, parent, position. Outside the menu, below the store's root.
     *
     * @var array<string, array{name: string, parent: ?string, position: int}>
     */
    public const CATEGORIES = [
        'e2e' => ['name' => 'E2E fixtures', 'parent' => null, 'position' => 100, 'landing' => CmsContentFixtures::CATEGORY_BLOCK],
        'e2e/types' => ['name' => 'E2E product types', 'parent' => 'e2e', 'position' => 1],
        'e2e/paging' => ['name' => 'E2E paging', 'parent' => 'e2e', 'position' => 2,
            'landing' => CmsContentFixtures::DISABLED_BLOCK],
    ];

    /**
     * Custom URL rewrites of the default store view: request path => target path and redirect code. Those marked
     * 'entity' => false break the admin rule that a custom rewrite targets an entity, on purpose: spec 02 checks
     * that a loop and a rewrite to a path without an entity end in a 404 (Shubo_HeadlessGraphQl's hop limit).
     *
     * @var array<string, array{target: string, code: int, entity?: false}>
     */
    public const REWRITES = [
        'e2e-old-simple' => ['target' => 'e2e-simple', 'code' => 301],
        'e2e-moved-simple' => ['target' => 'e2e-simple', 'code' => 302],
        'e2e-alias-simple' => ['target' => 'e2e-simple', 'code' => 0],
        'e2e-loop-a' => ['target' => 'e2e-loop-b', 'code' => 301, 'entity' => false],
        'e2e-loop-b' => ['target' => 'e2e-loop-a', 'code' => 301, 'entity' => false],
        'e2e-to-nowhere' => ['target' => 'e2e-nowhere', 'code' => 301, 'entity' => false],
        'e2e-alias-nowhere' => ['target' => 'e2e-nowhere', 'code' => 0, 'entity' => false],
    ];

    /**
     * CMS pages of the default store view with a published block tree (Shubo_Content, spec 04): identifier => title
     * and tree. `e2e-cms` holds a valid Hero, a block type the storefront does not know and a Hero whose props do
     * not match its schema: spec 04 check 6 (both render nothing, the page answers 200).
     *
     * @var array<string, array{title: string, tree: array<string, mixed>}>
     */
    public const CMS_PAGES = [
        'e2e-cms' => [
            'title' => 'E2E CMS page',
            'tree' => [
                'root' => ['props' => []],
                'content' => [
                    ['type' => 'Hero', 'props' => ['id' => 'e2e-hero', 'title' => 'E2E hero title',
                        'subtitle' => 'Rendered from the published tree.']],
                    ['type' => 'E2eRemovedBlock', 'props' => ['id' => 'e2e-removed', 'text' => 'E2E removed block']],
                    ['type' => 'Hero', 'props' => ['id' => 'e2e-invalid-hero', 'title' => 42, 'subtitle' => 'E2E invalid hero']],
                ],
            ],
        ],
    ];

    /** The schema version the fixtures' trees are written in (the storefront's `SCHEMA_VERSION`). */
    public const CMS_SCHEMA_VERSION = 1;

    /** A tree as Shubo_Content stores it; the root's props are an object, even when empty. */
    public static function cmsJson(array $tree): string
    {
        $tree['root']['props'] = (object) $tree['root']['props'];
        return (string) json_encode($tree, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }

    /**
     * Every product, in save order (parts before the products that refer to them). A configurable product's
     * children are generated from its axes and are listed by children().
     *
     * @return array<string, array<string, mixed>> SKU => definition
     */
    public static function products(): array
    {
        $types = ['e2e/types'];
        $products = [
            'E2E-SIMPLE' => ['type' => 'simple', 'name' => 'E2E Simple', 'set' => 'Accessories', 'price' => 25.0, 'qty' => 100,
                'categories' => $types, 'attributes' => ['color' => 'Black', 'size' => 'One size', 'brand' => 'Northlane']],
            'E2E-SOLDOUT' => ['type' => 'simple', 'name' => 'E2E Sold out', 'set' => 'Accessories', 'price' => 30.0, 'qty' => 0,
                'categories' => $types, 'attributes' => ['color' => 'Navy', 'size' => 'One size', 'brand' => 'Northlane']],
            // One in stock: adding a second is refused (spec 05 check 8), and the board carts hold two (CartFixtures).
            // In no category, so the listings' counts other tests read stay as they were.
            'E2E-LOWSTOCK' => ['type' => 'simple', 'name' => 'E2E Low stock', 'set' => 'Accessories', 'price' => 18.0, 'qty' => 1,
                'categories' => [], 'attributes' => ['color' => 'Sand', 'size' => 'One size', 'brand' => 'Northlane']],
            // On backorder (#550): no stock, and Magento still sells it, so its page says in stock and its cart line
            // carries no error of Magento's. In no category, as E2E-LOWSTOCK.
            'E2E-BACKORDER' => ['type' => 'simple', 'name' => 'E2E Backorder', 'set' => 'Accessories', 'price' => 22.0,
                'qty' => 0, 'backorders' => true,
                'categories' => [], 'attributes' => ['color' => 'Sand', 'size' => 'One size', 'brand' => 'Northlane']],
            'E2E-VIRTUAL' => ['type' => 'virtual', 'name' => 'E2E Virtual', 'set' => 'Digital', 'price' => 40.0, 'qty' => 100,
                'categories' => $types, 'attributes' => ['format' => 'Appointment']],
            'E2E-DOWNLOAD' => ['type' => 'downloadable', 'name' => 'E2E Downloadable', 'set' => 'Digital', 'price' => 15.0,
                'qty' => 100, 'categories' => $types, 'attributes' => ['format' => 'PDF pattern']],
            'E2E-PART-A' => ['type' => 'simple', 'name' => 'E2E Part A', 'set' => 'Accessories', 'price' => 10.0, 'qty' => 100,
                'categories' => [], 'visible' => false, 'attributes' => ['color' => 'White', 'size' => 'One size']],
            'E2E-PART-B' => ['type' => 'simple', 'name' => 'E2E Part B', 'set' => 'Accessories', 'price' => 12.0, 'qty' => 100,
                'categories' => [], 'visible' => false, 'attributes' => ['color' => 'Sand', 'size' => 'One size']],
            'E2E-CONFIG' => ['type' => 'configurable', 'name' => 'E2E Configurable', 'set' => 'Tops', 'price' => 50.0,
                'categories' => $types, 'attributes' => ['brand' => 'Atelier Vale', 'fit' => 'Regular'],
                'axes' => ['color' => ['Black', 'Navy'], 'size' => ['S', 'M']],
                // Size M costs more, so the price is a range; one child is sold out.
                'variant_price' => ['M' => 5.0], 'sold_out' => ['E2E-CONFIG-NAVY-M']],
            'E2E-GROUPED' => ['type' => 'grouped', 'name' => 'E2E Grouped', 'set' => 'Accessories', 'categories' => $types,
                'attributes' => [], 'associated' => ['E2E-PART-A', 'E2E-PART-B']],
            'E2E-BUNDLE' => ['type' => 'bundle', 'name' => 'E2E Bundle', 'set' => 'Accessories', 'categories' => $types,
                'attributes' => [], 'bundle' => ['E2E-PART-A', 'E2E-PART-B']],
            // P5-10 (D-150): one option of each type the storefront sells, the text field required. In no category,
            // so the listings' counts stay as they were.
            'E2E-CUSTOM' => ['type' => 'simple', 'name' => 'E2E Custom options', 'set' => 'Accessories', 'price' => 35.0,
                'qty' => 100, 'categories' => [], 'attributes' => ['color' => 'Black', 'size' => 'One size'],
                'custom_options' => [
                    ['title' => 'Monogram', 'type' => 'field', 'required' => true, 'price' => 5.0, 'max_characters' => 3],
                    ['title' => 'Gift note', 'type' => 'area', 'required' => false, 'price' => 0.0, 'max_characters' => 120],
                    ['title' => 'Gift wrap', 'type' => 'drop_down', 'required' => false,
                        'values' => [['title' => 'Paper', 'price' => 2.0], ['title' => 'Linen pouch', 'price' => 6.0]]],
                    ['title' => 'Lining', 'type' => 'radio', 'required' => false,
                        'values' => [['title' => 'Cotton', 'price' => 0.0], ['title' => 'Silk', 'price' => 10.0]]],
                    ['title' => 'Extras', 'type' => 'checkbox', 'required' => false,
                        'values' => [['title' => 'Spare strap', 'price' => 8.0], ['title' => 'Dust bag', 'price' => 3.0]]],
                    ['title' => 'Charms', 'type' => 'multiple', 'required' => false,
                        'values' => [['title' => 'Star', 'price' => 4.0], ['title' => 'Moon', 'price' => 4.0]]],
                    ['title' => 'Delivery date', 'type' => 'date', 'required' => false, 'price' => 0.0],
                ]],
            // A required option of a type the storefront does not sell (D-150): "not available online".
            'E2E-CUSTOM-FILE' => ['type' => 'simple', 'name' => 'E2E Custom file', 'set' => 'Accessories', 'price' => 20.0,
                'qty' => 100, 'categories' => [], 'attributes' => ['color' => 'White', 'size' => 'One size'],
                'custom_options' => [
                    ['title' => 'Artwork', 'type' => 'file', 'required' => true, 'price' => 0.0],
                ]],
        ];
        for ($i = 1; $i <= self::PAGING_COUNT; $i++) {
            $sku = sprintf('E2E-PAGE-%02d', $i);
            $products[$sku] = ['type' => 'simple', 'name' => sprintf('E2E Paging %02d', $i), 'set' => 'Accessories',
                'price' => 10.0 + $i, 'qty' => 100, 'categories' => ['e2e/paging'], 'position' => $i,
                'attributes' => ['color' => $i % 2 === 0 ? 'Black' : 'White', 'size' => 'One size']];
        }
        return $products;
    }

    /**
     * The generated children of a configurable product: SKU => axis values, price, quantity.
     *
     * @return array<string, array{values: array<string, string>, price: float, qty: int}>
     */
    public static function children(string $sku, array $d): array
    {
        $children = [];
        foreach ($d['axes']['color'] as $color) {
            foreach ($d['axes']['size'] as $size) {
                $childSku = strtoupper($sku . '-' . $color . '-' . $size);
                $children[$childSku] = [
                    'values' => ['color' => $color, 'size' => $size],
                    'price' => $d['price'] + ($d['variant_price'][$size] ?? 0.0),
                    'qty' => in_array($childSku, $d['sold_out'], true) ? 0 : 100,
                ];
            }
        }
        return $children;
    }

    /**
     * Every SKU the fixtures own, children included, with the price and quantity it is reset to (null price for
     * types priced from their parts), and whether it is sold on backorder.
     *
     * @return array<string, array{price: ?float, qty: int, stock: bool, backorders: bool}>
     */
    public static function resettable(): array
    {
        $out = [];
        foreach (self::products() as $sku => $d) {
            if ($d['type'] === 'configurable') {
                foreach (self::children($sku, $d) as $childSku => $child) {
                    $out[$childSku] = ['price' => $child['price'], 'qty' => $child['qty'], 'stock' => true,
                        'backorders' => false];
                }
                $out[$sku] = ['price' => null, 'qty' => 0, 'stock' => false, 'backorders' => false];
                continue;
            }
            $priced = isset($d['price']);
            $out[$sku] = ['price' => $priced ? (float) $d['price'] : null, 'qty' => $priced ? (int) $d['qty'] : 0, 'stock' => $priced,
                'backorders' => $priced && ($d['backorders'] ?? false)];
        }
        return $out;
    }

    public static function owns(string $sku): bool
    {
        return isset(self::resettable()[$sku]);
    }

    public static function urlKey(string $sku): string
    {
        return strtolower($sku);
    }
}
