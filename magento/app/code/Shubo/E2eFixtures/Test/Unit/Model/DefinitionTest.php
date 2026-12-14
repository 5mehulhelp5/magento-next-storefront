<?php
declare(strict_types=1);

namespace Shubo\E2eFixtures\Test\Unit\Model;

use PHPUnit\Framework\TestCase;
use Shubo\E2eFixtures\Model\Definition;

class DefinitionTest extends TestCase
{
    public function testEverySkuHasThePrefix(): void
    {
        foreach (array_keys(Definition::resettable()) as $sku) {
            $this->assertStringStartsWith(Definition::SKU_PREFIX, $sku);
        }
    }

    public function testEveryProductTypeIsCovered(): void
    {
        $types = array_unique(array_column(Definition::products(), 'type'));
        sort($types);
        $this->assertSame(['bundle', 'configurable', 'downloadable', 'grouped', 'simple', 'virtual'], $types);
    }

    public function testPartsAreSavedBeforeTheProductsThatUseThem(): void
    {
        $order = array_flip(array_keys(Definition::products()));
        foreach (Definition::products() as $sku => $d) {
            foreach (array_merge($d['associated'] ?? [], $d['bundle'] ?? []) as $part) {
                $this->assertLessThan($order[$sku], $order[$part], "$part before $sku");
            }
            foreach ($d['categories'] as $path) {
                $this->assertArrayHasKey($path, Definition::CATEGORIES);
            }
        }
    }

    public function testThePagingCategoryHasMoreThanTwoPages(): void
    {
        $paging = array_filter(Definition::products(), fn (array $d): bool => $d['categories'] === ['e2e/paging']);
        $this->assertGreaterThan(48, count($paging));
    }

    public function testConfigurableHasAPriceRangeAndASoldOutChild(): void
    {
        $d = Definition::products()['E2E-CONFIG'];
        $children = Definition::children('E2E-CONFIG', $d);
        $this->assertCount(4, $children);
        $this->assertSame([50.0, 55.0], array_values(array_unique(array_column($children, 'price'))));
        $this->assertSame(0, $children['E2E-CONFIG-NAVY-M']['qty']);
        $this->assertTrue(Definition::owns('E2E-CONFIG-NAVY-M'));
        $this->assertFalse(Definition::owns('WOMEN-DRESS-01'));
    }

    public function testOnlyTheBackorderProductIsSoldOnBackorder(): void
    {
        $backorders = array_keys(array_filter(Definition::resettable(), fn (array $t): bool => $t['backorders']));
        $this->assertSame(['E2E-BACKORDER'], $backorders);
        $this->assertSame(0, Definition::resettable()['E2E-BACKORDER']['qty']);
        $this->assertTrue(Definition::resettable()['E2E-BACKORDER']['stock']);
    }

    public function testRewritesPointAtAFixture(): void
    {
        foreach (Definition::REWRITES as $r) {
            if (($r['entity'] ?? true) === false) {
                $this->assertNotContains($r['target'], array_map([Definition::class, 'urlKey'], array_keys(Definition::products())));
                continue;
            }
            $this->assertContains($r['target'], array_map([Definition::class, 'urlKey'], array_keys(Definition::products())));
        }
    }

    public function testCmsTreesHaveUniqueBlockIdsAndAnObjectRoot(): void
    {
        foreach (Definition::CMS_PAGES as $identifier => $page) {
            $tree = json_decode(Definition::cmsJson($page['tree']), false, 512, JSON_THROW_ON_ERROR);
            $this->assertInstanceOf(\stdClass::class, $tree->root->props, $identifier);
            $ids = array_map(fn (\stdClass $block): string => $block->props->id, $tree->content);
            $this->assertSame($ids, array_unique($ids), $identifier);
            $this->assertStringStartsWith('e2e-', $identifier);
        }
    }
}
