import "server-only";

import { read, setEx, withLock } from "@/lib/platform/redis";

import { PlacementStoreUnavailable } from "./placement";
import type { PlacementStore } from "./placement";

// The placement's state and lock in Redis (spec 06 section 5.2). Any failure of Redis itself is
// `PlacementStoreUnavailable`, on which placement is refused and nothing is sent to Magento; an
// error thrown by the work done under the lock passes through unchanged.

async function guarded<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    throw new PlacementStoreUnavailable("Redis could not keep the placement", { cause: error });
  }
}

export const redisPlacementStore: PlacementStore = {
  read: (key) => guarded(() => read(key)),
  write: (key, value, ttlMs) => guarded(() => setEx(key, value, ttlMs)),
  async withLock(key, ttlMs, fn) {
    let started = false;
    try {
      return await withLock(key, ttlMs, () => {
        started = true;
        return fn();
      });
    } catch (error) {
      if (started) throw error;
      throw new PlacementStoreUnavailable("Redis could not take the placement lock", {
        cause: error,
      });
    }
  },
};
