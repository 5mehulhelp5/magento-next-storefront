#!/usr/bin/env node
// pnpm ops:maintenance <off|checkout> [--origin <https://shop>]
//
// Switches the storefront's maintenance flag (spec 10, section 6) through
// POST /api/ops/maintenance, so no Redis credentials are needed here. OPS_TOKEN, and the origin when
// --origin is not given (STOREFRONT_ORIGIN), come from the environment, or else from .env.local. The
// token is sent only to that origin and is never printed.

import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = "usage: pnpm ops:maintenance <off|checkout> [--origin <https://shop>]";

function fail(message) {
  console.error(`ops:maintenance: ${message}`);
  process.exit(1);
}

let args;
try {
  args = parseArgs({ allowPositionals: true, options: { origin: { type: "string" } } });
} catch (error) {
  fail(`${error.message}\n${USAGE}`);
}
const [mode, ...rest] = args.positionals;
if (!["off", "checkout"].includes(mode) || rest.length) fail(USAGE);

const envFile = path.join(APP, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);
const token = process.env.OPS_TOKEN;
if (!token) fail("OPS_TOKEN is not set (environment or .env.local)");

let origin;
try {
  origin = new URL(args.values.origin ?? process.env.STOREFRONT_ORIGIN ?? "");
} catch {
  fail("no valid origin: pass --origin or set STOREFRONT_ORIGIN");
}
const local = ["localhost", "127.0.0.1", "shop.test"].includes(origin.hostname);
if (origin.protocol !== "https:" && !local) fail("the token is sent over https only");

try {
  const response = await fetch(new URL("/api/ops/maintenance", origin), {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ mode }),
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 404) fail(`${origin.origin} answered 404: OPS_TOKEN is not set there`);
  if (response.status !== 200) fail(`${origin.origin} answered ${response.status}`);
} catch (error) {
  fail(`${origin.origin} could not be reached (${error.cause?.code ?? error.name})`);
}
console.log(`ops:maintenance: ${mode} at ${origin.origin}; every process follows within 15 s`);
