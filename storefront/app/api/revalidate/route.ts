import { ALL_TAG } from "@/lib/cache/tag-names";
import {
  BodyTooLarge,
  BUCKET_KEY,
  checkSignature,
  DELIVERY_TTL_MS,
  deliveryKey,
  isDeliveryId,
  MAX_WEBHOOK_BODY_BYTES,
  parseWebhookPayload,
  readBody,
  revalidationBudget,
} from "@/lib/cache/webhook";
import { env } from "@/lib/config/env";
import {
  dangerouslyDeleteByTag,
  invalidateByTag,
  PurgeApiMissing,
} from "@/lib/platform/invalidation";
import { logEvent } from "@/lib/platform/log";
import { read, setEx, takeTokens } from "@/lib/platform/redis";

// The cache bridge's webhook (spec 01, section 5; Shubo_NextCache, spec 08 section 4). Magento
// retries anything but 2xx with the same delivery ID, so every refusal leaves no trace.

function answer(status: number, body: Record<string, unknown>, headers?: HeadersInit): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

export async function POST(request: Request): Promise<Response> {
  const secret = env.revalidateHmacSecret;
  if (!secret) return new Response(null, { status: 404 });

  let raw: Uint8Array;
  try {
    raw = await readBody(request, MAX_WEBHOOK_BODY_BYTES);
  } catch (error) {
    if (error instanceof BodyTooLarge) return answer(413, { error: "body too large" });
    throw error;
  }

  const secrets = [secret, env.revalidateHmacSecretPrevious].filter(
    (value): value is string => value !== undefined,
  );
  const check = checkSignature(
    raw,
    request.headers.get("x-shubo-timestamp"),
    request.headers.get("x-shubo-signature"),
    secrets,
    Math.floor(Date.now() / 1000),
  );
  if (check !== "ok") {
    logEvent("warn", "webhook.refused", { reason: `signature ${check}` });
    return answer(401, { error: `signature ${check}` });
  }

  const deliveryId = request.headers.get("x-shubo-delivery");
  if (!isDeliveryId(deliveryId)) {
    logEvent("warn", "webhook.refused", { reason: "invalid delivery ID" });
    return answer(400, { error: "invalid delivery ID" });
  }

  // Without Redis the replay check is skipped (revalidation is idempotent); the token bucket below then
  // answers 429, so no unbudgeted calls are issued and Magento retries (spec 01 section 5, D-042).
  const seen = await read(deliveryKey(deliveryId)).catch(() => null);
  if (seen !== null) {
    logEvent("info", "webhook.delivery", { delivery: deliveryId, replay: true });
    return answer(200, { ok: true, replay: true });
  }

  const payload = parseWebhookPayload(new TextDecoder().decode(raw), deliveryId);
  if (!payload) {
    logEvent("warn", "webhook.refused", { delivery: deliveryId, reason: "malformed payload" });
    return answer(400, { error: "malformed payload" });
  }
  const { mode } = payload;
  const tags = payload.mode === "all" ? 1 : payload.immediate.length + payload.others.length;
  const rejected = (level: "warn" | "error", reason: string, error?: unknown) =>
    logEvent(level, "revalidation.rejected", {
      endpoint: "webhook",
      delivery: deliveryId,
      mode,
      tags,
      reason,
      error: error === undefined ? undefined : String(error),
    });

  const calls: Array<() => Promise<void>> = [];
  if (payload.mode === "all") {
    calls.push(() => invalidateByTag([ALL_TAG]));
  } else {
    if (payload.immediate.length > 0) calls.push(() => dangerouslyDeleteByTag(payload.immediate));
    if (payload.others.length > 0) calls.push(() => invalidateByTag(payload.others));
  }

  if (calls.length > 0) {
    // Tokens for the whole request first; without them nothing is issued and Magento retries.
    const { perSecond, burst } = revalidationBudget(env.deployment);
    const taken = await takeTokens(BUCKET_KEY, calls.length, perSecond, burst).catch(
      (error: unknown) => {
        rejected("error", "Redis unavailable", error);
        return null;
      },
    );
    if (!taken) {
      // Ordinary back-pressure, which Magento retries.
      if (taken === false) rejected("warn", "budget exhausted");
      return answer(429, { error: "revalidation budget exhausted" }, { "retry-after": "10" });
    }
    try {
      for (const call of calls) await call();
    } catch (error) {
      if (error instanceof PurgeApiMissing) {
        rejected("error", "purge API unavailable", error);
        return answer(503, { error: "purge API unavailable" });
      }
      rejected("error", "invalidation rejected", error);
      return answer(429, { error: "invalidation rejected" }, { "retry-after": "10" });
    }
  }

  await setEx(deliveryKey(deliveryId), "1", DELIVERY_TTL_MS).catch(() => undefined);
  logEvent("info", "webhook.delivery", { delivery: deliveryId, mode, tags });
  return answer(200, { ok: true, mode, tags });
}
