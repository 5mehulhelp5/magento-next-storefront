import {
  bearerMatches,
  BodyTooLarge,
  MAX_MANUAL_BODY_BYTES,
  parseManualRequest,
  readBody,
} from "@/lib/cache/webhook";
import { env } from "@/lib/config/env";
import {
  dangerouslyDeleteByTag,
  invalidateByTag,
  PurgeApiMissing,
} from "@/lib/platform/invalidation";
import { logEvent } from "@/lib/platform/log";

// Manual revalidation for support and for content with no Magento event (spec 01, section 5):
// POST { "tags": [...up to 20], "expire"?: true } or { "all": true }, with Authorization: Bearer OPS_TOKEN.

function answer(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request): Promise<Response> {
  const token = env.opsToken;
  if (!token) return new Response(null, { status: 404 });
  if (!bearerMatches(request.headers.get("authorization"), token)) {
    return answer(401, { error: "unauthorized" });
  }

  let raw: Uint8Array;
  try {
    raw = await readBody(request, MAX_MANUAL_BODY_BYTES);
  } catch (error) {
    if (error instanceof BodyTooLarge) return answer(413, { error: "body too large" });
    throw error;
  }
  const manual = parseManualRequest(new TextDecoder().decode(raw));
  if (!manual) return answer(400, { error: "malformed request" });

  try {
    await (manual.expire ? dangerouslyDeleteByTag(manual.tags) : invalidateByTag(manual.tags));
  } catch (error) {
    const missing = error instanceof PurgeApiMissing;
    logEvent("error", "revalidation.rejected", {
      endpoint: "manual",
      tags: manual.tags.length,
      reason: missing ? "purge API unavailable" : "invalidation rejected",
      error: String(error),
    });
    if (missing) return answer(503, { error: "purge API unavailable" });
    return answer(429, { error: "invalidation rejected" });
  }
  return answer(200, { ok: true, tags: manual.tags, expire: manual.expire });
}
