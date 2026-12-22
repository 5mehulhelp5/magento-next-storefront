import "server-only";

import { MagentoUnavailable } from "@/lib/magento/magento";
import { del, read, setEx, withLock } from "@/lib/platform/redis";

// Magento takes no lock while it cancels an order (2.4.9, `CancelOrder`), and a paid order is
// refunded within that call: a second `cancelOrder` or `confirmCancelOrder` sent while the first
// still runs could refund twice. So the first is noted in Redis before it is sent, by order, for every tab and
// reload; while its answer is unknown nothing is sent again, only the order is read (D-208).

/** How long Magento may go on with a call whose answer was lost: its PHP limit (`php.ini`, 1800 s). */
export const CANCELLATION_SENT_TTL_MS = 30 * 60_000;
/** Redis answers each command within 2 s or fails, so the note is read and written under the lock. */
const LOCK_TTL_MS = 10_000;

/**
 * Runs `send` unless an earlier one for that order is running or was never answered: `null` then.
 * Throws, with nothing sent, when Redis cannot keep the note.
 */
export async function sendCancellationOnce<T>(
  orderId: string,
  send: () => Promise<T>,
): Promise<T | null> {
  const key = `order-cancel:${orderId}`;
  const claim = await withLock(`${key}:lock`, LOCK_TTL_MS, async () => {
    if (await read(key)) return false;
    await setEx(key, "sent", CANCELLATION_SENT_TTL_MS);
    return true;
  });
  if (!claim.acquired || !claim.result) return null;
  let answered = true;
  try {
    return await send();
  } catch (error) {
    answered = !(error instanceof MagentoUnavailable);
    throw error;
  } finally {
    // A note that stays only makes the next press wait for its expiry.
    if (answered) await del(key).catch(() => undefined);
  }
}
