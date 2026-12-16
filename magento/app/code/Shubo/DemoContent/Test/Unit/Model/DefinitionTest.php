<?php
declare(strict_types=1);

namespace Shubo\DemoContent\Test\Unit\Model;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Shubo\DemoContent\Model\CatalogueImages;
use Shubo\DemoContent\Model\Definition;

/**
 * The demo's trees (D-096): the storefront's block types, unique block IDs, images only under the demo folder,
 * references only as markers, and each slot's block holding the types its slot shows.
 */
class DefinitionTest extends TestCase
{
    /** The storefront's block types (`storefront/blocks/registry.ts`). */
    private const TYPES = ['Hero', 'RichText', 'MediaText', 'ProductCarousel', 'ProductGrid', 'CategoryTiles',
        'SpecTable', 'Banner', 'UspBar', 'Faq', 'Video', 'Columns', 'Notice', 'LinkList', 'Promo', 'BrandStrip', 'Image'];

    /** @return array<string, array{0: array<string, mixed>}> */
    public static function trees(): array
    {
        $definition = new Definition();
        $trees = ['home' => [$definition->home()]];
        foreach ($definition->blocks() as $identifier => $block) {
            $trees[$identifier] = [$block['tree']];
        }
        foreach ($definition->textPages() + $definition->landingBlocks() as $identifier => $tree) {
            $trees[$identifier] = [$tree];
        }
        return $trees;
    }

    /** @param array<string, mixed> $tree */
    #[DataProvider('trees')]
    public function testEachTreeUsesKnownTypesWithUniqueIds(array $tree): void
    {
        $this->assertSame([], $tree['root']['props']);
        $this->assertSame([], array_values(array_diff(array_column($tree['content'], 'type'), self::TYPES)));
        $ids = array_map(fn (array $block): string => $block['props']['id'], $tree['content']);
        $this->assertSame($ids, array_values(array_unique($ids)));
        $json = Definition::json($tree);
        $this->assertStringNotContainsString('"uid"', $json, 'references are markers, filled in at install');
        preg_match_all('/"path":"([^"]+)"/', $json, $paths);
        foreach ($paths[1] as $path) {
            $this->assertStringStartsWith('wysiwyg/storefront/demo/', $path);
            $this->assertArrayHasKey(substr($path, strlen('wysiwyg/storefront/')), (new Definition())->images());
        }
    }

    public function testEachImageIsTheCataloguesCurrentFileOfItsSlotAndARealPhotograph(): void
    {
        $catalogue = new CatalogueImages();
        $images = (new Definition())->images();
        $this->assertCount(count(Definition::IMAGE_SLOTS), $images);
        foreach (Definition::IMAGE_SLOTS as $name) {
            $slot = $catalogue->slot($name);
            $this->assertMatchesRegularExpression('/^' . preg_quote($name, '/') . '-[0-9a-f]{8}\.(jpg|png)$/', $slot['file']);
            // The home page's photographs are real (DS-4); the lookbook's and the landing blocks' are the catalogue's
            // placeholders, as its HTML shows them.
            if (str_starts_with($name, 'cms-home-')) {
                $this->assertTrue($slot['real'], $name . ' has no real image in the catalogue, so the demo would show a placeholder');
            }
            $this->assertSame([$slot['path'], $slot['width'], $slot['height']], $images['demo/' . $slot['file']]);
        }
    }

    /** Every CMS page the footer links to is a text page with a tree, so the shop keeps it (D-114, spec 04 check 19). */
    public function testEveryPageTheFooterLinksToHasATree(): void
    {
        $definition = new Definition();
        $json = Definition::json($definition->blocks()[Definition::FOOTER]['tree']);
        preg_match_all('/"@cms":"([^"]+)"/', $json, $pages);
        $this->assertNotEmpty($pages[1]);
        foreach ($pages[1] as $identifier) {
            $this->assertArrayHasKey($identifier, $definition->textPages(), $identifier);
        }
        $this->assertSame('', $definition->pages()[Definition::TERMS]['content'], 'Its own page holds no HTML.');
    }

    /** Each RichText body is what Puck's rich-text field writes: its links as the field writes them, no class or style. */
    public function testRichTextBodiesAreWhatTheEditorWrites(): void
    {
        $definition = new Definition();
        foreach ($definition->textPages() + $definition->landingBlocks() as $identifier => $tree) {
            foreach ($tree['content'] as $block) {
                if ($block['type'] !== 'RichText') {
                    continue;
                }
                $body = $block['props']['body'];
                $this->assertDoesNotMatchRegularExpression('/\s(class|style|data-[a-z-]+)=/', $body, $identifier);
                preg_match_all('/<a [^>]*>/', $body, $links);
                foreach ($links[0] as $link) {
                    $this->assertMatchesRegularExpression('#^<a target="" rel="noopener noreferrer nofollow" href="/[a-z/-]+">$#', $link);
                }
            }
        }
    }

    /** D-196: the Hero leads, across the window with an upright photo for phones; the promises follow it. */
    public function testTheHomePageLeadsWithTheOverlayHeroThenThePromises(): void
    {
        $content = (new Definition())->home()['content'];
        $this->assertSame(
            ['Hero', 'UspBar', 'CategoryTiles', 'ProductCarousel', 'Columns', 'Banner', 'BrandStrip', 'MediaText'],
            array_column($content, 'type')
        );
        $hero = $content[0]['props'];
        $this->assertSame('overlay', $hero['layout']);
        $this->assertNotNull($hero['image']);
        $this->assertGreaterThan($hero['phoneImage']['width'], $hero['phoneImage']['height'], 'the phone image is upright');
        $this->assertSame('inverse', $content[5]['props']['tone']);
        $this->assertSame('large', $content[5]['props']['size']);
    }

    /** The lookbook's two images sit in the Columns block's slots, each with its own id and a link to the lookbook. */
    public function testTheLookbookIsTwoLinkedImagesInColumns(): void
    {
        $columns = (new Definition())->home()['content'][4]['props'];
        $this->assertSame('halves', $columns['layout']);
        $this->assertSame([], $columns['third']);
        // Padded to the page column, as the board draws its box.
        $this->assertSame('full', $columns['width']);
        foreach (['first', 'second'] as $slot) {
            $this->assertCount(1, $columns[$slot]);
            $this->assertSame('Image', $columns[$slot][0]['type']);
            $this->assertSame(['kind' => 'cms', '@cms' => 'lookbook'], $columns[$slot][0]['props']['link']);
        }
    }

    public function testStudioListsItsServicesWhosePricesMagentoGives(): void
    {
        $studio = array_values(array_filter(
            (new Definition())->home()['content'],
            fn (array $block): bool => $block['props']['id'] === 'home-studio'
        ))[0];
        $this->assertSame('MediaText', $studio['type']);
        $this->assertSame(
            [['@product' => 'STU-SRV-01'], ['@product' => 'STU-SRV-02']],
            $studio['props']['products']
        );
        $this->assertStringNotContainsString('price', Definition::json(['root' => ['props' => []], 'content' => [$studio]]));
    }

    public function testTheSlotsHoldTheBlockTypesTheirSlotShows(): void
    {
        $blocks = (new Definition())->blocks();
        $types = fn (string $id): array => array_values(array_unique(array_column($blocks[$id]['tree']['content'], 'type')));
        $this->assertSame(
            [
                Definition::ANNOUNCEMENT,
                Definition::FOOTER,
                Definition::NAV_EXTRA,
                Definition::DELIVERY_NOTE,
                Definition::CONTACT,
            ],
            array_keys($blocks)
        );
        $this->assertSame(['Notice'], $types(Definition::ANNOUNCEMENT));
        $this->assertSame(['LinkList'], $types(Definition::FOOTER));
        $this->assertSame(['LinkList', 'Promo'], $types(Definition::NAV_EXTRA));
        $this->assertSame(['Notice'], $types(Definition::DELIVERY_NOTE));
        $this->assertSame(['RichText'], $types(Definition::CONTACT));
    }

    public function testTheFooterLinksTheTermsPageItCreates(): void
    {
        $definition = new Definition();
        $this->assertArrayHasKey(Definition::TERMS, $definition->pages());
        $legal = $definition->blocks()[Definition::FOOTER]['tree']['content'][2]['props'];
        $this->assertSame('Legal', $legal['heading']);
        $this->assertSame(
            ['label' => 'Terms and conditions', 'link' => ['kind' => 'cms', '@cms' => Definition::TERMS]],
            $legal['links'][1]
        );
        $this->assertStringNotContainsString('"[Terms', Definition::json($definition->blocks()[Definition::FOOTER]['tree']));
    }
}
