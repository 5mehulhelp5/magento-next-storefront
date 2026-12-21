import "server-only";

import { z } from "zod";

import { circuitOpen } from "./circuit-breaker";
import { read, set } from "./redis";

// The storefront's maintenance flag (spec 10, section 6; D-210): `ops:maintenance` in Redis, set by
// POST /api/ops/maintenance before planned Magento maintenance. In `checkout` mode browsing goes on
// and the cart's and the checkout's changes are refused. It has no expiry: it holds until switched off.

export const MAINTENANCE_KEY = "ops:maintenance";
/** How long a process keeps the flag it read. */
export const MAINTENANCE_MEMO_MS = 15_000;

export const maintenanceMode = z.enum(["off", "checkout"]);
export type MaintenanceMode = z.infer<typeof maintenanceMode>;

const memo: { mode: Promise<MaintenanceMode> | null; until: number } = { mode: null, until: 0 };

// Fails open: without Redis, or with a value that is no mode, the shop sells.
async function readMode(): Promise<MaintenanceMode> {
  try {
    return maintenanceMode.catch("off").parse((await read(MAINTENANCE_KEY)) ?? "off");
  } catch (error) {
    console.warn("maintenance: the flag could not be read; taken as off", { error: String(error) });
    return "off";
  }
}

function currentMode(): Promise<MaintenanceMode> {
  const now = Date.now();
  if (memo.mode === null || now >= memo.until) {
    memo.mode = readMode();
    memo.until = now + MAINTENANCE_MEMO_MS;
  }
  return memo.mode;
}

/** Writes the flag; throws when Redis cannot be reached. Pages and other processes follow within the memo. */
export async function setMaintenance(mode: MaintenanceMode): Promise<void> {
  await set(MAINTENANCE_KEY, mode);
  memo.mode = Promise.resolve(mode);
  memo.until = Date.now() + MAINTENANCE_MEMO_MS;
}

/**
 * Whether the cart and the checkout may not be changed now: the maintenance flag, or an open circuit
 * (`circuit-breaker.ts`). Asked before a change is sent, never before reading a placement's outcome.
 */
export async function salesPaused(): Promise<boolean> {
  return circuitOpen() || (await currentMode()) === "checkout";
}
