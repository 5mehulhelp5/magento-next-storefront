import "server-only";

import { createHmac, randomBytes } from "node:crypto";

import { env } from "@/lib/config/env";

// Without the origin secret (CI, local) a hash is comparable within one process only.
const processKey = randomBytes(32);

/** Never throws, whatever the environment lacks: a log must not fail the order it is about. */
function key(): string | Buffer {
  try {
    return env.originSecret ?? processKey;
  } catch {
    return processKey;
  }
}

/**
 * A short name for a value that must not leave the server (a call's variables, a cart ID), for spans
 * and logs: equal values have equal names on every instance. Keyed, because an e-mail address or an
 * order number could be found again from a plain hash by trying values.
 */
export function privateHash(value: string): string {
  return createHmac("sha256", key()).update(`observability:${value}`).digest("hex").slice(0, 16);
}
