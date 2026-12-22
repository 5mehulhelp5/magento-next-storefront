import { z } from "zod";

import { bearerMatches, BodyTooLarge, readBody } from "@/lib/cache/webhook";
import { env } from "@/lib/config/env";
import { logEvent } from "@/lib/platform/log";
import { maintenanceMode, setMaintenance } from "@/lib/platform/maintenance";

// The storefront's maintenance switch (spec 10, section 6; D-210): POST { "mode": "off" | "checkout" }
// with Authorization: Bearer OPS_TOKEN. `pnpm ops:maintenance <mode>` calls it.

const MAX_BODY_BYTES = 1024;
const Body = z.strictObject({ mode: maintenanceMode });

function answer(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request): Promise<Response> {
  const token = env.opsToken;
  if (!token) return new Response(null, { status: 404 });
  if (!bearerMatches(request.headers.get("authorization"), token)) {
    return answer(401, { error: "unauthorized" });
  }

  let mode: z.infer<typeof maintenanceMode>;
  try {
    const raw = await readBody(request, MAX_BODY_BYTES);
    mode = Body.parse(JSON.parse(new TextDecoder().decode(raw))).mode;
  } catch (error) {
    if (error instanceof BodyTooLarge) return answer(413, { error: "body too large" });
    if (error instanceof SyntaxError || error instanceof z.ZodError) {
      return answer(400, { error: "malformed request" });
    }
    throw error;
  }

  try {
    await setMaintenance(mode);
  } catch (error) {
    console.error("maintenance: the flag could not be written", { error: String(error) });
    return answer(503, { error: "Redis unavailable" });
  }
  logEvent("info", "maintenance.set", { mode });
  return answer(200, { ok: true, mode });
}
