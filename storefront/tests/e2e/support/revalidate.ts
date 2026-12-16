import { createHmac, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import type { APIRequestContext } from "@playwright/test";
import { expect } from "@playwright/test";

// The revalidation webhook as Shubo_NextCache sends it (spec 01 section 5; lib/cache/webhook.ts),
// signed with the secret scripts/e2e.mjs gives its own fixtures build (#619). Fixtures mode only.

/** Invalidates `tags` through the signed webhook, as a product save in Magento would. */
export async function revalidateTags(request: APIRequestContext, tags: string[]): Promise<void> {
  const secret = process.env.REVALIDATE_HMAC_SECRET;
  if (!secret) throw new Error("REVALIDATE_HMAC_SECRET is unset: run through scripts/e2e.mjs");
  const id = randomUUID();
  const body = JSON.stringify({ version: 1, id, mode: "tags", tags });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", secret).update(`${timestamp}.`).update(body).digest("hex");
  const response = await request.post("/api/revalidate", {
    data: body,
    headers: {
      "content-type": "application/json",
      "x-shubo-timestamp": timestamp,
      "x-shubo-signature": `v1=${signature}`,
      "x-shubo-delivery": id,
    },
  });
  expect(response.status(), await response.text()).toBe(200);
}

/**
 * A product's own cache tag, `cat_p_<id>`, from the recorded prices of its SKU: Magento's UID is
 * the base64 of the ID (lib/cache/tags.ts).
 */
export function productTagOf(sku: string): string {
  const folder = path.join(process.cwd(), "tests/fixtures/origin/ProductPrices");
  for (const file of readdirSync(folder)) {
    const recording = JSON.parse(readFileSync(path.join(folder, file), "utf8")) as {
      variables?: { sku?: string };
      response?: { data?: { products?: { items?: Array<{ uid?: string }> } } };
    };
    if (recording.variables?.sku !== sku) continue;
    const uid = recording.response?.data?.products?.items?.[0]?.uid;
    if (uid) return `cat_p_${Buffer.from(uid, "base64").toString("utf8")}`;
  }
  throw new Error(`no recorded prices for ${sku}`);
}
