#!/usr/bin/env node
// pnpm test:e2e [--origin=magento|fixtures] [--record [--prune]] [--reuse-build] [playwright arguments]
//
// Browser tests against `next build && next start` (spec 10, sections 1 and 2; D-053).
//
// Ports: `next start` listens on E2E_PORT and the fixture origin on E2E_FIXTURE_PORT. Each one left
// unset is a free port, so runs in parallel worktrees do not collide (#159): the fixture origin binds
// port 0 itself and reports the port it got; `next start`'s is picked after the build, just before
// Playwright starts it, so nothing else has minutes to take it, and passed on as E2E_PORT to
// playwright.config.ts.
//
// Origins:
// - magento (default): the build and the server talk to local Magento (MAGENTO_GRAPHQL_URL from
//   .env.local). Runs the Playwright project "magento": every spec except tests/e2e/fixture-origin/.
// - fixtures: tests/fixtures/server.mjs answers from the recordings in tests/fixtures/origin/, and
//   MAGENTO_GRAPHQL_URL points at it for the build and the server. Runs the project "fixture-origin":
//   every spec except tests/e2e/magento/. This is what CI runs. A request without a recording fails
//   the run. The fixture origin also plays the CMS editor's entry exchange, so MAGENTO_ORIGIN points
//   at it and EDITOR_HMAC_SECRET is a value made for the run.
// - --record (pnpm fixtures:record): the fixtures origin, recording from local Magento as it goes.
//   It merges into the committed set (#201, D-076): which product pages a run prefetches varies
//   with timing, viewport and worker order, so a recording this run did not ask for is kept, and
//   once the tests are over it is refreshed from Magento with the document this run sent for its
//   operation. One that cannot be refreshed is kept and listed. --prune removes those shown to be
//   stale (operation not sent, or Magento answers with errors), never one an outage kept from being
//   refreshed, and only after a passing run of the whole suite (no arguments besides --workers).
//   Before anything is built or recorded, local Magento rebuilds its catalogue-rule prices (#446).
//   After the tests, Magento writes every board cart again (Shubo_E2eFixtures' carts/reset), and
//   every recording of a query on one is asked again, so a board cart's reads hold the state its
//   reset writes, never the cart as a test's add left it (#589).
//
// The test pages in tests/e2e/pages/ are copied into app/[store]/(shop)/(e2e-fixture)/e2e/, and those
// in tests/e2e/editor-pages/ (editor code: Puck and the editor's fields, P3-7) into
// app/[store]/(editor)/(e2e-fixture)/e2e/, route groups .gitignore excludes, so they exist only in
// this build. Their URLs (/default/e2e/…) end in a
// segment with a file extension under the store code, which the proxy passes to the router (D-072).
// After the build, scripts/check-shell-tags.mjs counts the cache tags on each prerendered shell in its
// output and fails the run above 128 (spec 01, section 4; #157), and scripts/check-bundles.mjs fails it
// when a browser chunk of a route outside (editor) holds Puck (spec 04 check 10) or catalogue text
// (spec 03 section 8, D-129). Both read this
// build, so CI's `test:e2e --origin=fixtures` runs them with no build of their own.
//
// --reuse-build (local runs, #280; `pnpm check:local` passes it): with the fixture origin, the build
// is kept in .next-e2e-reuse/fixtures/ with its fingerprint (scripts/build-stamp.mjs: the files that
// reach the build, the variables it reads, Node), and a later run whose fingerprint is equal uses a
// copy of it instead of building: `test:e2e --origin=fixtures` and `test:design` share one build.
// Each run starts from the pristine copy (APFS clones), since `next start` writes revalidated pages
// into its output folder. The fixture origin listens on the kept build's port, which the build
// baked into MAGENTO_GRAPHQL_URL; when that port is taken, or anything differs, it builds anew.
// Every new build starts cold: Turbopack's compile cache is not kept between builds (D-109, #314).
// Tailwind resolves the stylesheet's imports (tokens.css) and scans the sources for class names
// itself, so a warm cache could hand back a stylesheet that no longer matches its sources: false
// failures, or false passes, that a re-run on the same build repeats. A cold build costs about
// 10 s. A local-Magento build is never reused: it prerenders Magento's data, which no fingerprint
// sees. Without the flag (CI), every run builds from scratch and keeps nothing.
//
// `next build` runs with the Instant Navigation testing API (EXPOSE_TESTING_API=1, for
// @next/playwright's instant()) into its own output folder; afterwards, also on Ctrl+C, the copies
// and that folder are removed and tsconfig.json and next-env.d.ts, which `next build` rewrites, are
// restored.
//
// Stopping (#372): the build, Playwright and the fixture origin each run in a process group of
// their own (scripts/process-group.mjs), asynchronously, so a SIGINT, SIGTERM or SIGHUP is handled
// at any moment: SIGINT goes to every group, what is left after the grace period is killed, then
// the clean-up above runs. Playwright starts `next start` in a group of its own and stops it on
// SIGINT; whatever still listens on the port this run gave `next start` is killed too, in case
// Playwright itself was killed.

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { constants, cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import { parseEnv } from "node:util";

import { buildFingerprint, describeHead } from "./build-stamp.mjs";
import { checkBundles } from "./check-bundles.mjs";
import { checkShellTags } from "./check-shell-tags.mjs";
import { keepBuildRewrites } from "./next-build-rewrites.mjs";
import { isOwnServer, isStopping, onStop, runInGroup, spawnInGroup } from "./process-group.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGES = path.join(APP, "tests/e2e/pages");
const GROUP = path.join(APP, "app/[store]/(shop)/(e2e-fixture)");
const EDITOR_PAGES = path.join(APP, "tests/e2e/editor-pages");
const EDITOR_GROUP = path.join(APP, "app/[store]/(editor)/(e2e-fixture)");
const DIST_DIR = ".next-e2e";
/** Local Magento's media host, in every image URL of the recordings (tests/fixtures/origin/). */
const RECORDED_MEDIA_ORIGIN = "http://api.shop.test:8180";
const BIN = path.join(APP, "node_modules/.bin");

const OWN_FLAGS = new Set([
  "--origin=magento",
  "--origin=fixtures",
  "--record",
  "--prune",
  "--reuse-build",
]);
const argv = process.argv.slice(2);
const record = argv.includes("--record");
const prune = argv.includes("--prune");
const reuse = argv.includes("--reuse-build");
if (reuse && record) {
  console.error("--reuse-build is not for --record: recording changes the build's inputs");
  process.exit(2);
}
if (prune && !record) {
  console.error("--prune is for --record (pnpm fixtures:record --prune)");
  process.exit(2);
}
// Pruning removes the recordings of operations the run did not send, so it needs the whole suite:
// a spec path, --grep, --shard or --last-failed would make it delete most of the set.
const filters = argv.filter(
  (arg, i) =>
    !OWN_FLAGS.has(arg) &&
    !/^(--workers|-j)(=\S+)?$/.test(arg) &&
    !(/^(--workers|-j)$/.test(argv[i - 1] ?? "") && /^\d+%?$/.test(arg)),
);
if (prune && filters.length) {
  console.error(`--prune runs the whole suite; remove ${filters.join(" ")}`);
  process.exit(2);
}
const origin = record || argv.includes("--origin=fixtures") ? "fixtures" : "magento";
const playwrightArgs = argv.filter((arg) => !OWN_FLAGS.has(arg));

// --reuse-build's folder for this origin: the kept build and its stamp. `turbopack/` is where
// D-098 kept the compile cache; a build removes what is left of it.
const REUSE = path.join(APP, ".next-e2e-reuse", origin);
const KEPT = path.join(REUSE, "build");
const STAMP = path.join(REUSE, "stamp.json");
const COMPILE_CACHE = path.join(REUSE, "turbopack");
if (!playwrightArgs.some((arg) => arg.startsWith("--project"))) {
  playwrightArgs.push(`--project=${origin === "fixtures" ? "fixture-origin" : "magento"}`);
}

/** Undoes what `next build` rewrites in the app: tsconfig.json and next-env.d.ts. */
const restoreRewrites = keepBuildRewrites(APP);

let fixtureServer = null;
/** The port this run gave `next start`, and when it launched Playwright, once it has. */
let serverPort = null;
let playwrightSince = 0;

/** A port number from E2E_PORT-style variables, or null when the variable is unset. */
function portFromEnv(name) {
  const value = process.env[name];
  if (!value) return null;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(`${name} must be a port number, not "${value}"`);
    process.exit(2);
  }
  return port;
}

/** A free port from the operating system. */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    // All interfaces, as `next start` listens; free there is free on 127.0.0.1 too.
    server.listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

// Checked before the build, so a bad value does not cost one.
const ENV_PORT = portFromEnv("E2E_PORT");
const ENV_FIXTURE_PORT = origin === "fixtures" ? portFromEnv("E2E_FIXTURE_PORT") : null;
let fixtureOrigin = "";
// The editor's signing secret shared by the fixture origin and `next start` in fixtures mode.
const fixtureEditorSecret = randomBytes(32).toString("hex");
// The revalidation webhook's secret for `next start` and the specs in fixtures mode, so a spec can
// refresh a page built in advance (tests/e2e/support/revalidate.ts; #619). Made per run, never printed.
const fixtureRevalidateSecret = randomBytes(32).toString("hex");

/**
 * Kills the `next-server` this run started if it still listens on `port` (Playwright stops it
 * unless Playwright itself was killed). Only a server that is provably this run's is touched
 * (isOwnServer: in this app, started after Playwright was launched), never one that already held
 * the port.
 */
function stopServerOn(port) {
  const pids = spawnSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"], {
    encoding: "utf8",
  })
    .stdout?.split("\n")
    .map(Number)
    .filter((pid) => pid > 0 && pid !== process.pid);
  for (const pid of pids ?? []) {
    const read = (args) => spawnSync(args[0], args.slice(1), { encoding: "utf8" }).stdout ?? "";
    const listener = {
      command: read(["ps", "-o", "args=", "-p", String(pid)]).trim(),
      cwd: read(["lsof", "-a", "-p", String(pid), "-d", "cwd", "-Fn"])
        .split("\n")
        .find((line) => line.startsWith("n"))
        ?.slice(1),
      startedAt: Date.parse(read(["ps", "-o", "lstart=", "-p", String(pid)]).trim()),
    };
    if (!isOwnServer(listener, { app: APP, since: playwrightSince })) continue;
    try {
      process.kill(pid, "SIGKILL");
      console.error(`e2e: stopped the next-server left on port ${port} (pid ${pid})`);
    } catch {}
  }
}

function cleanUp() {
  fixtureServer?.kill();
  if (serverPort !== null) stopServerOn(serverPort);
  rmSync(GROUP, { recursive: true, force: true });
  rmSync(EDITOR_GROUP, { recursive: true, force: true });
  rmSync(path.join(APP, DIST_DIR), { recursive: true, force: true });
  restoreRewrites();
}

/** Runs a binary of node_modules/.bin in a process group of its own; resolves to its status. */
function run(command, args, env = {}) {
  return runInGroup(path.join(BIN, command), args, {
    cwd: APP,
    env: { ...process.env, ...env },
  });
}

// The process environment wins over .env.local, as it does for Next.js; then (local only)
// magento/.env, which cli/setup fills, as tests/e2e/support/env.ts reads it. Never printed.
function localEnv(name) {
  if (process.env[name]) return process.env[name];
  for (const file of [path.join(APP, ".env.local"), path.join(APP, "../magento/.env")]) {
    const value = existsSync(file) ? parseEnv(readFileSync(file, "utf8"))[name] : "";
    if (value) return value;
  }
  return "";
}

// #446, D-151: Magento's catalogue rules reach the price index only when the nightly
// `catalogrule_apply_all` job marks the rule index invalid and the every-minute cron job
// `indexer_reindex_all_invalid` rebuilds it; a stack that was down at that hour keeps yesterday's
// rule prices, or none, and recording would write a product without its rule price. So local Magento
// marks the index invalid as the nightly job does, which invalidates the price and search indexes
// after it, and this waits until its cron has rebuilt all of them (a
// rebuild in the web request would lose the configurable children's rule prices).
async function refreshCatalogRulePrices() {
  const origin = localEnv("MAGENTO_ORIGIN").replace(/\/$/, "");
  const token = localEnv("E2E_CONTROL_TOKEN");
  if (!origin || !token) {
    throw new Error(
      "--record needs MAGENTO_ORIGIN and E2E_CONTROL_TOKEN (environment, .env.local or magento/.env)",
    );
  }
  const url = `${origin}/rest/V1/shubo-e2e/catalog-rule-prices`;
  const headers = { "X-Origin-Secret": localEnv("ORIGIN_SECRET"), "X-E2E-Token": token };
  const send = async (method) => {
    const response = await fetch(url, { method, headers, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`${method} catalog-rule-prices: ${response.status}`);
    return response.json();
  };
  await send("POST");
  console.log("recording: waiting for Magento's cron to rebuild the catalogue-rule prices (#446)");
  const deadline = Date.now() + 5 * 60_000;
  while ((await send("GET")) !== "valid") {
    if (Date.now() > deadline) {
      throw new Error(
        "the catalogue-rule index was not rebuilt within 5 minutes; is local Magento's `cron` service running?",
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  console.log("recording: catalogue-rule prices rebuilt");
}

/** Record mode, after the tests: Magento writes every board cart again; answers their masked IDs. */
async function resetBoardCarts() {
  const origin = localEnv("MAGENTO_ORIGIN").replace(/\/$/, "");
  const response = await fetch(`${origin}/rest/V1/shubo-e2e/carts/reset`, {
    method: "POST",
    headers: {
      "X-Origin-Secret": localEnv("ORIGIN_SECRET"),
      "X-E2E-Token": localEnv("E2E_CONTROL_TOKEN"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ cartIds: [] }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`carts/reset: ${response.status}`);
  const cartIds = await response.json();
  if (!Array.isArray(cartIds)) throw new Error("carts/reset answered no list of carts");
  return cartIds;
}

async function startFixtureServer(listenPort) {
  const env = { ...process.env, EDITOR_HMAC_SECRET: fixtureEditorSecret };
  if (record) {
    env.FIXTURES_UPSTREAM = localEnv("MAGENTO_GRAPHQL_URL");
    env.ORIGIN_SECRET = localEnv("ORIGIN_SECRET");
  }
  const args = ["tests/fixtures/server.mjs", "--port", String(listenPort)];
  if (record) args.push("--record");
  fixtureServer = spawnInGroup(process.execPath, args, {
    cwd: APP,
    env,
    stdio: ["ignore", "inherit", "inherit", "ipc"],
  });
  fixtureServer.on("exit", (code) => {
    if (code) console.error(`the fixture origin exited with ${code}`);
  });
  // The child's own report, not an answer on the port: when its bind fails (port in use), whatever
  // holds the port would answer instead.
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the fixture origin did not start")), 5_000);
    fixtureServer.once("message", (message) => {
      clearTimeout(timer);
      resolve(message.port);
    });
    fixtureServer.once("exit", () => {
      clearTimeout(timer);
      // Stopped by a stop signal: the stop handler exits; nothing to report (#389's review).
      if (!isStopping())
        reject(new Error("the fixture origin exited before it listened (port in use?)"));
    });
  });
  fixtureOrigin = `http://127.0.0.1:${port}`;
}

/** The kept build's stamp, or null. */
function readStamp() {
  try {
    return JSON.parse(readFileSync(STAMP, "utf8"));
  } catch {
    return null;
  }
}

/** APFS clones on the Mac (instant, no extra space); a plain copy elsewhere. */
function cloneTree(from, to, filter) {
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true, mode: constants.COPYFILE_FICLONE, filter });
}

/** Keeps a pristine copy of the build just made, with its fingerprint (the stamp last). */
function keepBuild(fingerprint, fixturePort) {
  rmSync(STAMP, { force: true });
  cloneTree(path.join(APP, DIST_DIR), KEPT);
  const stamp = {
    fingerprint,
    fixturePort,
    head: describeHead(APP),
    builtAt: new Date().toISOString(),
    // Built with no kept compile cache (D-109): a build kept before that is never reused.
    cold: true,
  };
  writeFileSync(STAMP, `${JSON.stringify(stamp, null, 2)}\n`);
}

function assertFixtureServerRunning() {
  if (fixtureServer.exitCode !== null || fixtureServer.signalCode !== null) {
    throw new Error(`the fixture origin on ${fixtureOrigin} exited (port in use?)`);
  }
}

/** Record mode: refreshes what the run did not ask for (and prunes); returns false on failure. */
async function finishRecording(pruneNow) {
  assertFixtureServerRunning();
  // A failed reset still lets the other recordings be refreshed (D-076); the run fails after them.
  let cartsReset = [];
  let resetFailed = false;
  try {
    cartsReset = await resetBoardCarts();
    console.log(`recordings: the board carts written again (${cartsReset.join(", ")})`);
  } catch (error) {
    resetFailed = true;
    console.error(
      `recordings: the board carts could not be written again (${error.message}); their reads keep what the run recorded (#589)`,
    );
  }
  const response = await fetch(`${fixtureOrigin}/__fixtures/finish${pruneNow ? "?prune=1" : ""}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cartsReset }),
  });
  if (!response.ok) {
    console.error(`the fixture origin could not finish the recording (${response.status})`);
    return false;
  }
  const { written, refreshed, cartReads, kept, removed, failed } = await response.json();
  console.log(
    `recordings: ${written.length} written by this run, ${refreshed.length} not asked for ` +
      `and refreshed from Magento, ${cartReads.length} board-cart reads asked again after the ` +
      `reset, ${kept.length} kept as they were, ${removed.length} removed`,
  );
  for (const { file, reason } of kept) console.log(`  kept ${file} (${reason})`);
  for (const { file, reason } of removed) console.log(`  removed ${file} (${reason})`);
  if (kept.length) console.log("  `pnpm fixtures:record --prune` removes the kept ones");
  for (const { file, reason } of failed) {
    console.error(`  not asked again after the board carts' reset: ${file} (${reason})`);
  }
  if (failed.length) {
    console.error("  those may hold a board cart as a test left it (#589); record again");
  }
  return !resetFailed && failed.length === 0;
}

async function unrecordedRequests() {
  assertFixtureServerRunning();
  const state = await (await fetch(`${fixtureOrigin}/__fixtures/state`)).json();
  return state.unrecorded;
}

for (const group of [GROUP, EDITOR_GROUP]) {
  if (existsSync(group)) {
    console.error(
      `${path.relative(APP, group)} exists (left by an interrupted run?); remove it first`,
    );
    process.exit(1);
  }
}

// Also on a signal, after the child groups have stopped (scripts/process-group.mjs).
onStop(cleanUp);

let status = 1;
try {
  // EXPOSE_TESTING_API is for the build only (D-061): `next start` reads next.config.ts again, and
  // with the API on there Next.js stops upgrading shells for unlisted parameters and a full prefetch
  // under instant() carries only the shell. So instant() works for client navigations only.
  const buildEnv = { NEXT_DIST_DIR: DIST_DIR, EXPOSE_TESTING_API: "1" };
  const testEnv = { E2E_ORIGIN: origin };
  const kept = reuse && origin === "fixtures" ? readStamp() : null;
  if (record) await refreshCatalogRulePrices();
  if (origin === "fixtures") {
    // The kept build's port first, so its baked MAGENTO_GRAPHQL_URL still points at the origin.
    const preferred = ENV_FIXTURE_PORT ?? kept?.fixturePort ?? 0;
    try {
      await startFixtureServer(preferred);
    } catch (error) {
      if (ENV_FIXTURE_PORT !== null || preferred === 0) throw error;
      console.log(`e2e: port ${preferred} of the kept build is taken; a new build follows`);
      await startFixtureServer(0);
    }
    const graphqlUrl = `${fixtureOrigin}/graphql`;
    // The fixture origin serves no media, and local Magento's may or may not answer: no image in
    // Magento's HTML is measured (D-117), so the build is the same here and in CI.
    // The media host is the one the recordings' image URLs name (local Magento's), so the Content
    // Security Policy, built from it, lists the host the pages ask, in CI as on the Mac (#78).
    Object.assign(buildEnv, {
      MAGENTO_GRAPHQL_URL: graphqlUrl,
      MAGENTO_MEDIA_ORIGIN: RECORDED_MEDIA_ORIGIN,
      HTML_IMAGE_SIZES_OFF: "1",
    });
    Object.assign(testEnv, {
      MAGENTO_GRAPHQL_URL: graphqlUrl,
      MAGENTO_MEDIA_ORIGIN: RECORDED_MEDIA_ORIGIN,
      HTML_IMAGE_SIZES_OFF: "1",
      FIXTURES_ORIGIN: fixtureOrigin,
      MAGENTO_ORIGIN: fixtureOrigin,
      EDITOR_HMAC_SECRET: fixtureEditorSecret,
      REVALIDATE_HMAC_SECRET: fixtureRevalidateSecret,
    });
    // Recording: specs that change Magento's state put it back first through the control routes
    // of local Magento itself (the board carts, P5-1), so what they record is the same every run.
    if (record) Object.assign(testEnv, { E2E_RECORD_MAGENTO_ORIGIN: localEnv("MAGENTO_ORIGIN") });
    console.log(`browser tests: the fixture origin on ${fixtureOrigin}`);
  }
  cpSync(PAGES, path.join(GROUP, "e2e"), { recursive: true });
  cpSync(EDITOR_PAGES, path.join(EDITOR_GROUP, "e2e"), { recursive: true });
  // Only the variables `next build` gets count, never a value printed (scripts/build-stamp.mjs).
  const fingerprint = reuse
    ? buildFingerprint(APP, { ...process.env, ...buildEnv }, { origin })
    : null;
  if (kept && kept.cold && kept.fingerprint === fingerprint && existsSync(KEPT)) {
    cloneTree(KEPT, path.join(APP, DIST_DIR));
    console.log(`e2e: reusing the build of ${kept.head} (${kept.builtAt})`);
    status = 0;
  } else {
    if (reuse) {
      rmSync(path.join(APP, DIST_DIR), { recursive: true, force: true });
      rmSync(COMPILE_CACHE, { recursive: true, force: true });
      const why = !kept
        ? origin === "fixtures"
          ? "no kept build"
          : "a local-Magento build is never reused"
        : !kept.cold
          ? "the kept build was made from a kept compile cache"
          : "the build's inputs changed";
      console.log(`e2e: building (${why}; cold, D-109)`);
    }
    status = await run("next", ["build"], buildEnv);
    // tsconfig.json is an input; the build rewrites it.
    if (reuse) restoreRewrites();
    if (status === 0 && reuse && origin === "fixtures") {
      // A file changed while it built: the output may match neither state, so it is not kept.
      if (buildFingerprint(APP, { ...process.env, ...buildEnv }, { origin }) === fingerprint) {
        keepBuild(fingerprint, Number(new URL(fixtureOrigin).port));
      } else console.log("e2e: files changed during the build; it is not kept");
    }
  }
  if (status === 0) {
    // The tags on each prerendered shell, from this build's output (#157); the browser tests still
    // run when it fails, so one run reports both.
    const shellTagsOk = checkShellTags(path.join(APP, DIST_DIR));
    const bundleProblems = checkBundles(path.join(APP, DIST_DIR));
    for (const problem of bundleProblems) console.error(`check:bundles: ${problem}`);
    if (bundleProblems.length === 0)
      console.log("check:bundles: no Puck and no catalogue text outside the editor");
    const port = ENV_PORT ?? (await freePort());
    serverPort = port;
    playwrightSince = Date.now();
    console.log(`browser tests: next start on port ${port}`);
    status = await run("playwright", ["test", ...playwrightArgs], {
      ...testEnv,
      E2E_PORT: String(port),
    });
    if (!shellTagsOk || bundleProblems.length > 0) status = 1;
    if (record) {
      // A failed run may not have sent every operation, so it never prunes.
      if (prune && status !== 0) console.error("tests failed; --prune skipped");
      try {
        if (!(await finishRecording(prune && status === 0))) status = 1;
      } catch (error) {
        console.error(`finishing the recording failed: ${error.message}`);
        status = 1;
      }
    }
  } else console.error("next build failed; no browser tests ran");
  // The recorder writes plain JSON; CI's format check reads the recordings as oxfmt writes them.
  if (record && (await run("oxfmt", ["tests/fixtures/origin"])) !== 0) status = 1;
  if (origin === "fixtures" && !record) {
    const missing = await unrecordedRequests();
    if (missing.length) {
      console.error(
        `${missing.length} request(s) had no recording; run \`pnpm fixtures:record\` with local Magento up:`,
      );
      for (const m of missing) console.error(`  ${m.operationName} ${m.file} (${m.reason})`);
      status = 1;
    }
  }
} catch (error) {
  // A step that a stop signal cut short (the fixture origin's start, say): the stop handler runs
  // the clean-up and exits, so this waits for it instead of reporting (#389's review).
  if (isStopping()) await new Promise(() => {});
  throw error;
} finally {
  cleanUp();
}
process.exit(status);
