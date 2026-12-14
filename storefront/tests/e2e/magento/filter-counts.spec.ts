import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { hydrated } from "../support/hydration";

// #552, D-184: every option the filter panel offers counts what the listing gives with that option
// as its facet's only value and the other active filters kept (an option of a facet without an
// active filter: what choosing it as well gives). Against local Magento, for a set of combinations
// built from each listing's own facets: one filter, two and three filter codes, with a sort and on
// a later page, on categories and a search. Price ranges and the subcategory facet are among them.

/** Parameters that are not filters (spec 03, section 3.2). */
const RESERVED = new Set(["q", "p", "sort", "dir"]);
/** Options checked per facet and view, so a run stays within minutes. */
const OPTIONS_PER_FACET = 3;

type Offered = { code: string; value: string; count: number };

/**
 * Loads the URL and waits until the listing store holds its state: the panel marks the URL's values
 * (the server HTML shows the default listing's panel, spec 03 check 2, and a search's count is the
 * store's).
 */
async function settled(page: Page, url: string) {
  await page.goto(url);
  const panel = page.locator('aside [data-slot="filter-panel"]');
  await hydrated(panel);
  const search = new URL(url, "http://localhost").searchParams;
  const activeValues = [...search.entries()]
    .filter(([name]) => !RESERVED.has(name))
    .reduce((sum, [, values]) => sum + values.split(",").length, 0);
  await expect(panel.locator('a[data-slot="filter-option"][aria-current="true"]')).toHaveCount(
    activeValues,
  );
  return panel;
}

/** The panel's options once the page has published its own state: each facet's code, value, count. */
async function offered(page: Page, url: string): Promise<Offered[]> {
  const panel = await settled(page, url);
  return panel.locator("[data-facet]").evaluateAll((facets) =>
    facets.flatMap((facet) => {
      const code = facet.getAttribute("data-facet") ?? "";
      return [...facet.querySelectorAll('a[data-slot="filter-option"]')].map((option) => {
        const href = new URL(option.getAttribute("href") ?? "", location.origin).searchParams;
        const own = new URL(location.href).searchParams;
        const before = (own.get(code) ?? "").split(",").filter(Boolean);
        const after = (href.get(code) ?? "").split(",").filter(Boolean);
        // The link adds its value or, when active, removes it: the value is the difference.
        const value =
          after.find((entry) => !before.includes(entry)) ??
          before.find((entry) => !after.includes(entry)) ??
          "";
        return {
          code,
          value,
          count: Number(option.querySelector("data")?.getAttribute("value")),
        };
      });
    }),
  );
}

/** The products a listing URL gives: Magento's count, as the toolbar shows it. */
async function total(page: Page, url: string): Promise<number> {
  await settled(page, url);
  const count = page.locator('[data-slot="listing-count"]').first();
  await expect(count).toBeVisible();
  return Number((await count.innerText()).replace(/\D/g, ""));
}

/** The URL with `code` set to `value` alone, the other parameters kept, on page 1. */
function alone(url: string, code: string, value: string): string {
  const next = new URL(url, "http://localhost");
  next.searchParams.set(code, value);
  next.searchParams.delete("p");
  return `${next.pathname}${next.search}`;
}

/** The views: the listing, then one, two and three filter codes from its own first options. */
async function views(page: Page, root: string, paged: boolean): Promise<string[]> {
  const first = new Map<string, string>();
  for (const option of await offered(page, root)) {
    if (!first.has(option.code)) first.set(option.code, option.value);
  }
  const picks = [...first.entries()];
  expect(picks.length, `${root} offers at least three facets`).toBeGreaterThanOrEqual(3);
  const withPicks = (count: number, extra: Record<string, string> = {}) => {
    const url = new URL(root, "http://localhost");
    for (const [code, value] of picks.slice(0, count)) url.searchParams.set(code, value);
    for (const [name, value] of Object.entries(extra)) url.searchParams.set(name, value);
    return `${url.pathname}${url.search}`;
  };
  return [
    root,
    withPicks(1),
    withPicks(2),
    withPicks(2, { sort: "name", dir: "desc" }),
    withPicks(3),
    ...(paged ? [withPicks(1, { p: "2" })] : []),
  ];
}

async function expectCounts(page: Page, root: string, paged = false): Promise<void> {
  const mismatches: string[] = [];
  for (const view of await views(page, root, paged)) {
    const perFacet = new Map<string, number>();
    for (const option of await offered(page, view)) {
      const seen = perFacet.get(option.code) ?? 0;
      if (seen >= OPTIONS_PER_FACET || !option.value) continue;
      perFacet.set(option.code, seen + 1);
      const target = alone(view, option.code, option.value);
      const gives = await total(page, target);
      if (gives !== option.count) {
        mismatches.push(
          `${view}: ${option.code}=${option.value} shows ${option.count}, ${target} gives ${gives}`,
        );
      }
    }
  }
  expect(mismatches).toEqual([]);
}

test.describe("filter counts (#552)", () => {
  test.describe.configure({ timeout: 600_000 });

  test("a category with subcategories, swatches, sizes and price", async ({ page }) => {
    await expectCounts(page, "/women/clothing");
  });

  test("a category of three pages", async ({ page }) => {
    await expectCounts(page, "/e2e/paging", true);
  });

  test("a search", async ({ page }) => {
    await expectCounts(page, "/search?q=paging", true);
  });
});
