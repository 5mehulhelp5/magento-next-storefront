import { createClient, ErrorReply, type RedisClientType } from "@redis/client";

import { env } from "@/lib/config/env";

export type LockOutcome<T> = { acquired: true; result: T } | { acquired: false };

export class RedisUnavailable extends Error {
  override name = "RedisUnavailable";
}

// One deadline per call covers connecting and the command: node-redis's own command timeout stops
// once a command is written, so a stalled server or a half-open socket would otherwise hang.
const DEADLINE_MS = 2_000;
// After a failed connect or a missed deadline, calls reject at once for this long instead of each
// waiting out its own deadline.
const UNAVAILABLE_MS = 5_000;
const RECONNECT_ATTEMPTS = 2;

// Deletes the lock only while it still holds this holder's token, so a holder whose lock expired
// never releases the next holder's lock.
const RELEASE_LOCK = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;

// A token bucket in one hash (tokens, refill time in ms), refilled from Redis's own clock so every
// instance shares one budget. Takes all ARGV[1] tokens or none; returns 1 when taken.
const TAKE_TOKENS = `
local count = tonumber(ARGV[1])
local rate = tonumber(ARGV[2])
local burst = tonumber(ARGV[3])
local now = redis.call("time")
local nowMs = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local state = redis.call("hmget", KEYS[1], "tokens", "at")
local tokens = tonumber(state[1]) or burst
local at = tonumber(state[2]) or nowMs
tokens = math.min(burst, tokens + math.max(0, nowMs - at) * rate / 1000)
local taken = 0
if tokens >= count then
  tokens = tokens - count
  taken = 1
end
redis.call("hset", KEYS[1], "tokens", tostring(tokens), "at", tostring(nowMs))
redis.call("pexpire", KEYS[1], math.ceil(burst / rate * 1000) + 60000)
return taken`;

type Connection = { client: RedisClientType; ready: Promise<RedisClientType> };

let current: Connection | undefined;
let unavailableUntil = 0;

function discard(connection: Connection, failed: boolean): void {
  if (failed) unavailableUntil = Date.now() + UNAVAILABLE_MS;
  if (current === connection) current = undefined;
  connection.client.destroy();
}

function open(): Connection {
  if (current) return current;

  let wasReady = false;
  const client: RedisClientType = createClient({
    url: env.redisUrl,
    // Callers decide what an unreachable Redis means (spec 01 section 5, spec 06), so commands
    // fail at once instead of queueing until a reconnect that may never come.
    disableOfflineQueue: true,
    socket: {
      connectTimeout: DEADLINE_MS,
      // Only a connection that was ready is retried; a first connect that fails is remembered.
      reconnectStrategy: (retries, cause) =>
        wasReady && retries < RECONNECT_ATTEMPTS ? 100 * (retries + 1) : cause,
    },
  });
  const connection: Connection = { client, ready: client.connect().then(() => client) };

  // node-redis throws an unhandled 'error' event (and crashes the process) without a listener.
  client.on("error", (error: unknown) => console.warn("Redis:", error));
  client.on("ready", () => {
    wasReady = true;
  });
  client.on("terminated", () => discard(connection, true));
  client.on("end", () => {
    if (current === connection) current = undefined;
  });
  connection.ready.catch(() => discard(connection, true));

  current = connection;
  return connection;
}

async function run<T>(command: (client: RedisClientType) => Promise<T>): Promise<T> {
  if (Date.now() < unavailableUntil)
    throw new RedisUnavailable("Redis was unreachable moments ago");

  const connection = open();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      discard(connection, true);
      reject(new RedisUnavailable(`Redis did not answer within ${DEADLINE_MS} ms`));
    }, DEADLINE_MS);
  });
  try {
    return await Promise.race([connection.ready.then(command), deadline]);
  } catch (error) {
    // Only Redis's own replies (ErrorReply) are command errors; anything else from the client means
    // Redis could not be reached: a failed connect, a closed or reconnecting client, a dropped socket.
    if (error instanceof RedisUnavailable || error instanceof ErrorReply) throw error;
    throw new RedisUnavailable("Redis could not be reached", { cause: error });
  } finally {
    clearTimeout(timer);
  }
}

function assertTtl(ttlMs: number): void {
  if (!Number.isSafeInteger(ttlMs) || ttlMs < 1) {
    throw new RangeError(`Redis TTL must be a positive whole number of milliseconds, got ${ttlMs}`);
  }
}

export function read(key: string): Promise<string | null> {
  return run((client) => client.get(key));
}

export async function setEx(key: string, value: string, ttlMs: number): Promise<void> {
  assertTtl(ttlMs);
  await run((client) => client.set(key, value, { expiration: { type: "PX", value: ttlMs } }));
}

/** Writes a value that has no expiry. */
export async function set(key: string, value: string): Promise<void> {
  await run((client) => client.set(key, value));
}

export async function del(key: string): Promise<boolean> {
  return (await run((client) => client.del(key))) > 0;
}

/**
 * Runs `fn` while holding `key`, or returns `{ acquired: false }` at once when another holder has
 * it. Never waits. The lock expires after `ttlMs` even if `fn` is still running. A failed release
 * is ignored (the lock then expires), so it never hides `fn`'s result or error.
 */
export async function withLock<T>(
  key: string,
  ttlMs: number,
  fn: () => Promise<T>,
): Promise<LockOutcome<T>> {
  assertTtl(ttlMs);
  const token = crypto.randomUUID();
  const set = await run((client) =>
    client.set(key, token, { condition: "NX", expiration: { type: "PX", value: ttlMs } }),
  );
  if (set !== "OK") return { acquired: false };

  try {
    return { acquired: true, result: await fn() };
  } finally {
    await run((client) => client.eval(RELEASE_LOCK, { keys: [key], arguments: [token] })).catch(
      () => undefined,
    );
  }
}

/**
 * Takes `count` tokens from the bucket at `key` (refilling at `perSecond`, holding at most `burst`),
 * all or none. Never waits: false when there are not enough.
 */
export async function takeTokens(
  key: string,
  count: number,
  perSecond: number,
  burst: number,
): Promise<boolean> {
  if (!Number.isSafeInteger(count) || count < 1 || count > burst || !(perSecond > 0)) {
    throw new RangeError("takeTokens needs 1 <= count <= burst and a positive rate");
  }
  const taken = await run((client) =>
    client.eval(TAKE_TOKENS, {
      keys: [key],
      arguments: [String(count), String(perSecond), String(burst)],
    }),
  );
  return taken === 1;
}

/** Closes the shared connection and forgets past failures. For tests and scripts. */
export async function disconnect(): Promise<void> {
  const connection = current;
  current = undefined;
  unavailableUntil = 0;
  if (!connection) return;
  const client = await connection.ready.catch(() => undefined);
  if (client?.isOpen) await client.close();
}
