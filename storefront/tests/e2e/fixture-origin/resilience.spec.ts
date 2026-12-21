import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { setCartCookie } from "../support/cart";
import { requiredTestEnv } from "../support/env";
import { hydrated } from "../support/hydration";
import { startForwarder, startOwnServer } from "../support/own-server";
import type { Forwarder } from "../support/own-server";

// Resilience (P7-7; spec 10, section 4 item 3 and section 6) on the recordings: the maintenance flag
// switched through its endpoint by `pnpm ops:maintenance`, and the circuit breaker opening on a
// Magento that answers 503 and closing once it answers again. On a server of the test's own, with
// its own Redis database, so the flag never reaches the other specs' server. Nothing is placed or
// added: every change here is refused.

const OPS_TOKEN = "e2e-ops-token-".padEnd(40, "x");
const CART = "e2e-board-cart";
const PRODUCT = "/e2e-simple";
/** The breaker's open time (lib/platform/circuit-breaker.ts, OPEN_MS), with some room. */
const REOPENS_AFTER_MS = 11_000;

let forwarder: Forwarder;
let server: Awaited<ReturnType<typeof startOwnServer>> | undefined;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  test.setTimeout(90_000);
  const upstream = new URL(requiredTestEnv("MAGENTO_GRAPHQL_URL"));
  forwarder = await startForwarder(upstream);
  const redis = new URL(requiredTestEnv("REDIS_URL"));
  // By this run's port, so runs in parallel worktrees on one kv rarely share a flag (#159).
  redis.pathname = `/${1 + (forwarder.port % 15)}`;
  server = await startOwnServer({
    MAGENTO_GRAPHQL_URL: `http://127.0.0.1:${forwarder.port}${upstream.pathname}`,
    REDIS_URL: redis.href,
    OPS_TOKEN,
    ROUTE_CACHE_FRESH_SECONDS: "2",
  });
  await maintenance("off");
});

test.afterAll(async () => {
  if (server) await maintenance("off");
  server?.stop();
  await forwarder?.close();
});

async function maintenance(mode: "off" | "checkout"): Promise<void> {
  await promisify(execFile)(
    process.execPath,
    ["scripts/ops-maintenance.mjs", mode, "--origin", server!.base],
    { env: { ...process.env, OPS_TOKEN } },
  );
}

const steps = (page: Page) => page.locator('[data-slot="checkout-step"]');
const paused = (page: Page) => page.locator('main [data-region-error="unavailable"]');

/** Loads the checkout until `shown` is on it: each part of the server keeps the flag for 15 s. */
async function checkoutShows(page: Page, shown: () => Promise<void>): Promise<void> {
  await expect(async () => {
    await page.goto(`${server!.base}/checkout`);
    await shown();
  }).toPass({ timeout: 25_000 });
}

/** Opens the product, adds it, and waits for the message that it was not added. */
async function refusedAdd(page: Page): Promise<void> {
  const response = await page.goto(server!.base + PRODUCT);
  expect(response?.status()).toBe(200);
  const add = page.locator('[data-slot="add-to-cart"]:visible');
  await hydrated(add);
  await add.click();
  await expect(page.getByText(en.cart.unavailable).first()).toBeVisible();
}

test("the maintenance flag switches the checkout's notice on and off while browsing goes on", async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  await setCartCookie(context, CART, server!.base);
  await page.goto(`${server!.base}/checkout`);
  await expect(steps(page)).toHaveCount(3);

  await maintenance("checkout");
  await checkoutShows(page, () =>
    expect(paused(page)).toContainText(en.unavailable.region, { timeout: 2_000 }),
  );
  await expect(page.getByRole("heading", { level: 1, name: en.checkout.pageTitle })).toBeVisible();
  await expect(steps(page)).toHaveCount(0);
  await refusedAdd(page);
  expect(forwarder.posts).not.toContain("AddToCart");

  await maintenance("off");
  await checkoutShows(page, () => expect(steps(page)).toHaveCount(3, { timeout: 2_000 }));
});

test("with Magento down the shop browses, the circuit opens, and it closes once Magento answers", async ({
  page,
  context,
}) => {
  test.setTimeout(60_000);
  await setCartCookie(context, CART, server!.base);
  forwarder.setDown(true);
  try {
    await expect(async () => {
      await page.goto(`${server!.base}/checkout`);
      await expect(paused(page)).toBeVisible();
      const before = forwarder.posts.length;
      await page.goto(`${server!.base}/checkout`);
      await expect(paused(page)).toBeVisible();
      // Open: the checkout is refused without asking Magento.
      expect(forwarder.posts.length).toBe(before);
    }).toPass({ timeout: 20_000 });
    await refusedAdd(page);
    expect(forwarder.posts).not.toContain("AddToCart");

    const unknown = await page.goto(`${server!.base}/e2e-never-visited`);
    expect(unknown?.status()).toBe(503);
    expect(unknown?.headers()["retry-after"]).toBe("60");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.unavailable.title);
  } finally {
    forwarder.setDown(false);
  }

  await new Promise((resolve) => setTimeout(resolve, REOPENS_AFTER_MS));
  await page.goto(`${server!.base}/checkout`);
  await expect(steps(page)).toHaveCount(3);
});
