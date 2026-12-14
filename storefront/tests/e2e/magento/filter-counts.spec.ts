import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { hydrated } from "../support/hydration";

// #552, D-184: the filter panel's counts against what following its own links gives, on local
// Magento, for combinations built from each listing's own facets (one, two and three filter codes,
// two values in one facet, an open-ended price, a sort, a later page) on categories and a search.
// Each offered option's link is followed as the panel renders it:
// - an option of a facet without a chosen value, and any price range (one range at a time): the
//   page it leads to shows the option's count;
// - an option beside a value already chosen in its facet: its count is that value alone with the
//   other filters kept (checked on that URL), and its link adds it, so the page shows the union
//   Magento answers: at least the current products, at most those plus the count;
// - a chosen value: its count is that value alone with the other filters kept; its link removes it.

/** Parameters that are not filters (spec 03, section 3.2). */
const RESERVED = new Set(["q", "p", "sort", "dir"]);
const PRICE = "price";

type Offered = {
  readonly code: string;
  readonly value: string;
  readonly count: number;
  readonly href: string;
  readonly active: boolean;
};

function filterValues(url: string): Map<string, string[]> {
  const values = new Map<string, string[]>();
  for (const [name, value] of new URL(url, "http://localhost").searchParams) {
    if (!RESERVED.has(name)) values.set(name, value.split(",").filter(Boolean));
  }
  return values;
}

/** A value the URL may name that the panel does not list (an open-ended price range), as `code=value`. */
type Unlisted = string | undefined;

/**
 * Loads the URL and waits until the listing store holds its state: the panel marks each chosen
 * value it lists (the server HTML shows the default listing's panel, spec 03 check 2, and a search's
 * count is the store's): every value of the URL but `unlisted`.
 */
async function settled(page: Page, url: string, unlisted?: Unlisted) {
  await page.goto(url);
  const panel = page.locator('aside [data-slot="filter-panel"]');
  await hydrated(panel);
  const marked = [...filterValues(url)].flatMap(([code, values]) =>
    values.filter((value) => `${code}=${value}` !== unlisted),
  ).length;
  await expect(panel.locator('a[data-slot="filter-option"][aria-current="true"]')).toHaveCount(
    marked,
  );
  return panel;
}

/** The products the page shows in all: Magento's count, as the toolbar shows it. */
async function shownTotal(page: Page): Promise<number> {
  const count = page.locator('[data-slot="listing-count"]').first();
  await expect(count).toBeVisible();
  return Number((await count.innerText()).replace(/\D/g, ""));
}

async function total(page: Page, url: string, unlisted?: Unlisted): Promise<number> {
  await settled(page, url, unlisted);
  return shownTotal(page);
}

/** The panel's options, each with its code, the value its link adds or removes, count and link. */
async function offered(page: Page, url: string, unlisted?: Unlisted): Promise<Offered[]> {
  const panel = await settled(page, url, unlisted);
  return panel.locator("[data-facet]").evaluateAll((facets) =>
    facets.flatMap((facet) => {
      const code = facet.getAttribute("data-facet") ?? "";
      return [...facet.querySelectorAll('a[data-slot="filter-option"]')].map((option) => {
        const href = option.getAttribute("href") ?? "";
        const next = new URL(href, location.origin).searchParams;
        const own = new URL(location.href).searchParams;
        const before = (own.get(code) ?? "").split(",").filter(Boolean);
        const after = (next.get(code) ?? "").split(",").filter(Boolean);
        const value =
          after.find((entry) => !before.includes(entry)) ??
          before.find((entry) => !after.includes(entry)) ??
          "";
        return {
          code,
          value,
          count: Number(option.querySelector("data")?.getAttribute("value")),
          href,
          active: option.getAttribute("aria-current") === "true",
        };
      });
    }),
  );
}

/** The URL with `code` set to `value` alone, the other parameters kept, on page 1. */
function alone(url: string, code: string, value: string): string {
  const next = new URL(url, "http://localhost");
  next.searchParams.set(code, value);
  next.searchParams.delete("p");
  return `${next.pathname}${next.search}`;
}

function withParams(root: string, params: Record<string, string>): string {
  const url = new URL(root, "http://localhost");
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  return `${url.pathname}${url.search}`;
}

type View = { readonly url: string; readonly unlisted?: Unlisted };

/**
 * The views: the listing; one, two and three filter codes from its own first options, with a sort,
 * and on page 2 when it has one; two values of one facet beside another filter; and an open-ended
 * price range from the second range's lower bound, which the panel does not list (as before #552).
 */
async function views(page: Page, root: string, paged: boolean): Promise<View[]> {
  const options = await offered(page, root);
  const codes = [...new Set(options.map((option) => option.code))];
  expect(codes.length, `${root} offers at least three facets`).toBeGreaterThanOrEqual(3);
  const firstOf = (code: string) => options.find((option) => option.code === code)?.value ?? "";
  const picks = Object.fromEntries(codes.map((code) => [code, firstOf(code)]));
  const first = (count: number) =>
    Object.fromEntries(codes.slice(0, count).map((c) => [c, picks[c]]));
  const multi = codes.find(
    (code) => code !== PRICE && options.filter((option) => option.code === code).length >= 2,
  );
  expect(multi, `${root} has a facet with two options`).toBeDefined();
  const [a, b] = options.filter((option) => option.code === multi).map((option) => option.value);
  const other = codes.find((code) => code !== multi && code !== PRICE) ?? PRICE;
  const ranges = options.filter((option) => option.code === PRICE).map((option) => option.value);
  const openFrom = (ranges[1] ?? ranges[0] ?? "0-").split("-")[0];
  const open = withParams(root, { [PRICE]: `${openFrom}-`, [other]: picks[other] ?? "" });
  return [
    { url: root },
    { url: withParams(root, first(1)) },
    { url: withParams(root, first(2)) },
    { url: withParams(root, { ...first(2), sort: "name", dir: "desc" }) },
    { url: withParams(root, first(3)) },
    { url: withParams(root, { [multi ?? ""]: `${a},${b}`, [other]: picks[other] ?? "" }) },
    { url: open, unlisted: `${PRICE}=${openFrom}-` },
    ...(paged ? [{ url: withParams(root, { ...first(1), p: "2" }) }] : []),
  ];
}

async function expectCounts(
  page: Page,
  root: string,
  { paged = false, perFacet = Infinity }: { paged?: boolean; perFacet?: number } = {},
): Promise<void> {
  const mismatches: string[] = [];
  for (const view of await views(page, root, paged)) {
    const options = await offered(page, view.url, view.unlisted);
    const current = await shownTotal(page);
    const chosen = filterValues(view.url);
    const seen = new Map<string, number>();
    for (const option of options) {
      const checked = seen.get(option.code) ?? 0;
      if (checked >= perFacet || !option.value) continue;
      seen.set(option.code, checked + 1);
      const where = `${view.url}: ${option.code}=${option.value} shows ${option.count}`;
      const beside = (chosen.get(option.code) ?? []).length > 0 && option.code !== PRICE;
      if (option.active || beside) {
        const target = alone(view.url, option.code, option.value);
        const gives = await total(page, target, view.unlisted);
        if (gives !== option.count) mismatches.push(`${where}, ${target} gives ${gives}`);
      }
      if (option.active) continue;
      // The link as the panel renders it.
      const followed = await total(page, option.href, view.unlisted);
      if (beside) {
        if (followed < current || followed > current + option.count) {
          mismatches.push(
            `${where}, ${option.href} (the union) gives ${followed} beside ${current}`,
          );
        }
      } else if (followed !== option.count) {
        mismatches.push(`${where}, ${option.href} gives ${followed}`);
      }
    }
  }
  expect(mismatches).toEqual([]);
}

test.describe("filter counts (#552)", () => {
  test.describe.configure({ timeout: 900_000 });

  // Every facet, and in each the first five options as the panel lists them: every option of its
  // long colour facet would make this spec too slow for each batch check (#552, coordinator).
  test("a category with subcategories, swatches, sizes and price", async ({ page }) => {
    await expectCounts(page, "/women/clothing", { perFacet: 5 });
  });

  test("a category of three pages", async ({ page }) => {
    await expectCounts(page, "/e2e/paging", { paged: true });
  });

  test("a search", async ({ page }) => {
    await expectCounts(page, "/search?q=paging", { paged: true });
  });
});
