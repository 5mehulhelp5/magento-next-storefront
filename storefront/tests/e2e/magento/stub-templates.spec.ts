import { expect, test } from "@playwright/test";

import { en } from "@/messages/en";

import { E2E_CMS_PAGE, E2E_HERO_TITLE } from "../support/editor";

// The Phase 1 stub templates (P1-13) at their public URLs, through the proxy, against local
// Magento's demo catalogue (Shubo_SampleCatalog, spec 08 section 7). Replaced in Phases 2–3.

// The home page's <h1> is its leading Hero's title (the CMS home page, P3-9; D-108).
const pages: { path: string; template: string; heading: string; level?: number }[] = [
  { path: "/", template: "home", heading: "The Linen Edit" },
  { path: "/women/clothing/dresses", template: "category", heading: "Dresses" },
  { path: "/women/clothing/dresses?color=1", template: "category", heading: "Dresses" },
  { path: "/linen-wrap-dress", template: "product", heading: "Linen Wrap Dress" },
  { path: `/${E2E_CMS_PAGE}`, template: "cms", heading: E2E_HERO_TITLE },
  { path: "/no-such-page-p1-13", template: "not-found", heading: en.notFound.title },
];

for (const { path, template, heading, level = 1 } of pages) {
  test(`${path} renders the ${template} template`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(template === "not-found" ? 404 : 200);
    await expect(page.locator(`main[data-template="${template}"]`)).toBeVisible();
    await expect(page.getByRole("heading", { level, name: heading })).toBeVisible();
  });
}

test("the product page shows its SKU and Magento's price", async ({ page }) => {
  await page.goto("/linen-wrap-dress");
  await expect(page.getByText("W-DRS-01")).toBeVisible();
  const price = page.locator('[data-slot="product-price"]');
  await expect(price).toContainText(en.product.priceFrom);
  await expect(price).toContainText(/\$[\d,]+\.\d{2}/);
});

test("a category URL with listing parameters is served by the refine view", async ({ page }) => {
  await page.goto("/women/clothing/dresses?color=1");
  await expect(page.locator('main[data-template="category"] [data-view="refine"]')).toBeVisible();
  await page.goto("/women/clothing/dresses");
  await expect(page.locator('main[data-template="category"] [data-view="default"]')).toBeVisible();
});

// TEMPORARY DIAGNOSTICS for #504 (removed before the final state): the product page loaded many
// times, each in a fresh context, with a timeline of the price slot's states, the page's fetches
// (Server Actions "A", router RSC requests "R") and the load event, relative to navigation start.
// It always fails, so that check:local prints its summary (the step log's last 30 lines).
const PROBE_RUNS = 40;

const probeInit = () => {
  const log: [string, number][] = [];
  (window as unknown as { __probe: typeof log }).__probe = log;
  const rec = (key: string) => log.push([key, Math.round(performance.now())]);
  let last = "";
  const check = () => {
    const prices = document.querySelectorAll('[data-slot="product-price"]');
    const el = prices[0];
    const err = document.querySelector("[data-region-error]");
    const state = !el
      ? err
        ? `err:${err.getAttribute("data-region-error")}`
        : "absent"
      : el.getAttribute("aria-busy")
        ? "busy"
        : (el.textContent ?? "").includes("From")
          ? "from"
          : `other:${(el.textContent ?? "").slice(0, 16)}`;
    const sku = document.querySelector('[data-slot="product"][data-sku="W-DRS-01"]') ? "S" : "-";
    const where = [...prices]
      .map((price) => {
        const hidden = price.closest("[hidden]");
        return hidden ? `h:${hidden.id || "?"}` : "v";
      })
      .join(",");
    const now = `${state}${prices.length > 1 ? `x${prices.length}[${where}]` : ""}/${sku}`;
    if (now !== last) {
      last = now;
      rec(now);
    }
  };
  new MutationObserver(check).observe(document, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["aria-busy", "data-region-error", "data-slot"],
  });
  addEventListener("load", () => rec("load"));
  const original = window.fetch;
  window.fetch = async function (this: Window, input: RequestInfo | URL, init?: RequestInit) {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : {}));
    const url = input instanceof Request ? input.url : String(input);
    const tag = headers.has("next-action")
      ? "A"
      : headers.has("rsc") || url.includes("_rsc")
        ? "R"
        : "F";
    if (tag !== "A") return original.call(this, input, init);
    rec(`${tag}>`);
    try {
      const response = await original.call(this, input, init);
      rec(`${tag}<${response.status}`);
      return response;
    } catch (error) {
      rec(`${tag}!`);
      throw error;
    }
  } as typeof fetch;
};

test("PROBE #504: the product page's price over many loads", async ({ browser }) => {
  test.setTimeout(PROBE_RUNS * 15_000 + 60_000);
  const rows: { ok: boolean; line: string; changedAfterLoad: boolean; loadMs: number }[] = [];
  for (let run = 0; run < PROBE_RUNS; run += 1) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(`pe:${error.message.slice(0, 60)}`));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`ce:${message.text().slice(0, 60)}`);
      });
      await page.addInitScript(probeInit);
      const response = await page.goto("/linen-wrap-dress");
      const html = (await response?.text().catch(() => "")) ?? "";
      let failed = "";
      try {
        await expect(page.getByText("W-DRS-01")).toBeVisible();
      } catch (error) {
        failed = `sku:${String(error).split("\n")[0]?.slice(0, 60)}`;
      }
      if (!failed) {
        try {
          await expect(page.locator('[data-slot="product-price"]')).toContainText(
            en.product.priceFrom,
            { timeout: 5000 },
          );
        } catch {
          failed = "price";
        }
      }
      await page.waitForTimeout(3000);
      const log = await page.evaluate(
        () => (window as unknown as { __probe: [string, number][] }).__probe,
      );
      const load = log.find(([key]) => key === "load")?.[1] ?? -1;
      const states = log.filter(([key]) => /^(from|busy|absent|err|other)/.test(key));
      const changedAfterLoad = load >= 0 && states.some(([, at]) => at > load);
      // The out-of-place segments that hold a price: their id, size and where they start.
      const segments = [...html.matchAll(/<div hidden id="(S:[^"]+)">/g)]
        .map((match) => {
          const start = match.index ?? 0;
          const end = html.indexOf("<script>$RC", start);
          const body = html.slice(start, end < 0 ? undefined : end);
          return body.includes('data-slot="product-price"')
            ? `${match[1]}:${body.length}B@${start}`
            : null;
        })
        .filter(Boolean);
      const server = `${html.includes("$RX") ? " html:$RX" : ""} html=${html.length}B seg[${segments.join(" ")}]`;
      rows.push({
        ok: !failed,
        changedAfterLoad,
        loadMs: load,
        line: `#${run}${failed ? ` FAIL(${failed})` : ""}${server} ${log.map(([k, at]) => `${k}@${at}`).join(" ")}${errors.length ? ` ${errors.slice(0, 2).join(" | ")}` : ""}`,
      });
    } catch (error) {
      rows.push({
        ok: false,
        changedAfterLoad: false,
        loadMs: -1,
        line: `#${run} THROW ${String(error).slice(0, 120)}`,
      });
    } finally {
      await context.close();
    }
  }
  const fails = rows.filter((row) => !row.ok);
  const changed = rows.filter((row) => row.changedAfterLoad);
  const loads = rows
    .map((row) => row.loadMs)
    .filter((ms) => ms >= 0)
    .sort((a, b) => a - b);
  const lines = [
    `runs=${rows.length} fail=${fails.length} stateChangedAfterLoad=${changed.length} load median=${loads[loads.length >> 1]} max=${loads.at(-1)} noLoad=${rows.length - loads.length}`,
    ...fails.slice(0, 5).map((row) => row.line.slice(0, 700)),
    ...changed
      .filter((row) => row.ok)
      .slice(0, 4)
      .map((row) => row.line.slice(0, 500)),
  ];
  expect(lines.join("\n")).toBe("PROBE");
});
