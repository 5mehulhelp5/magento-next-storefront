import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

import { afterAll, describe, expect, it, vi } from "vitest";

import { MagentoUnavailable } from "@/lib/magento/magento";
import { sendCancellationOnce } from "@/lib/order/cancellation";
import { disconnect } from "@/lib/platform/redis";

// One cancellation at a time (D-208), against a real Redis or Valkey at REDIS_URL.
afterAll(disconnect);

describe("sendCancellationOnce", () => {
  it("sends one of many presses at once", async () => {
    const order = randomUUID();
    const send = vi.fn(async () => {
      await sleep(300);
      return "canceled";
    });
    const results = await Promise.all(
      Array.from({ length: 8 }, () => sendCancellationOnce(order, send)),
    );
    expect(send).toHaveBeenCalledTimes(1);
    expect(results.filter((result) => result === "canceled")).toHaveLength(1);
    expect(results.filter((result) => result === null)).toHaveLength(7);
  });

  it("keeps the note after a lost answer, and clears it after any other", async () => {
    const order = randomUUID();
    const again = vi.fn(async () => "canceled");
    const answered = new Error("Magento answered an error");
    await expect(sendCancellationOnce(order, () => Promise.reject(answered))).rejects.toBe(
      answered,
    );
    const lost = new MagentoUnavailable("Magento request timed out", { operation: "CancelOrder" });
    await expect(sendCancellationOnce(order, () => Promise.reject(lost))).rejects.toBe(lost);
    await expect(sendCancellationOnce(order, again)).resolves.toBeNull();
    expect(again).not.toHaveBeenCalled();
  });
});
