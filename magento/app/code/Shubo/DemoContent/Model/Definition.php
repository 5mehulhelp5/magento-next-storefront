<?php
declare(strict_types=1);

namespace Shubo\DemoContent\Model;

/**
 * The demo shop's CMS content (task P3-9, spec 04 section 4.6, D-096): the home page's block tree, the global slots
 * `storefront-announcement`, `storefront-footer`, `storefront-nav-extra`, `storefront-delivery-note` and
 * `storefront-contact` (P5-9, the contact page's details), and a short terms page, as the canvas's Main, Shell and
 * Contact boards draw them. References are markers (`@product` a SKU, `@category`
 * a URL path, `@cms` a page identifier) filled in at install with the database's IDs; they name the demo catalogue's
 * products, categories and pages (Shubo_SampleCatalog) and this definition's own page. Images name the catalogue's
 * slots; each is copied under `wysiwyg/storefront/demo/` (the only folder a block's image may name) with the
 * catalogue's current file name for it, so a new image of a slot is a new URL (#291).
 *
 * An instance, so the integration tests can install a definition of their own.
 */
class Definition
{
    public const ANNOUNCEMENT = 'storefront-announcement';

    public const FOOTER = 'storefront-footer';

    public const NAV_EXTRA = 'storefront-nav-extra';

    public const DELIVERY_NOTE = 'storefront-delivery-note';

    public const CONTACT = 'storefront-contact';

    public const TERMS = 'terms-and-conditions';

    /** The schema version the trees are written in (the storefront's `SCHEMA_VERSION`). */
    public const SCHEMA_VERSION = 1;

    /** The CMS page whose tree home() is; the demo catalogue's, named in `web/default/cms_home_page`. */
    public function homePage(): string
    {
        return 'home';
    }

    /**
     * The catalogue's image slots the trees show: the home page's three photographs (DS-4, D-102), the lookbook's four
     * and the two category landing blocks' (P3-13, D-114).
     */
    public const IMAGE_SLOTS = [
        'cms-home-1', 'cms-home-2', 'cms-home-3',
        'cms-lookbook-1', 'cms-lookbook-2', 'cms-lookbook-3', 'cms-lookbook-4',
        'cms-sale-landing-1', 'cms-collections-landing-1',
    ];

    /** A link in a RichText body, as Puck's rich-text field writes it (spec 04, section 3.6). */
    private const LINK = '<a target="" rel="noopener noreferrer nofollow" href="%s">%s</a>';

    private CatalogueImages $images;

    public function __construct(?CatalogueImages $images = null)
    {
        $this->images = $images ?? new CatalogueImages();
    }

    /**
     * Images: the copy's path under `wysiwyg/storefront/` => its source's path under the media directory (the
     * catalogue's current file of the slot, `wysiwyg/sample-catalog/<slot>-<hash>.<ext>`), its width and height. The
     * copy keeps the source's name, so it changes whenever the slot's image does.
     *
     * @return array<string, array{0: string, 1: int, 2: int}>
     */
    public function images(): array
    {
        $images = [];
        foreach (static::IMAGE_SLOTS as $name) {
            $slot = $this->images->slot($name);
            $images['demo/' . $slot['file']] = [$slot['path'], $slot['width'], $slot['height']];
        }
        return $images;
    }

    /**
     * HTML pages this module creates: identifier => title and content.
     *
     * @return array<string, array{title: string, content: string}>
     */
    public function pages(): array
    {
        return [
            // Its content is its tree (textPages()); the shop shows no HTML (D-114).
            self::TERMS => ['title' => 'Terms and conditions', 'content' => ''],
        ];
    }

    /**
     * The trees of the demo's text pages (P3-13, D-114: the shop shows a page only from its tree): this module's terms
     * page and the demo catalogue's own pages, which the footer links to. They say what the catalogue's HTML says;
     * the page rows stay the catalogue's (D-096).
     *
     * @return array<string, array<string, mixed>> page identifier => tree
     */
    public function textPages(): array
    {
        $text = fn (string $id, string $body): array => ['type' => 'RichText', 'props' => ['id' => $id, 'body' => $body]];
        $link = static fn (string $href, string $label): string => sprintf(self::LINK, $href, $label);
        $figure = fn (int $n, string $caption): array => ['type' => 'Image', 'props' => [
            'id' => 'lookbook-' . $n, 'image' => $this->image('cms-lookbook-' . $n, $caption), 'caption' => $caption, 'link' => null,
        ]];
        return [
            'about-us' => $this->tree([$text('about-us-text', '<h2>About us</h2><p>We are a fictional fashion house that exists to '
                . 'demonstrate this storefront. Our three labels, Northlane, Atelier Vale and Common Thread, make everyday clothes '
                . 'in natural and recycled fibres.</p><p>' . $link('/customer-service', 'Questions? Visit customer service.') . '</p>')]),
            'customer-service' => $this->tree([$text('customer-service-text', '<h2>Customer service</h2><h3>Delivery</h3><p>Orders '
                . 'leave our studio within two working days.</p><h3>Returns</h3><p>Return anything unworn within 30 days.</p>'
                . '<h3>Contact</h3><p>Write to hello@example.com.</p>')]),
            'privacy-policy' => $this->tree([$text('privacy-policy-text', '<h2>Privacy policy</h2><p>This is a demonstration shop. '
                . 'It stores only what an order needs and shares nothing with third parties.</p>')]),
            'lookbook' => $this->tree([
                $text('lookbook-intro', '<h2>Lookbook: the autumn edit</h2>'),
                $figure(1, 'Wool wrap coat and fisherman jumper.'),
                $figure(2, 'Layers in camel and charcoal.'),
                $figure(3, 'Linen, last of the summer.'),
                $figure(4, 'Denim on denim.'),
                $text('lookbook-links', '<p>' . $link('/women', 'Shop women') . ' · ' . $link('/men', 'Shop men') . '</p>'),
            ]),
            self::TERMS => $this->tree([$text('terms-text', '<h2>Terms and conditions</h2><p>This is a demonstration shop: nothing '
                . 'is sold and no order is delivered. A shop that uses this storefront writes its own terms here.</p>')]),
        ];
    }

    /**
     * The trees of the demo catalogue's category landing blocks (the Sale and Collections categories' CMS blocks),
     * which show nothing without one (D-114). The block rows stay the catalogue's.
     *
     * @return array<string, array<string, mixed>> block identifier => tree
     */
    public function landingBlocks(): array
    {
        $link = static fn (string $href, string $label): string => sprintf(self::LINK, $href, $label);
        $image = fn (string $id, string $slot): array => ['type' => 'Image', 'props' => [
            'id' => $id, 'image' => $this->image($slot, ''), 'caption' => '', 'link' => null,
        ]];
        return [
            'sale-landing' => $this->tree([
                $image('sale-landing-image', 'cms-sale-landing-1'),
                ['type' => 'RichText', 'props' => ['id' => 'sale-landing-text',
                    'body' => '<h2>Sale: up to 40 % off</h2><p>Last pieces of the season, while they last.</p>']],
            ]),
            'collections-landing' => $this->tree([
                $image('collections-landing-image', 'cms-collections-landing-1'),
                ['type' => 'RichText', 'props' => ['id' => 'collections-landing-text', 'body' => '<h2>Collections</h2><p>'
                    . $link('/collections/the-linen-edit', 'The Linen Edit') . ' · ' . $link('/collections/essentials', 'Essentials') . '</p>']],
            ]),
        ];
    }

    /**
     * The home page's tree (the "Main" board, D-196): the Hero across the window with its words in a panel (its image
     * the page's LCP; an upright photo for phones), the shop's promises under it, the category tiles, New In, a
     * lookbook of two photos (Columns with two Image blocks), the sale banner in ink, the brands as a still grid
     * (#227) and Studio with its two services and their prices (DS-11).
     *
     * @return array<string, mixed>
     */
    public function home(): array
    {
        $look = fn (string $id, string $slot, string $caption): array => ['type' => 'Image', 'props' => [
            'id' => $id, 'image' => $this->image($slot, $caption), 'caption' => $caption, 'link' => $this->page('lookbook'),
        ]];
        return $this->tree([
            ['type' => 'Hero', 'props' => [
                'id' => 'home-hero',
                'eyebrow' => 'Collection',
                'title' => 'The Linen Edit',
                'subtitle' => 'Dresses, shirts and trousers in linen, cut for warm days.',
                'image' => $this->image('cms-home-1', ''),
                'phoneImage' => $this->image('cms-home-2', ''),
                'layout' => 'overlay',
                'primary' => $this->link('Shop the collection', $this->category('collections/the-linen-edit')),
                'secondary' => $this->link('New In', $this->category('new-in')),
            ]],
            ['type' => 'UspBar', 'props' => ['id' => 'home-promises', 'items' => [
                ['icon' => 'truck', 'text' => 'Free shipping on orders over $100'],
                ['icon' => 'lock', 'text' => 'Pay by bank transfer, cash on delivery or card'],
                ['icon' => 'return', 'text' => 'Free returns within 30 days'],
            ]]],
            ['type' => 'CategoryTiles', 'props' => [
                'id' => 'home-categories',
                'heading' => 'Shop by category',
                'categories' => array_map(
                    fn (string $path): array => ['@category' => $path],
                    ['women', 'men', 'accessories', 'studio', 'new-in', 'sale']
                ),
            ]],
            ['type' => 'ProductCarousel', 'props' => [
                'id' => 'home-new-in',
                'heading' => 'New in',
                'products' => array_map(
                    fn (string $sku): array => ['@product' => $sku],
                    ['W-OUT-07', 'W-SKT-04', 'W-SHO-04', 'W-DRS-08']
                ),
                'viewAll' => $this->link('View all', $this->category('new-in')),
                // The tiles above end with a section's space; one between them, as the board draws it.
                'spaceAbove' => 'none',
            ]],
            ['type' => 'Columns', 'props' => [
                'id' => 'home-lookbook',
                'layout' => 'halves',
                'first' => [$look('home-lookbook-1', 'cms-lookbook-1', 'Wool wrap coat and fisherman jumper.')],
                'second' => [$look('home-lookbook-2', 'cms-lookbook-2', 'Layers in camel and charcoal.')],
                'third' => [],
                // Full width: padded to the page column, the box the board draws (a non-band block).
                'width' => 'full',
                'spaceAbove' => 'none',
            ]],
            ['type' => 'Banner', 'props' => [
                'id' => 'home-sale',
                'heading' => 'Sale',
                'text' => 'Up to 40 % off selected styles, while stock lasts.',
                'action' => $this->link('Shop the sale', $this->category('sale')),
                'tone' => 'inverse',
                'size' => 'large',
            ]],
            ['type' => 'BrandStrip', 'props' => ['id' => 'home-brands', 'heading' => 'Our brands']],
            ['type' => 'MediaText', 'props' => [
                'id' => 'home-studio',
                'image' => $this->image('cms-home-3', ''),
                'imagePosition' => 'start',
                'heading' => 'Studio: alterations and styling',
                'text' => 'Have a hem taken up, or book an hour with a stylist. Both are booked like any product and '
                    . 'need no delivery address.',
                'action' => $this->link('Visit Studio', $this->category('studio')),
                // The Studio board's prices (DS-11): Magento's, read at render, never stored.
                'products' => array_map(
                    fn (string $sku): array => ['@product' => $sku],
                    ['STU-SRV-01', 'STU-SRV-02']
                ),
                // The brands above end with a section's space; one between them, as the board draws it.
                'spaceAbove' => 'none',
            ]],
        ]);
    }

    /**
     * The global slots' blocks ("Shell" boards, the product page's delivery note and the contact page's details):
     * identifier => title and tree.
     *
     * @return array<string, array{title: string, tree: array<string, mixed>}>
     */
    public function blocks(): array
    {
        $notice = fn (string $id, string $text): array => ['type' => 'Notice', 'props' => [
            'id' => $id, 'text' => $text, 'action' => $this->link('', null),
        ]];
        $list = fn (string $id, string $heading, array $links, array $category = []): array => [
            'type' => 'LinkList',
            'props' => ['id' => $id, 'heading' => $heading, 'links' => $links, 'category' => $category],
        ];
        return [
            self::ANNOUNCEMENT => [
                'title' => 'Storefront: announcement bar',
                'tree' => $this->tree([$notice('announcement', 'Free shipping on orders over $100')]),
            ],
            self::FOOTER => [
                'title' => 'Storefront: footer links',
                // The footer's first column, "Shop", is the menu's top categories (the storefront's own).
                'tree' => $this->tree([
                    $list('footer-help', 'Help', [
                        $this->link('Customer service', $this->page('customer-service')),
                        $this->link('Find a guest order', ['kind' => 'url', 'url' => '/sales/guest/view']),
                        $this->link('Your account', ['kind' => 'url', 'url' => '/account']),
                    ]),
                    $list('footer-brand', 'North Loom', [
                        $this->link('About us', $this->page('about-us')),
                        $this->link('Lookbook', $this->page('lookbook')),
                    ]),
                    $list('footer-legal', 'Legal', [
                        $this->link('Privacy policy', $this->page('privacy-policy')),
                        $this->link('Terms and conditions', $this->page(self::TERMS)),
                    ]),
                ]),
            ],
            self::NAV_EXTRA => [
                'title' => 'Storefront: menu extras',
                'tree' => $this->tree([
                    $list('nav-women', '', [
                        $this->link('New In', $this->category('new-in')),
                        $this->link('Sale', $this->category('sale')),
                    ], [['@category' => 'women']]),
                    ['type' => 'Promo', 'props' => [
                        'id' => 'nav-women-promo',
                        'image' => $this->image('cms-home-2', ''),
                        'label' => 'The Linen Edit',
                        'link' => $this->category('collections/the-linen-edit'),
                        'category' => [['@category' => 'women']],
                    ]],
                ]),
            ],
            self::DELIVERY_NOTE => [
                'title' => 'Storefront: delivery note',
                'tree' => $this->tree([
                    $notice('delivery-note', 'Free shipping on orders over $100. Ships in 2–3 working days.'),
                ]),
            ],
            self::CONTACT => [
                'title' => 'Storefront: contact details',
                // The demo's own details, under the contact page's form (P5-9): an address, a phone with the
                // hours and a postal address, as the Contact board draws them, one line each.
                'tree' => $this->tree([
                    ['type' => 'RichText', 'props' => ['id' => 'contact-details', 'body' => '<p>'
                        . sprintf(self::LINK, 'mailto:hello@example.com', 'hello@example.com') . '<br>'
                        . '+1 555 0100, Mon–Fri 9:00–17:00<br>'
                        . '12 Loom Street, Portland, OR 97201</p>']],
                ]),
            ],
        ];
    }

    /** @return array{path: string, width: int, height: int, alt: string} the slot's copy, as a block's image */
    protected function image(string $slot, string $alt): array
    {
        $image = $this->images->slot($slot);
        return [
            'path' => 'wysiwyg/storefront/demo/' . $image['file'],
            'width' => $image['width'],
            'height' => $image['height'],
            'alt' => $alt,
        ];
    }

    /** @return array<string, mixed> */
    protected function tree(array $content): array
    {
        return ['root' => ['props' => []], 'content' => $content];
    }

    /** @return array<string, mixed> a category link */
    protected function category(string $path): array
    {
        return ['kind' => 'category', '@category' => $path];
    }

    /** @return array<string, mixed> a CMS page link */
    protected function page(string $identifier): array
    {
        return ['kind' => 'cms', '@cms' => $identifier];
    }

    /** @return array{label: string, link: array<string, mixed>|null} */
    protected function link(string $label, ?array $link): array
    {
        return ['label' => $label, 'link' => $link];
    }

    /** A tree as Shubo_Content stores it; the root's props are an object, even when empty. */
    public static function json(array $tree): string
    {
        $tree['root']['props'] = (object) $tree['root']['props'];
        return (string) json_encode($tree, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
}
