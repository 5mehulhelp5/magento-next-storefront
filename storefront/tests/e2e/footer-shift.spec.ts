import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// The footer on a page short enough to show it at first paint (#571, research 19-skeletons section
// 3.1): what the static shell paints before any script runs must already be the footer the page
// settles on. The page is loaded once with every `<script>` removed, so no Suspense boundary that
// React wrote out of place is revealed (the audit's "held" pass), and once as served; the footer's
// height, and the boxes of its columns and the rule under them from the footer's own top, must be
// the same in both, within spec 11's ±1 px. They are measured from the footer's top because what is
// above the footer is not its own (the 404 page's category chips, a separate issue).

const TOLERANCE = 1;
const PAGES = [
  { name: "a CMS page", path: "/e2e-cms" },
  { name: "the 404 page", path: "/e2e-no-such-page" },
] as const;
const WIDTHS = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
] as const;

type Box = { x: number; y: number; width: number; height: number };

const footerBoxes = (page: Page) =>
  page.evaluate((): Record<string, Box | null> => {
    const footer = document.querySelector('footer[data-slot="footer"]');
    if (!footer) return {};
    const origin = footer.getBoundingClientRect();
    const box = (element: Element | null): Box | null => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y - origin.y, width: rect.width, height: rect.height };
    };
    return {
      footer: { x: origin.x, y: 0, width: origin.width, height: origin.height },
      columns: box(footer.querySelector('[data-slot="footer-columns"]')),
      rule: box(footer.querySelector("hr")),
    };
  });

function differences(held: Record<string, Box | null>, settled: Record<string, Box | null>) {
  const lines: string[] = [];
  if (Object.keys(held).length === 0) return ["no footer in the shell"];
  for (const [key, was] of Object.entries(held)) {
    const now = settled[key];
    if (!was || !now) {
      lines.push(`${key} ${was ? "gone once settled" : "missing in the shell"}`);
      continue;
    }
    for (const property of ["x", "y", "width", "height"] as const) {
      if (Math.abs(was[property] - now[property]) > TOLERANCE) {
        lines.push(
          `${key} ${property} ${Math.round(was[property])} → ${Math.round(now[property])}`,
        );
      }
    }
  }
  return lines;
}

for (const { name, path } of PAGES) {
  for (const viewport of WIDTHS) {
    test(`${name}'s footer at ${viewport.width} px is painted whole by the static shell`, async ({
      browser,
    }) => {
      const heldContext = await browser.newContext({ viewport });
      const held = await heldContext.newPage();
      await held.route(
        (url) => url.pathname === path,
        async (route) => {
          const response = await route.fetch();
          const body = (await response.text()).replace(/<script\b[\s\S]*?<\/script>/gi, "");
          await route.fulfill({ response, body });
        },
      );
      await held.goto(path);
      await expect(held.locator('footer[data-slot="footer"] hr')).toBeVisible();
      const before = await footerBoxes(held);
      await heldContext.close();

      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      await page.goto(path);
      // Settled: React has revealed every boundary it wrote out of place (its hidden `S:` segments).
      await page.waitForLoadState("networkidle");
      await page.waitForFunction(() => !document.querySelector('div[hidden][id^="S:"]'));
      const after = await footerBoxes(page);
      await context.close();

      expect(differences(before, after)).toEqual([]);
    });
  }
}
