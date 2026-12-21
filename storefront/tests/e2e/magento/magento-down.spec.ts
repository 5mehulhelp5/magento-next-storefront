import { expect, test } from "@playwright/test";

import { en } from "@/messages/en";

import { requiredTestEnv } from "../support/env";
import { hydrated } from "../support/hydration";
import { startForwarder, startOwnServer } from "../support/own-server";
import type { Forwarder } from "../support/own-server";

// Magento down, against local Magento (spec 02 check 8; spec 10 section 4 item 3): a URL visited
// before still resolves (a stale route-cache entry) and renders from cache; an unvisited one is a 503
// with Retry-After; an add is refused with a message. The shared Magento stack is never stopped: a
// second `next start` of the same build talks to Magento through a forwarder this test closes.
// ROUTE_CACHE_FRESH_SECONDS=2 stands in for the ten minutes of freshness. The circuit breaker and the
// maintenance flag, with the checkout: tests/e2e/fixture-origin/resilience.spec.ts.

let forwarder: Forwarder;
let server: Awaited<ReturnType<typeof startOwnServer>> | undefined;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  test.setTimeout(90_000);
  const upstream = new URL(requiredTestEnv("MAGENTO_GRAPHQL_URL"));
  forwarder = await startForwarder(upstream);
  server = await startOwnServer({
    MAGENTO_GRAPHQL_URL: `http://127.0.0.1:${forwarder.port}${upstream.pathname}`,
    ROUTE_CACHE_FRESH_SECONDS: "2",
  });
});

test.afterAll(async () => {
  server?.stop();
  await forwarder?.close();
});

test("check 8: a visited URL renders from cache and an unvisited one is a 503", async ({
  page,
}) => {
  const base = server!.base;
  const visited = await page.goto(`${base}/e2e-simple`);
  expect(visited?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "E2E Simple" })).toBeVisible();

  await forwarder.close();
  // Longer than the route entry's freshness and the in-process map's lifetime.
  await new Promise((resolve) => setTimeout(resolve, 3_000));

  const again = await page.goto(`${base}/e2e-simple`);
  expect(again?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "E2E Simple" })).toBeVisible();

  const add = page.locator('[data-slot="add-to-cart"]:visible');
  await hydrated(add);
  await add.click();
  await expect(page.getByText(en.cart.unavailable).first()).toBeVisible();

  const unvisited = await page.request.get(`${base}/e2e-virtual`, { maxRedirects: 0 });
  expect(unvisited.status()).toBe(503);
  expect(unvisited.headers()["retry-after"]).toBeTruthy();
});
