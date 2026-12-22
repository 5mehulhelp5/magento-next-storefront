import "server-only";

import { logEvent } from "./log";

// The circuit breaker around Magento (spec 10, section 6; D-210). Per process. The Magento client
// reports the outcome of every POST here and never asks whether it may call: only the cart's and the
// checkout's own entry points ask, so an open circuit cannot stop `placeOrder` or the read that finds
// out whether an order exists (rule 7 of CLAUDE.md, rule 16 of spec 00). GET reads are left out:
// Varnish answers them from its cache while Magento is down.

/** This many failures in a row open the circuit. */
export const FAILURES_TO_OPEN = 3;
/** Before it has opened, a failure this long after the one before starts the count again. */
export const FAILURE_WINDOW_MS = 30_000;
/** How long the circuit stays open; then calls go through, and one more failure opens it again. */
export const OPEN_MS = 10_000;

const circuit = { failures: 0, failedAt: 0, openUntil: 0 };

/** Magento could not be reached, or answered that it cannot serve (`MagentoUnavailable`). */
export function reportUnavailable(): void {
  const now = Date.now();
  // Once opened, it stays tripped until an answer: while it is open nothing is sent, so the next
  // failure can come long after the last one.
  const tripped = circuit.openUntil !== 0;
  const late = now - circuit.failedAt > FAILURE_WINDOW_MS;
  circuit.failures = late && !tripped ? 1 : circuit.failures + 1;
  circuit.failedAt = now;
  if (circuit.failures >= FAILURES_TO_OPEN) {
    if (now >= circuit.openUntil) logEvent("error", "magento.circuit", { state: "open" });
    circuit.openUntil = now + OPEN_MS;
  }
}

/** Magento answered, whatever it answered: the circuit closes. */
export function reportAnswer(): void {
  if (circuit.openUntil > 0) logEvent("info", "magento.circuit", { state: "closed" });
  circuit.failures = 0;
  circuit.failedAt = 0;
  circuit.openUntil = 0;
}

/** Whether Magento has just failed repeatedly, so a new call would most likely wait for nothing. */
export function circuitOpen(): boolean {
  return Date.now() < circuit.openUntil;
}
