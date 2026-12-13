import { expect, test } from "@playwright/test";

import { en } from "@/messages/en";

// TEMPORARY DIAGNOSTICS for #504 (removed before the final state): before and after on the same
// loads. Each load records how many `[data-slot="product-price"]` elements the old, unscoped
// locator finds at the moment of the check (above 1, the old assertion fails on strict mode), then
// runs the new assertions. It always fails, so that check:local prints its summary.
const PROBE_RUNS = 60;

test("PROBE #504: old and new price assertions on the same loads", async ({ browser }) => {
  test.setTimeout(PROBE_RUNS * 15_000 + 60_000);
  let oldFails = 0;
  let newFails = 0;
  let thrown = 0;
  const notes: string[] = [];
  let segment = "";
  for (let run = 0; run < PROBE_RUNS; run += 1) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      const response = await page.goto("/linen-wrap-dress");
      if (!segment) {
        const html = (await response?.text().catch(() => "")) ?? "";
        // The smallest out-of-place segment that holds a price.
        const found = [...html.matchAll(/<div hidden id="(S:[^"]+)">/g)]
          .map((match) => {
            const from = (match.index ?? 0) + match[0].length;
            const to = html.indexOf("</div><script>$RC", from);
            return { id: match[1], body: html.slice(from, to < 0 ? undefined : to) };
          })
          .filter((entry) => entry.body.includes('data-slot="product-price"'))
          .sort((a, b) => a.body.length - b.body.length)[0];
        segment = found ? `${found.id} ${found.body.length}B: ${found.body.slice(0, 330)}` : "none";
      }
      await expect(page.getByText("W-DRS-01")).toBeVisible();
      const atCheck = await page.locator('[data-slot="product-price"]').count();
      if (atCheck > 1) oldFails += 1;
      try {
        const price = page.locator('[data-slot="product-price"]:visible');
        await expect(price).toHaveCount(1);
        await expect(price).toContainText(en.product.priceFrom);
        await expect(price).toContainText(/\$[\d,]+\.\d{2}/);
      } catch (error) {
        newFails += 1;
        notes.push(`#${run} new: ${String(error).split("\n")[0]?.slice(0, 120)}`);
      }
    } catch (error) {
      thrown += 1;
      notes.push(`#${run} THROW ${String(error).split("\n")[0]?.slice(0, 120)}`);
    } finally {
      await context.close();
    }
  }
  const counts = `runs=${PROBE_RUNS} old(unscoped, >1 at check)=${oldFails} new(:visible, count 1, text)=${newFails} thrown=${thrown}`;
  expect([counts, ...notes.slice(0, 6), segment, counts].join("\n")).toBe("PROBE");
});
