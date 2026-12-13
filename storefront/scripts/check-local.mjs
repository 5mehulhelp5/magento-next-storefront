#!/usr/bin/env node
// pnpm check:local [--commit | --ci-fallback | --batch --since <ref> | --release] [--base <ref>]
//                  [--budget <minutes>] [--design-page <id>]… [--all-design] [--all-e2e]
//                  [--since <ref>] [--no-github] [--no-cause] [--no-wait]
//                  [--dry-run [--changes <repository path,…>]] [--design-args]
//
// The local checks (D-109, D-140, D-141; docs/WORKFLOW.md, section 5). A pull request merges on CI
// (GitHub Actions: static, test, browser, design); these levels run what CI cannot, or stand in for
// it when it cannot run. Each step's output goes to .local-checks/<step>.log (not test-results/,
// which Playwright empties when it starts); the table is printed and written to
// .local-checks/summary.md.
//
// Levels:
// - --commit (development and review rounds, about 1 min): the static checks and the unit tests.
// - no flag, what CI cannot run for this diff (a Magento-lane session, for its own change): the
//   static checks, the unit tests, and the local-Magento specs and Magento's PHPUnit the diff
//   selects, within the time budget. The fixture-origin specs, the build fixtures and the design
//   boards are CI's (the `browser` and `design` jobs).
// - --batch --since <main before the batch> (the coordinator, on main, once a batch has merged;
//   D-141): the static checks, the unit tests, and every local-Magento spec and Magento's PHPUnit the
//   batch's changes select, with no budget. Failures are re-run, traced to the merge that caused
//   them and filed like the release check's, as "Batch check: …" on the issue "Batch checks".
// - --ci-fallback (only when CI cannot run, as from 2026-11-22 to the public repository): the
//   pull request check of D-109, once on the final head, its table the PR's comment: the
//   static checks and the unit tests, the steps a change forces (the build fixtures for the store
//   layout or the session, Magento's PHPUnit for magento/, the fixture-origin build for its bundle
//   and shell-tag checks), then the specs and boards closest to the diff within a time budget
//   (--budget, default 10 min), planned before it starts from the measured averages
//   (local-checks/timings.mjs: <main checkout>/storefront/.local-checks/timings.json). What does
//   not fit is deferred to the release check, and the table names every deferred item
//   (local-checks/budget.mjs: the smoke set for a shared foundation, the local-Magento rule, the
//   bundle budgets in place of the lab).
//   Every change goes through the budget, dependencies, configuration and scripts/ included (the
//   owner, 2026-11-25): a pull request never gets a full run. A change to scripts/ also runs the
//   harness's own checks: the static checks and unit tests do (check-local's unit tests,
//   test:rules, test:graphql), and the plan of this run (`check:local --dry-run`) is a step.
// - --release (before a staging release, on the owner's go-ahead, about 1–1.5 h): every step and
//   every spec and board, the lab timing budgets included (every step, --all-design, --all-e2e and
//   the lab). Then each failure is re-run at once (one that passes is flaky, not filed), re-run on the
//   last released commit (--since, default the merge base with origin/staging) and each merge since
//   to name the pull request that broke it, and the results go to GitHub: the table on the issue
//   "Release checks", one issue "Release check: …" per failure (local-checks/release.mjs).
//   --no-github writes .local-checks/github-dry-run.md instead; --no-cause skips the re-runs on
//   older commits.
//
// --dry-run prints the plan and runs nothing; with --changes it plans for those repository paths
// instead of the diff (to see what a change would run).
//
// --all-design, --all-e2e and --design-page <id> ask for more in any level but --commit, with no
// budget for what they ask for.
//
// --design-args (CI's `design` job) prints, as JSON, the `test:design` arguments for the boards and
// bundle budgets the diff against --base selects, or null when it selects none; it runs nothing. A
// shared foundation selects each page's main board in light, and the boards stop at
// CI_DESIGN_BUDGET_MS; the rest are named and left to the nightly run of every board (D-142).
//
// Before each heavy step (a build, browser tests, PHPUnit) it waits while another heavy job runs on
// the Mac (another session's), as the one-heavy-job rule asks. --no-wait (#320), only for a run the
// owner allowed beside another heavy job (one that does not share local Magento, say): it does not
// wait, the table says it ran beside other work, and its durations, slower than a run alone, are
// not recorded into the averages. Not with --commit (nothing heavy) or --release (the lab timings).
//
// Stopping (#372): each step runs in a process group of its own (process-group.mjs). A SIGINT,
// SIGTERM or SIGHUP is passed to the running step as SIGINT (test:e2e and test:design then stop
// their build, Playwright, server and container), what is left after a minute is killed, and the
// run exits. A `next-server` that an earlier, killed run left behind (parent 1, no check running
// in its folder) does not count as a heavy job; the wait names it once so it can be stopped
// (local-checks/busy.mjs).
//
// Magento's steps run against the Docker stack, which mounts the main checkout's magento/: in a
// worktree they test the main checkout's Magento code, and the table says which commit that was.

import { spawnSync } from "node:child_process";
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv, stripVTControlCharacters } from "node:util";

import { isBuildInput } from "./build-stamp.mjs";
import { installStopHandlers, isStopping, spawnInGroup } from "./process-group.mjs";
import { designTargets, importGraph, manifestChanges } from "./design/targets.mjs";
import { e2eTargets, specClosures } from "./e2e-targets.mjs";
import { candidates, describeItems, fit } from "./local-checks/budget.mjs";
import { heavyJobIn, orphanedServersIn, parsePs } from "./local-checks/busy.mjs";
import {
  classify,
  describeCalls,
  dryClient,
  failureId,
  findCauses,
  ghClient,
  grepFor,
  KINDS,
  publishRelease,
  releaseCommits,
} from "./local-checks/release.mjs";
import {
  estimate,
  itemDurations,
  loadTimings,
  recordTimings,
  stepTests,
  testTime,
} from "./local-checks/timings.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(APP, ".local-checks");
const PNPM = ["corepack", "pnpm"];

/** A change to the check scripts: the pull request check also checks its own plan. */
export const touchesHarness = (changes) => changes.some((f) => f.startsWith("storefront/scripts/"));

export const DEFAULT_BUDGET_MIN = 10;

export function parseArgs(argv) {
  const options = {
    level: "local",
    base: "origin/main",
    since: null,
    budgetMin: DEFAULT_BUDGET_MIN,
    designPages: [],
    allDesign: false,
    allE2e: false,
    dryRun: false,
    github: true,
    cause: true,
    wait: true,
    designArgs: false,
  };
  const levels = [];
  const fail = (message) => {
    throw new Error(`check:local: ${message}`);
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = (name) => (arg === name ? argv[++i] : arg.slice(name.length + 1));
    if (arg === "--commit") levels.push("commit");
    else if (arg === "--release") levels.push("release");
    else if (arg === "--batch") levels.push("batch");
    else if (arg === "--ci-fallback") levels.push("pr");
    else if (arg === "--design-args") options.designArgs = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--all-design") options.allDesign = true;
    else if (arg === "--all-e2e") options.allE2e = true;
    else if (arg === "--no-github") options.github = false;
    else if (arg === "--no-cause") options.cause = false;
    else if (arg === "--no-wait") options.wait = false;
    else if (arg === "--base" || arg.startsWith("--base=")) options.base = value("--base");
    else if (arg === "--since" || arg.startsWith("--since=")) options.since = value("--since");
    else if (arg === "--changes" || arg.startsWith("--changes="))
      options.changes = value("--changes").split(",").filter(Boolean);
    else if (arg === "--budget" || arg.startsWith("--budget=")) {
      options.budgetMin = Number(value("--budget"));
      if (!(options.budgetMin > 0)) fail("--budget needs minutes, more than 0");
    } else if (arg === "--design-page" || arg.startsWith("--design-page="))
      options.designPages.push(value("--design-page"));
    else fail(`unknown argument ${arg}`);
  }
  if (levels.length > 1)
    fail(`choose one of --commit, --ci-fallback, --batch and --release (got ${levels.join(", ")})`);
  if (levels.length) options.level = levels[0];
  if (options.changes && !options.dryRun && !options.designArgs)
    fail("--changes (a diff to plan for) is for --dry-run and --design-args");
  if (!options.base) fail("--base needs a ref");
  if (options.designPages.some((page) => !page || page.startsWith("--")))
    fail("--design-page needs a page id");
  if (
    options.level === "commit" &&
    (options.allDesign || options.allE2e || options.designPages.length)
  )
    fail("--commit runs no browser or design tests");
  const filing = options.level === "release" || options.level === "batch";
  if (!filing && (options.since || !options.github || !options.cause))
    fail("--since, --no-github and --no-cause are for --release and --batch");
  if (options.level === "batch" && !options.since)
    fail("--batch needs --since <main before the batch>");
  if (!options.wait && options.level !== "pr" && options.level !== "local")
    fail(
      "--no-wait is for the pull request check: --commit runs nothing heavy, --release measures the lab timings alone, and --batch runs with the machine to itself",
    );
  if (options.designArgs && options.level !== "local")
    fail("--design-args plans CI's design job: no level flag");
  return options;
}

function git(args, cwd = APP) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr.trim()}`);
  return result.stdout.trim();
}

/** Repository paths that differ between the merge base with `base` and the working tree. */
function changedFiles(mergeBase) {
  const root = git(["rev-parse", "--show-toplevel"]);
  const tracked = git(["diff", "--name-only", mergeBase], root).split("\n");
  const untracked = git(["ls-files", "--others", "--exclude-standard"], root).split("\n");
  return [...new Set([...tracked, ...untracked].filter(Boolean))].sort();
}

/**
 * Whether the Docker stack (mounting `checkout`'s magento/) runs other Magento code than this
 * checkout has: another commit's magento/ tree, or uncommitted changes to magento/ on either side.
 */
function stackRunsOtherMagento(checkout) {
  const root = git(["rev-parse", "--show-toplevel"]);
  if (path.resolve(checkout) === path.resolve(root)) return false;
  const tree = (cwd) => git(["rev-parse", "HEAD:magento"], cwd);
  const dirty = (cwd) => git(["status", "--porcelain", "--", "magento"], cwd) !== "";
  return tree(root) !== tree(checkout) || dirty(root) || dirty(checkout);
}

/** The checkout whose magento/ the Docker stack mounts, or null when the stack is not there. */
function stackCheckout() {
  const result = spawnSync(
    "docker",
    [
      "inspect",
      "m2next-php-1",
      "--format",
      '{{range .Mounts}}{{if eq .Destination "/var/www/html"}}{{.Source}}{{end}}{{end}}',
    ],
    { encoding: "utf8" },
  );
  const source = result.status === 0 ? result.stdout.trim() : "";
  return source ? path.dirname(source) : null;
}

async function magentoAnswers() {
  const file = path.join(APP, ".env.local");
  const env = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
  const url = process.env.MAGENTO_GRAPHQL_URL || env.MAGENTO_GRAPHQL_URL;
  const secret = process.env.ORIGIN_SECRET || env.ORIGIN_SECRET;
  if (!url) return false;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(secret ? { "x-origin-secret": secret } : {}),
      },
      body: JSON.stringify({ query: "{ storeConfig { store_code } }" }),
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** The main checkout; every worktree of this repository lies under it. */
const REPOSITORY = path.dirname(path.resolve(APP, git(["rev-parse", "--git-common-dir"])));

/** A process's working directory. */
function cwdOf(pid) {
  return spawnSync("lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"], { encoding: "utf8" })
    .stdout?.split("\n")
    .find((line) => line.startsWith("n"))
    ?.slice(1);
}

/**
 * Another session's heavy job in this repository (other projects' servers on the Mac are not
 * this rule's business): a process that runs one (local-checks/busy.mjs: by its executable and
 * script, never by text in a shell's or a waiter's command line, #302), or the design tests'
 * browser container. A `next dev` server is not a heavy job.
 */
export function otherHeavyJob() {
  const processes = parsePs(
    spawnSync("ps", ["-axww", "-o", "pid=,ppid=,args="], { encoding: "utf8" }).stdout ?? "",
  );
  for (const { pid, cwd } of orphanedServersIn(processes, {
    repository: REPOSITORY,
    cwdOf,
    self: process.pid,
  })) {
    if (reportedOrphans.has(pid)) continue;
    reportedOrphans.add(pid);
    console.log(
      `  not waiting on pid ${pid}, a next-server left by a stopped check in ${cwd} ` +
        `(parent 1, no check runs there); \`kill ${pid}\` stops it`,
    );
  }
  const job = heavyJobIn(processes, { repository: REPOSITORY, self: process.pid, cwdOf });
  if (job) return job;
  const containers = spawnSync(
    "docker",
    ["ps", "--filter", "name=m2-design", "--format", "{{.Names}}"],
    { encoding: "utf8" },
  ).stdout?.trim();
  return containers ? `container ${containers.split("\n")[0]}` : null;
}

/** Orphaned servers already named in this run's output. */
const reportedOrphans = new Set();

/** How long a step waits for another heavy job before it is reported as not run. */
const WAIT_LIMIT_MS = 30 * 60_000;
const WAIT_REPORT_MS = 5 * 60_000;

/**
 * Waits while another heavy job runs, saying which every few minutes; returns null when the Mac
 * is free, or the job still running after WAIT_LIMIT_MS (a leftover server or container, likely).
 */
async function waitForQuiet() {
  const started = Date.now();
  let reported = 0;
  for (;;) {
    const job = otherHeavyJob();
    if (!job) return null;
    const waited = Date.now() - started;
    if (waited >= WAIT_LIMIT_MS) return job;
    if (waited >= reported) {
      console.log(`  waiting ${minutes(waited)}: another heavy job runs (${job.slice(0, 140)})`);
      reported += WAIT_REPORT_MS;
    }
    await new Promise((resolve) => setTimeout(resolve, 30_000));
  }
}

/** Runs one step, its output into its log file; resolves to the exit status. */
function runStep(step) {
  return new Promise((resolve) => {
    const log = createWriteStream(path.join(OUT, `${step.id}.log`));
    const [command, ...args] = step.command;
    let done = false;
    const failed = (error) => {
      if (done) return;
      done = true;
      log.end(`check:local: ${step.command.join(" ")} could not run: ${error.message}\n`);
      resolve(1);
    };
    let child;
    try {
      child = spawnInGroup(command, args, {
        cwd: step.cwd ?? APP,
        env: { ...process.env, ...step.env },
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      failed(error);
      return;
    }
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    child.on("error", failed);
    child.on("close", (code, signal) => {
      // Stopped by a signal to check:local: its stop handler exits; no next step starts.
      if (done || isStopping()) return;
      done = true;
      log.end();
      resolve(code ?? (signal ? 1 : 0));
    });
  });
}

/** The line of a step's log worth putting in the table. */
export function outcome(step) {
  const file = path.join(OUT, `${step.id}.log`);
  const log = existsSync(file) ? stripVTControlCharacters(readFileSync(file, "utf8")) : "";
  const parts = [];
  const vitest = log.match(/^\s*Tests\s+([^\n]*\d+ (?:passed|failed)[^\n]*)/m);
  if (vitest) parts.push(vitest[1].trim());
  for (const [, count, kind] of log.matchAll(
    /^\s+(\d+) (passed|failed|flaky|skipped|did not run)\b/gm,
  ))
    parts.push(`${count} ${kind}`);
  const design = log.match(/test:design: .*\((\d+) checks\)/);
  if (design) {
    const summary = path.join(APP, "test-results/design/summary.md");
    const line = existsSync(summary) ? readFileSync(summary, "utf8").split("\n")[2] : "";
    parts.push(line.replace(/\.$/, "") || `${design[1]} checks`);
  }
  const fixtures = log.match(/(\d+) of (\d+) build fixtures behave as expected/);
  if (fixtures) parts.push(fixtures[0]);
  // PHPUnit prints one "OK (n tests, m assertions)" per run; cli/test unit runs once per module.
  const runs = [...log.matchAll(/^OK \((\d+) tests?, (\d+) assertions?\)$/gm)];
  if (runs.length) {
    const tests = runs.reduce((sum, m) => sum + Number(m[1]), 0);
    const assertions = runs.reduce((sum, m) => sum + Number(m[2]), 0);
    parts.push(
      `${tests} tests, ${assertions} assertions OK${runs.length > 1 ? ` in ${runs.length} runs` : ""}`,
    );
  }
  const phpFailures = log.match(/^Tests: \d+[^\n]*$/m);
  if (phpFailures) parts.push(phpFailures[0]);
  const reuse = log.match(/^e2e: (reusing the build[^\n]*|building[^\n]*)$/m);
  if (reuse) parts.push(reuse[1]);
  if (/had no recording/.test(log)) parts.push("unrecorded requests");
  return parts.join(", ");
}

function minutes(ms) {
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)} s`;
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
}

const STATIC = [
  ["package-manager", "`packageManager` equal in both package.json"],
  ["lint", "`lint`"],
  ["format", "`format:check`"],
  ["check-rules", "`check:rules`"],
  ["test-rules", "`test:rules`"],
  ["secrets", "`check:secrets`"],
  ["typecheck", "`typecheck`"],
  ["design-source", "`design:source --check`"],
  ["design-tokens", "`design:tokens --check`"],
  ["check-graphql", "`check:graphql`"],
  ["test-graphql", "`test:graphql`"],
  ["unit", "`pnpm test` (Vitest, local kv)"],
];

/** What `test:build-fixtures` runs with: its fixtures and scripts, the store layout, the session. */
const BUILD_FIXTURE_INPUTS =
  /^(tests\/fixtures\/build\/|app\/\[store\]\/layout\.tsx|lib\/session\/|scripts\/(check-build-fixtures|next-build-rewrites)\.mjs$)/;

/** The steps a level and a diff run whatever the budget: { buildInputs, buildFixtures, magento }. */
export function forcedSteps(changes, level) {
  const storefront = changes.filter((f) => f.startsWith("storefront/")).map((f) => f.slice(11));
  const every = level === "release";
  const magentoCode = changes.some((f) => f.startsWith("magento/") && !f.endsWith(".md"));
  // The build, its bundle and shell-tag checks and the build fixtures are CI's `browser` job.
  const browser = level === "pr" || level === "release";
  return {
    buildInputs: browser ? storefront.filter(isBuildInput) : [],
    buildFixtures: browser && (every || storefront.some((f) => BUILD_FIXTURE_INPUTS.test(f))),
    magento: level !== "commit" && (every || magentoCode),
  };
}

/**
 * What the suites run, per step ({ args, why } or null), and what is deferred, for a level.
 * `design` is designTargets()'s result, `e2e` e2eTargets()'s, `closures` specClosures()'s;
 * `request` holds --all-design, --all-e2e and --design-page.
 *
 * @param {Record<string, any>} options
 */
export function select({
  level,
  changes,
  graph,
  manifest,
  design,
  e2e,
  closures,
  timings,
  app = APP,
  budgetMs = DEFAULT_BUDGET_MIN * 60_000,
  request = { allDesign: false, allE2e: false, designPages: [] },
}) {
  const forced = forcedSteps(changes, level);
  const none = { fixtures: null, design: null, magento: null, deferred: [], forced };
  const fixedMs =
    STATIC.reduce((sum, [id]) => sum + estimate(timings, `step:${id}`), 0) +
    (forced.buildFixtures ? estimate(timings, "step:build-fixtures") : 0) +
    (forced.magento
      ? estimate(timings, "step:magento-unit") + estimate(timings, "step:magento-integration")
      : 0) +
    (forced.buildInputs.length ? estimate(timings, "overhead:e2e-fixtures") : 0) +
    (level !== "commit" && touchesHarness(changes) ? estimate(timings, "step:harness-plan") : 0);
  if (level === "commit") return { ...none, estimate: { fixedMs, totalMs: fixedMs, budgetMs } };
  if (level === "release")
    return {
      ...none,
      fixtures: { args: [], why: "every spec" },
      design: { args: [], why: "every board, light and dark, and the lab timing budgets" },
      magento: { args: [], why: "every spec" },
      estimate: { fixedMs, totalMs: undefined, budgetMs: Infinity },
    };

  if (level === "local" || level === "batch")
    return localSelection({
      level,
      changes,
      graph,
      manifest,
      design,
      e2e,
      closures,
      timings,
      app,
      budgetMs,
      request,
      none,
      fixedMs,
    });

  const all = candidates({
    mode: level,
    changes,
    graph,
    manifest,
    design,
    e2e,
    closures,
    timings,
    app,
  });
  let items = all.items;
  let deferred = all.deferred;
  if (request.allE2e) {
    items = items.filter((item) => item.step === "design");
    deferred = deferred.filter((item) => item.step === "design");
  }
  if (request.allDesign || request.designPages.length) {
    items = items.filter((item) => item.step !== "design");
    deferred = deferred.filter((item) => item.step !== "design");
  }
  const overheads = Object.fromEntries(
    ["e2e-fixtures", "design", "e2e-magento"].map((id) => [
      id,
      estimate(timings, `overhead:${id}`),
    ]),
  );
  const fitted = fit(items, {
    budgetMs: level === "pr" ? budgetMs : Infinity,
    fixedMs,
    overheads,
    started: forced.buildInputs.length ? ["e2e-fixtures"] : [],
  });
  deferred = [...fitted.deferred, ...deferred];
  const of = (step) => fitted.taken.filter((item) => item.step === step);

  const fixturesTaken = of("e2e-fixtures");
  const fixtures = request.allE2e
    ? { args: [], why: "every spec, on request" }
    : fixturesTaken.length
      ? { args: fixturesTaken.map((item) => item.arg), why: describeItems(fixturesTaken, "spec") }
      : forced.buildInputs.length
        ? {
            args: ["--pass-with-no-tests", "tests/e2e/no-spec-selected"],
            why: `the build's bundle and shell-tag checks only (build input ${forced.buildInputs[0]}; no spec selected)`,
          }
        : null;
  const magentoTaken = of("e2e-magento");
  const magento = request.allE2e
    ? { args: [], why: "every spec, on request" }
    : magentoTaken.length
      ? { args: magentoTaken.map((item) => item.arg), why: describeItems(magentoTaken, "spec") }
      : null;
  const designTaken = of("design");
  const boards = designTaken.filter((item) => !item.performance);
  const checks = designTaken.filter((item) => item.performance);
  const designSel = request.allDesign
    ? { args: [], why: "every board, on request (the lab timing budgets included)" }
    : request.designPages.length
      ? {
          args: request.designPages.flatMap((page) => ["--page", page]),
          why: "--design-page",
        }
      : designTaken.length
        ? {
            args: [
              ...boards.flatMap((item) => ["--board", item.arg]),
              ...checks.flatMap((item) => ["--performance", item.arg]),
              ...(checks.length ? ["--bytes-only"] : []),
            ],
            why: [
              describeItems(boards, "board"),
              checks.length ? `bundle bytes of ${checks.map((item) => item.arg).join(", ")}` : "",
            ]
              .filter(Boolean)
              .join("; "),
          }
        : null;
  return {
    fixtures,
    design: designSel,
    magento,
    deferred,
    forced,
    estimate: { fixedMs, totalMs: fitted.totalMs, budgetMs: level === "pr" ? budgetMs : Infinity },
  };
}

/** The CI jobs that run what the local and batch levels leave out (docs/WORKFLOW.md, section 4). */
export const IN_CI = {
  "build-fixtures": "in CI: the `browser` job",
  "e2e-fixtures": "in CI: the `browser` job",
  design: "in CI: the `design` job",
};

/**
 * The local level (no flag) and --batch: only what CI cannot run, the local-Magento specs and
 * Magento's PHPUnit. The local level fits them in the budget and defers the specs of a diff that
 * talks to no Magento; --batch takes every spec the batch's changes select, with no budget.
 */
function localSelection({
  level,
  changes,
  graph,
  manifest,
  design,
  e2e,
  closures,
  timings,
  app,
  budgetMs,
  request,
  none,
  fixedMs,
}) {
  const all = candidates({
    mode: level === "local" ? "pr" : "batch",
    changes,
    graph,
    manifest,
    design,
    e2e,
    closures,
    timings,
    app,
  });
  const magentoOnly = (item) => item.step === "e2e-magento";
  const fitted = fit(all.items.filter(magentoOnly), {
    budgetMs: level === "local" ? budgetMs : Infinity,
    fixedMs,
    overheads: { "e2e-magento": estimate(timings, "overhead:e2e-magento") },
  });
  const deferred = [...fitted.deferred, ...all.deferred.filter(magentoOnly)];
  const taken = fitted.taken;
  const magento = request.allE2e
    ? { args: [], why: "every spec, on request" }
    : taken.length
      ? { args: taken.map((item) => item.arg), why: describeItems(taken, "spec") }
      : null;
  return {
    ...none,
    fixtures: request.allE2e ? { args: [], why: "every spec, on request" } : null,
    design: request.allDesign
      ? { args: [], why: "every board, on request (the lab timing budgets included)" }
      : request.designPages.length
        ? { args: request.designPages.flatMap((page) => ["--page", page]), why: "--design-page" }
        : null,
    magento,
    deferred,
    estimate: {
      fixedMs,
      totalMs: fitted.totalMs,
      budgetMs: level === "local" ? budgetMs : Infinity,
    },
  };
}

/**
 * The board time CI's `design` job may spend on a pull request or a push, from the measured
 * averages (the defaults in CI). Every board takes about 90 minutes; a pull request never runs that
 * (D-142). The boards over it are named and run in the nightly run of every board.
 */
export const CI_DESIGN_BUDGET_MS = 15 * 60_000;

/**
 * CI's `design` job (D-141, D-142): the `test:design` arguments for the boards and bundle budgets
 * the diff selects, or null. A shared foundation selects each page's main board, light only (the
 * smoke set, as in the pull request check); the boards are then taken closest to the diff first
 * within CI_DESIGN_BUDGET_MS. The bundle budgets always run. `deferred` names what was left to the
 * nightly run.
 */
export function ciDesignArgs({
  changes,
  graph,
  manifest,
  design,
  e2e,
  closures,
  timings,
  app = APP,
  budgetMs = CI_DESIGN_BUDGET_MS,
}) {
  const all = candidates({
    mode: "ci",
    changes,
    graph,
    manifest,
    design,
    e2e,
    closures,
    timings,
    app,
  });
  const items = all.items.filter((item) => item.step === "design");
  if (!items.length) return null;
  // The bundle budgets are `required`: they run whatever the budget.
  const fitted = fit(items, { budgetMs, fixedMs: 0, overheads: {} });
  const boards = fitted.taken.filter((item) => !item.performance);
  const checks = fitted.taken.filter((item) => item.performance);
  // Never an empty list: `test:design` with no arguments runs every board.
  if (!boards.length && !checks.length) return null;
  const deferred = [
    // The lab timing budgets run only in the release check, not nightly.
    ...all.deferred.filter((item) => item.step === "design" && !item.id.startsWith("lab:")),
    ...fitted.deferred,
  ];
  return {
    args: [
      ...boards.flatMap((item) => ["--board", item.arg]),
      ...checks.flatMap((item) => ["--performance", item.arg]),
      ...(checks.length ? ["--bytes-only"] : []),
    ],
    why: [
      describeItems(boards, "board"),
      checks.length ? `bundle bytes of ${checks.map((item) => item.arg).join(", ")}` : "",
      deferred.length ? `${deferred.length} more left to the nightly run of every board` : "",
    ]
      .filter(Boolean)
      .join("; "),
    deferred: deferred.map((item) => item.label ?? item.id),
  };
}

/** The JSON report a Playwright step writes (PLAYWRIGHT_JSON_OUTPUT_FILE). */
const reportOf = (id) => path.join(OUT, `${id}.json`);
const REPORTER = "--reporter=list,json";

/**
 * The steps and, for each, whether this run takes it and with which arguments. `selection` is
 * select()'s result.
 */
export function plan(changes, { level, selection }) {
  const forced = selection.forced ?? forcedSteps(changes, level);
  const pnpm = (...args) => [...PNPM, ...args];
  const playwright = (id) => ({ env: { PLAYWRIGHT_JSON_OUTPUT_FILE: reportOf(id) }, report: true });
  const notAtCommit = "per-commit level: the suites run in CI";
  const local = level === "local" || level === "batch";
  return [
    {
      id: "package-manager",
      label: STATIC[0][1],
      command: ["node", "-e", PACKAGE_MANAGER_CHECK],
      run: true,
    },
    ...STATIC.slice(1, -1).map(([id, label]) => ({
      id,
      label,
      command: pnpm(...COMMANDS[id]),
      run: true,
    })),
    { id: "unit", label: STATIC.at(-1)[1], command: pnpm("test"), run: true },
    {
      id: "harness-plan",
      label: "`check:local --dry-run` (the harness's own plan)",
      command: ["node", "scripts/check-local.mjs", "--dry-run"],
      run: level !== "commit" && touchesHarness(changes),
      skip:
        level === "commit"
          ? "per-commit level: runs in the pull request check"
          : "no change to scripts/",
    },
    {
      id: "build-fixtures",
      label: "`test:build-fixtures`",
      command: pnpm("test:build-fixtures"),
      heavy: true,
      magento: true,
      run: forced.buildFixtures,
      skip:
        level === "commit"
          ? notAtCommit
          : local
            ? IN_CI["build-fixtures"]
            : "no change to the build fixtures, their scripts, the store layout or lib/session/",
    },
    {
      id: "e2e-fixtures",
      label: "`test:e2e --origin=fixtures` (with `check:shell-tags`, `check:bundles`)",
      command: pnpm(
        "test:e2e",
        "--origin=fixtures",
        "--reuse-build",
        "--workers=1",
        REPORTER,
        ...(selection.fixtures?.args ?? []),
      ),
      rerun: pnpm("test:e2e", "--origin=fixtures", "--reuse-build", "--workers=1"),
      ...playwright("e2e-fixtures"),
      heavy: true,
      run: Boolean(selection.fixtures),
      detail: selection.fixtures?.why,
      skip:
        level === "commit"
          ? notAtCommit
          : local
            ? IN_CI["e2e-fixtures"]
            : "the diff changes nothing a fixture-origin spec exercises, and no build input",
    },
    {
      id: "design",
      label: `\`test:design\`${level === "release" ? " (every board and the lab)" : ""}`,
      command: pnpm(
        "test:design",
        "--reuse-build",
        "--workers=1",
        REPORTER,
        ...(selection.design?.args ?? []),
      ),
      rerun: pnpm("test:design", "--reuse-build", "--workers=1"),
      ...playwright("design"),
      heavy: true,
      run: Boolean(selection.design),
      detail: selection.design?.why,
      skip:
        level === "commit"
          ? notAtCommit
          : local
            ? IN_CI.design
            : "the diff changes nothing a design page renders",
    },
    {
      id: "e2e-magento",
      magentoCode: true,
      label: "`test:e2e` (local Magento)",
      command: pnpm(
        "test:e2e",
        "--reuse-build",
        "--workers=1",
        REPORTER,
        ...(selection.magento?.args ?? []),
      ),
      rerun: pnpm("test:e2e", "--reuse-build", "--workers=1"),
      ...playwright("e2e-magento"),
      heavy: true,
      magento: true,
      run: Boolean(selection.magento),
      detail: selection.magento?.why,
      skip:
        level === "commit" ? notAtCommit : "no local-Magento spec selected; see the deferred list",
    },
    {
      id: "magento-unit",
      magentoCode: true,
      label: "`magento/cli/test unit`",
      command: ["magento/cli/test", "unit"],
      stack: true,
      heavy: true,
      magento: true,
      run: forced.magento,
      skip: level === "commit" ? notAtCommit : "no change to magento/",
    },
    {
      id: "magento-integration",
      magentoCode: true,
      label: "`magento/cli/test integration`",
      command: ["magento/cli/test", "integration"],
      stack: true,
      heavy: true,
      magento: true,
      run: forced.magento,
      skip: level === "commit" ? notAtCommit : "no change to magento/",
    },
  ];
}

const COMMANDS = {
  lint: ["lint"],
  format: ["format:check"],
  "check-rules": ["check:rules"],
  "test-rules": ["test:rules"],
  secrets: ["check:secrets"],
  typecheck: ["typecheck"],
  "design-source": ["design:source", "--check"],
  "design-tokens": ["design:tokens", "--check"],
  "check-graphql": ["check:graphql"],
  "test-graphql": ["test:graphql"],
};

/** The manifest's changes against the merge base, when the diff changes it. */
async function manifestDiffOf(changes, mergeBase, manifest) {
  if (!changes.includes("storefront/design/manifest.ts")) return undefined;
  const before = spawnSync("git", ["show", `${mergeBase}:storefront/design/manifest.ts`], {
    cwd: APP,
    encoding: "utf8",
  });
  let base = {};
  if (before.status === 0) {
    // A temporary .mts outside the app: no typeless-package warning, nothing for tsc to check.
    const dir = mkdtempSync(path.join(tmpdir(), "check-local-manifest-"));
    try {
      const file = path.join(dir, "manifest.mts");
      writeFileSync(file, before.stdout);
      base = await import(file);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return manifestChanges(base, manifest);
}

const PACKAGE_MANAGER_CHECK = `
const read = (f) => JSON.parse(require("fs").readFileSync(f, "utf8")).packageManager;
const app = read("package.json"), root = read("../package.json");
if (app !== root) { console.error("packageManager differs: " + app + " / " + root); process.exit(1); }
console.log("packageManager " + app + " in both");`;

/** The measured averages, shared by every worktree (local-checks/timings.mjs). */
export const TIMINGS = path.join(REPOSITORY, "storefront/.local-checks/timings.json");

/** What a finished step measured, for the averages: { key: ms }. */
export function stepDurations(step, ms, tests, level) {
  if (!step.report) return { [`step:${step.id}`]: ms };
  const durations = itemDurations(tests);
  // The lab's work sits in hooks Playwright does not time per test: it stays in its own overhead.
  const overhead =
    step.id === "design" && level === "release" ? "overhead:design+lab" : `overhead:${step.id}`;
  durations[overhead] = Math.max(0, ms - testTime(tests));
  return durations;
}

const LEVELS = {
  commit: "per-commit (`--commit`)",
  local: "what CI cannot run",
  pr: "pull request check in place of CI (`--ci-fallback`)",
  batch: "batch check (`--batch`)",
  release: "release check (`--release`)",
};

/** The table's "Deferred to the release check" section, naming every deferred item. */
export function deferredSection(deferred, to = "release check") {
  if (!deferred.length) return [];
  const total = deferred.reduce((sum, item) => sum + item.ms, 0);
  const where = {
    "e2e-fixtures": "fixture origin",
    "e2e-magento": "local Magento",
    design: "design",
  };
  return [
    `### Deferred to the ${to} (${deferred.length}, about ${minutes(total)})`,
    "",
    ...deferred.map(
      (item) =>
        `- ${item.label} (${where[item.step] ?? item.step}, ~${minutes(item.ms)}): ${item.reason}`,
    ),
    "",
  ];
}

/**
 * The lines of a test step's log that report a failure outside its tests: the build, the bundle and
 * shell-tag checks e2e.mjs runs on it, an unrecorded request, the fixture origin. Empty when none.
 */
export function nonTestFailures(log) {
  return stripVTControlCharacters(log)
    .split("\n")
    .filter(
      (line) =>
        /^(check:bundles: (?!no Puck)|shell tags: |next build failed|the fixture origin exited)/.test(
          line,
        ) || /had no recording/.test(line),
    );
}

const logOf = (id) => {
  const file = path.join(OUT, `${id}.log`);
  return existsSync(file) ? readFileSync(file, "utf8") : "";
};

/**
 * Failures of a finished step: one per failed test, and the step itself when it failed outside its
 * tests (or reported none).
 */
export function failuresOf(step, tests, status, log = logOf(step.id)) {
  if (status === 0) return [];
  const failed = tests.filter((test) => test.status === "failed");
  const tail = stripVTControlCharacters(log).split("\n").slice(-60).join("\n");
  if (!step.report || !failed.length) return [{ step: step.id, label: step.label, error: tail }];
  const outside = nonTestFailures(log);
  return [
    ...failed.map((test) => ({ step: step.id, label: step.label, test, error: test.error })),
    ...(outside.length ? [{ step: step.id, label: step.label, error: outside.join("\n") }] : []),
  ];
}

/** Runs `failures` of one step again in `cwd`; resolves to a Map id → "pass" | "fail". */
export async function rerunFailures(step, failures, { cwd, tag }) {
  const id = `${step.id}-${tag}`;
  const tests = failures.filter((failure) => failure.test).map((failure) => failure.test);
  const report = reportOf(id);
  rmSync(report, { force: true });
  // A test step re-runs only its failed tests (-g); its failure outside the tests (the build, the
  // bundle and shell-tag checks) is judged by that re-run's log, which runs them again.
  const command =
    step.report && tests.length ? [...step.rerun, REPORTER, "-g", grepFor(tests)] : step.command;
  const status = await runStep({
    ...step,
    id,
    cwd,
    command,
    env: { ...step.env, PLAYWRIGHT_JSON_OUTPUT_FILE: report },
  });
  const results = new Map();
  if (command === step.command) {
    for (const failure of failures) results.set(failureId(failure), status === 0 ? "pass" : "fail");
    return results;
  }
  const ran = stepTests({ reportFile: report, app: cwd });
  const outside = nonTestFailures(logOf(id));
  for (const failure of failures) {
    if (!failure.test) {
      results.set(failureId(failure), outside.length ? "fail" : "pass");
      continue;
    }
    const match = ran.find(
      (test) =>
        test.file === failure.test.file &&
        test.titles.join(" › ") === failure.test.titles.join(" › "),
    );
    results.set(
      failureId(failure),
      match ? (match.status === "passed" || match.status === "flaky" ? "pass" : "fail") : "error",
    );
  }
  return results;
}

/** Runs failures at an older commit, in a temporary worktree (the release check's cause-finding). */
export async function runAtCommit(commit, failures, steps) {
  const results = new Map();
  // Beside the other worktrees, not inside this app (Next.js would see this app's lockfile above it).
  const dir = path.join(
    REPOSITORY,
    ".claude/worktrees",
    `release-cause-${commit.sha.slice(0, 12)}`,
  );
  const root = git(["rev-parse", "--show-toplevel"]);
  // An interrupted run may have left the folder registered: prune it before adding it again.
  rmSync(dir, { recursive: true, force: true });
  git(["worktree", "prune"], root);
  git(["worktree", "add", "--detach", dir, commit.sha], root);
  try {
    const app = path.join(dir, "storefront");
    const install = spawnSync(
      PNPM[0],
      [...PNPM.slice(1), "install", "--frozen-lockfile", "--prefer-offline"],
      { cwd: app, encoding: "utf8" },
    );
    if (install.status !== 0) throw new Error("pnpm install failed there");
    const env = path.join(APP, ".env.local");
    if (existsSync(env)) writeFileSync(path.join(app, ".env.local"), readFileSync(env));
    const byStep = Map.groupBy(failures, (failure) => failure.step);
    for (const [id, list] of byStep) {
      const step = steps.find((candidate) => candidate.id === id);
      const busy = step.heavy ? await waitForQuiet() : null;
      if (busy) throw new Error(`another heavy job ran: ${busy.slice(0, 80)}`);
      const tag = `cause-${commit.sha.slice(0, 8)}`;
      for (const [key, value] of await rerunFailures(step, list, { cwd: app, tag }))
        results.set(key, value);
    }
  } finally {
    spawnSync("git", ["worktree", "remove", "--force", dir], { cwd: root });
  }
  for (const failure of failures)
    if (!results.has(failureId(failure))) results.set(failureId(failure), "error");
  return results;
}

/**
 * The GitHub repository `origin` points at ("owner/name"): where the release and batch checks file.
 * After the move to the public repository (D-140) the archive is a remote of its own.
 */
export function originRepository(url = git(["remote", "get-url", "origin"])) {
  const match = url.trim().match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?\/?$/);
  if (!match) throw new Error(`origin is not a GitHub repository: ${url.trim()}`);
  return match[1];
}

/** The release check's results: flaky, failures, causes, GitHub. Returns lines for the summary. */
async function finishRelease({
  steps,
  failures,
  options,
  head,
  since,
  tableFor,
  checkout,
  kind = KINDS.release,
}) {
  const notes = [];
  // Flaky: run each failing step's failures again at once.
  const rerun = new Map();
  for (const [id, list] of Map.groupBy(failures, (failure) => failure.step)) {
    const step = steps.find((candidate) => candidate.id === id);
    console.log(`re-running ${list.length} failure(s) of ${id} …`);
    try {
      if (step.heavy) await waitForQuiet();
      const cwd = step.stack ? checkout : APP;
      for (const [key, value] of await rerunFailures(step, list, { cwd, tag: "rerun" }))
        rerun.set(key, value);
    } catch (error) {
      notes.push(`The re-run of ${id} failed (${error.message}): its failures count as failures.`);
    }
  }
  const { flaky, persistent } = classify(failures, rerun);
  // Cause: the released commit, then each merge since. Steps that talk to local Magento cannot go
  // back: the Docker stack runs the main checkout's magento/. When magento/ changed since the
  // release, their failures list the merges instead of re-running.
  const causes = new Map();
  try {
    const merges = git(["log", "--first-parent", "--merges", "--format=%s", `${since}..HEAD`])
      .split("\n")
      .map((subject) => subject.match(/Merge pull request #(\d+)/)?.[1])
      .filter(Boolean);
    const touching = new Set(
      git(["log", "--first-parent", "--format=%s", `${since}..HEAD`, "--", "magento"])
        .split("\n")
        .map((subject) => subject.match(/Merge pull request #(\d+)/)?.[1])
        .filter(Boolean),
    );
    const magentoMoved = touching.size > 0;
    const pinned = (failure) => {
      const step = steps.find((candidate) => candidate.id === failure.step);
      return failure.step.startsWith("magento-") || (step?.magento && magentoMoved);
    };
    for (const failure of persistent.filter(pinned))
      causes.set(failureId(failure), {
        kind: "candidates",
        prs: merges.map((pr) => (touching.has(pr) ? `#${pr} (magento/)` : `#${pr}`)),
        note: "local Magento runs the main checkout's magento/, which cannot be rolled back",
      });
    const local = persistent.filter((failure) => !pinned(failure));
    if (options.cause && local.length) {
      const commits = releaseCommits(since, (args) => git(args));
      console.log(`finding the cause on ${commits.length} commits …`);
      for (const [key, value] of await findCauses(local, commits, (commit, list) =>
        runAtCommit(commit, list, steps),
      ))
        causes.set(key, value);
    }
  } catch (error) {
    notes.push(`Finding the causes stopped: ${error.message}.`);
  }
  const state = persistent.length ? "**FAIL**" : flaky.length ? "ok (flaky only)" : "ok";
  const table = tableFor(state);
  const client = options.github
    ? ghClient({ repository: originRepository(), root: REPOSITORY })
    : // The dry run asks the real token whether it could set the project fields (#485).
      dryClient({
        probe: () => ghClient({ repository: "", root: REPOSITORY }).canSetProjectFields(),
      });
  let published = {
    issues: new Map(),
    tracking: null,
    commentUrl: null,
    errors: [],
    fieldsLeft: [],
  };
  try {
    published = await publishRelease(client, {
      head,
      since,
      table,
      flaky,
      failures: persistent,
      causes,
      kind,
    });
  } catch (error) {
    notes.push(`Writing to GitHub stopped: ${error.message}.`);
  }
  if (!options.github)
    writeFileSync(
      path.join(OUT, "github-dry-run.md"),
      describeCalls(client.calls, published.fieldsLeft),
    );
  for (const error of published.errors) notes.push(`GitHub: ${error}.`);
  if (published.fieldsLeft.length)
    notes.push(
      `Project fields left for the coordinator (\`tools/project_item.py\`): ${published.fieldsLeft.map((n) => `#${n}`).join(", ")}.`,
    );
  return {
    persistent,
    table,
    lines: [
      flaky.length
        ? `Flaky (failed, then passed on an immediate re-run): ${flaky.map((f) => `\`${f.test ? f.test.titles.at(-1) : f.step}\``).join("; ")}.`
        : "No flaky tests.",
      persistent.length
        ? `Failures: ${persistent.map((f) => (published.issues.get(failureId(f)) ? `#${published.issues.get(failureId(f))}` : `${f.step} (not filed)`)).join(", ")}.`
        : "No failures.",
      options.github
        ? published.commentUrl
          ? `Posted on #${published.tracking}: ${published.commentUrl}`
          : "**The tracking comment was not posted** (see below)."
        : `Nothing written to GitHub (--no-github): ${path.relative(APP, path.join(OUT, "github-dry-run.md"))}.`,
      ...notes,
      "",
    ],
  };
}

/** At most this many lines of `git status --porcelain` and of the diff are printed. */
const DIRTY_LINES = 40;

/**
 * What is uncommitted in the checkout, for a refusal or a warning: `git status --porcelain`'s
 * lines, then `git diff --stat` and the diff itself, each cut to `DIRTY_LINES` (#524).
 */
export function dirtyReport({ status, stat = "", diff = "" }, max = DIRTY_LINES) {
  const cut = (text) => {
    const all = text.split("\n").filter((line) => line !== "");
    return all.length > max ? [...all.slice(0, max), `… ${all.length - max} more lines`] : all;
  };
  return [
    "Uncommitted (git status --porcelain):",
    ...cut(status).map((line) => `  ${line}`),
    ...(stat ? ["git diff --stat HEAD:", ...cut(stat).map((line) => `  ${line}`)] : []),
    ...(diff ? ["git diff HEAD:", ...cut(diff)] : []),
  ];
}

/**
 * A git read for the report alone: never throws, so the report cannot stop `check:local`. Its
 * buffer is large (a re-recorded fixture set or a regenerated `lib/graphql/` is megabytes), and
 * an output past it is said instead of read; only the first `DIRTY_LINES` lines are shown anyway.
 */
function gitForReport(args) {
  const result = spawnSync("git", args, {
    cwd: APP,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error?.code === "ENOBUFS")
    return `(git ${args.join(" ")}: more than 64 MiB, not shown)`;
  if (result.status !== 0) return `(git ${args.join(" ")} failed: ${(result.stderr ?? "").trim()})`;
  return result.stdout.trimEnd();
}

function dirtyNow() {
  return {
    status: gitForReport(["status", "--porcelain"]),
    // Against HEAD, so a change already staged shows too.
    stat: gitForReport(["diff", "--stat", "HEAD"]),
    diff: gitForReport(["diff", "HEAD"]),
  };
}

/** The summary's heading and first lines, down to the table. */
export function summaryHead({ head, dirty, what, planned, wait, level = "pr" }) {
  return [
    level === "pr"
      ? "## Local checks in place of CI (Actions minutes exhausted)"
      : `## Local checks: ${LEVELS[level] ?? level}`,
    "",
    `Head: \`${head}\`${dirty ? " with uncommitted changes" : ""}. Level: ${what}${planned ? `, ${planned} before it started` : ""}. ` +
      "`pnpm check:local`, one step at a time, Playwright with one worker.",
    "",
    ...(wait
      ? []
      : [
          "**Run with `--no-wait`, beside another heavy job, as the owner allowed:** its times are " +
            "slower than a run alone, and none was recorded into the averages.",
          "",
        ]),
  ];
}

async function main(argv) {
  installStopHandlers();
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  const head = git(["rev-parse", "--short", "HEAD"]);
  const dirty = git(["status", "--porcelain"]) !== "";
  if ((options.level === "release" || options.level === "batch") && dirty && !options.dryRun) {
    console.error(
      [
        `check:local --${options.level}: commit first; the results are filed against the commit`,
        ...dirtyReport(dirtyNow()),
      ].join("\n"),
    );
    return 2;
  }
  // On GitHub (the Magento check) the checkout is the branch's commit as it is: anything
  // uncommitted was written by the set-up before this step (#524), which the batch check would then
  // refuse after the merge. So it fails this run, naming the paths; on a machine it is the
  // session's own work in progress, and only said.
  // Not for `--design-args` (CI's design job): it plans only, and no Magento set-up runs there.
  const setupDirty =
    options.level === "local" &&
    dirty &&
    !options.dryRun &&
    !options.designArgs &&
    process.env.GITHUB_ACTIONS === "true";
  const dirtyAtStart = setupDirty ? dirtyNow() : null;
  if (dirty && !options.dryRun && !options.designArgs && options.level === "local") {
    console.error(
      [
        setupDirty
          ? "check:local: the checkout is not clean before the checks start: the set-up wrote these, and the batch check after the merge would refuse to run (#524). This run fails."
          : "check:local: running with uncommitted changes:",
        ...dirtyReport(dirtyAtStart ?? dirtyNow()),
      ].join("\n"),
    );
  }
  // The batch check plans for everything the batch merged: main before it to HEAD.
  const batchSince = options.level === "batch" ? git(["rev-parse", options.since]) : null;
  const mergeBase = batchSince ?? git(["merge-base", options.base, "HEAD"]);
  const changes =
    options.changes ??
    (batchSince
      ? git(["diff", "--name-only", batchSince, "HEAD"]).split("\n").filter(Boolean)
      : setupDirty
        ? // What the set-up wrote is not the branch's change: plan from the commit alone.
          git(["diff", "--name-only", mergeBase, "HEAD"], git(["rev-parse", "--show-toplevel"]))
            .split("\n")
            .filter(Boolean)
        : changedFiles(mergeBase));
  const level = options.level;
  const timings = loadTimings(TIMINGS);
  const graph = importGraph();
  const manifest = await import(path.join(APP, "design/manifest.ts"));
  const closures = specClosures(graph);
  const design = designTargets(changes, {
    manifest,
    manifestDiff: await manifestDiffOf(changes, mergeBase, manifest),
    graph,
  });
  const e2e = e2eTargets(changes, { graph, closures });
  if (options.designArgs) {
    // CI has no measured averages, so plan with the defaults here too: the same output everywhere.
    const args = ciDesignArgs({
      changes,
      graph,
      manifest,
      design,
      e2e,
      closures,
      timings: { version: 1, items: {} },
    });
    process.stdout.write(`${JSON.stringify(args)}\n`);
    return 0;
  }
  const budgetMs = options.budgetMin * 60_000;
  const selection = select({
    level,
    changes,
    graph,
    manifest,
    design,
    e2e,
    closures,
    timings,
    budgetMs,
    request: options,
  });
  const steps = plan(changes, { level, selection });

  const what =
    level === "pr" || level === "local"
      ? `${LEVELS[level]} (budget ${options.budgetMin} min; ${changes.length} changed files against ${options.base})`
      : level === "batch"
        ? `${LEVELS.batch} (${changes.length} files changed since ${batchSince.slice(0, 8)})`
        : LEVELS[level];
  const planned =
    selection.estimate.totalMs === undefined
      ? ""
      : `estimated ${minutes(selection.estimate.totalMs)}`;
  console.log(
    `check:local: ${what}, head ${head}${dirty ? " with uncommitted changes" : ""}${planned ? `, ${planned}` : ""}${options.wait ? "" : "; --no-wait: no wait for other heavy jobs, no timings recorded"}`,
  );
  for (const step of steps) {
    const why = step.run ? (step.detail ? ` (${step.detail})` : "") : ` (${step.skip})`;
    console.log(`  ${step.run ? "run " : "skip"}  ${step.id}${why}`);
  }
  if (selection.deferred.length) {
    console.log(
      `  deferred to the ${level === "local" ? "batch" : "release"} check: ${selection.deferred.length} items`,
    );
    for (const item of selection.deferred)
      console.log(`    ${item.label} (${item.step}): ${item.reason}`);
  }
  let since = batchSince;
  if (level === "release") {
    spawnSync("git", ["fetch", "--quiet", "origin", "staging", "main"], { cwd: APP });
    since = git(["rev-parse", options.since ?? git(["merge-base", "origin/staging", "HEAD"])]);
    const magentoSince = git(["diff", "--name-only", since, "HEAD", "--", "magento"]);
    console.log(`  since the last released commit ${since.slice(0, 8)}`);
    if (magentoSince)
      console.log("  magento/ changed since then: local Magento needs `magento/cli/setup` first");
  }
  if (options.dryRun) return 0;

  mkdirSync(OUT, { recursive: true });
  const checkout = stackCheckout();
  const magentoUp = steps.some((s) => s.run && s.magento) ? await magentoAnswers() : true;
  const otherMagento = Boolean(checkout) && stackRunsOtherMagento(checkout);
  const stackHead = checkout ? git(["rev-parse", "--short", "HEAD"], checkout) : null;
  const results = [];
  const failures = [];
  const started = Date.now();
  for (const step of steps) {
    if (!step.run) {
      results.push({ step, result: "skipped", note: step.skip });
      continue;
    }
    if (step.magento && !magentoUp) {
      results.push({ step, result: "**not run**", note: "local Magento does not answer" });
      console.log(`not run ${step.id}: local Magento does not answer`);
      continue;
    }
    if (step.stack && !checkout) {
      results.push({ step, result: "**not run**", note: "the Docker stack m2next is not there" });
      continue;
    }
    if (step.heavy && options.wait) {
      const busy = await waitForQuiet();
      if (busy) {
        const note = `another heavy job still ran after ${minutes(WAIT_LIMIT_MS)}: ${busy.slice(0, 100)}`;
        results.push({ step, result: "**not run**", note });
        console.log(`not run ${step.id}: ${note}`);
        continue;
      }
    }
    const run = step.stack ? { ...step, cwd: checkout } : step;
    if (step.report) rmSync(reportOf(step.id), { force: true });
    process.stdout.write(`${step.id} … `);
    const t0 = Date.now();
    const status = await runStep(run);
    const ms = Date.now() - t0;
    const tests = step.report
      ? stepTests({
          reportFile: reportOf(step.id),
          logFile: path.join(OUT, `${step.id}.log`),
          app: APP,
        })
      : [];
    const note = [step.detail, outcome(step)].filter(Boolean).join("; ");
    if (step.id === "design" && existsSync(path.join(APP, "test-results/design/summary.md")))
      writeFileSync(
        path.join(OUT, "design-summary.md"),
        readFileSync(path.join(APP, "test-results/design/summary.md")),
      );
    // Only a step that passed measures its real cost: a failure can stop it early. A run beside
    // another heavy job (--no-wait) measures the load as well, so it records nothing.
    if (status === 0 && options.wait)
      try {
        recordTimings(TIMINGS, stepDurations(step, ms, tests, level));
      } catch (error) {
        console.log(`(the averages were not saved: ${error.message})`);
      }
    // From a worktree, Magento's suites test the code the stack mounts, not this head's.
    const elsewhere = step.magentoCode && otherMagento;
    const result =
      status !== 0
        ? `**FAIL** (exit ${status})`
        : elsewhere
          ? `**not this head's Magento code** (ok on \`${stackHead}\`)`
          : "ok";
    results.push({ step, result, ms, note, elsewhere });
    failures.push(...failuresOf(step, tests, status));
    console.log(
      `${status === 0 ? "ok" : `FAIL (exit ${status})`} in ${minutes(ms)}${note ? ` — ${note}` : ""}`,
    );
    if (status !== 0) {
      const log = readFileSync(path.join(OUT, `${step.id}.log`), "utf8").split("\n");
      console.log(
        log
          .slice(-30)
          .map((line) => `    ${line}`)
          .join("\n"),
      );
    }
  }
  const total = Date.now() - started;
  const notRun = results.some((r) => r.result === "**not run**");
  let failed = results.some((r) => r.result !== "ok" && r.result !== "skipped" && !r.elsewhere);
  const incomplete = results.some((r) => r.elsewhere);
  const tableFor = (state) =>
    [
      "| Step | Result | Time | Notes |",
      "|---|---|---|---|",
      ...results.map(
        ({ step, result, ms, note }) =>
          `| ${step.label} | ${result} | ${ms === undefined ? "" : minutes(ms)} | ${note ?? ""} |`,
      ),
      `| **Total** | ${state} | ${minutes(total)} | ${options.wait ? "" : "beside another heavy job (`--no-wait`); not recorded into the averages"} |`,
    ].join("\n");
  let table = tableFor(failed ? "**FAIL**" : incomplete ? "**incomplete**" : "ok");
  const release = [];
  if ((level === "release" || level === "batch") && !notRun) {
    // The release's verdict comes after the re-runs: a failure that passed on its immediate re-run
    // is flaky, not a failure of the release. An error here still leaves the summary written.
    try {
      const result = await finishRelease({
        steps,
        failures,
        options,
        head,
        since,
        tableFor,
        checkout,
        kind: KINDS[level],
      });
      release.push(...result.lines);
      table = result.table;
      failed = result.persistent.length > 0;
    } catch (error) {
      release.push(
        `**The ${KINDS[level].name.toLowerCase()}'s follow-up stopped:** ${error.message}.`,
        "",
      );
    }
  }
  const lines = [
    ...summaryHead({ head, dirty, what, planned, wait: options.wait, level }),
    ...(setupDirty
      ? [
          "**The checkout was not clean before the checks started** (#524): the Magento set-up wrote " +
            "these, so the batch check would refuse to run after this pull request merges. Commit " +
            "what the set-up writes, or keep it from being written.",
          "",
          // Indented, not fenced: a diff of a Markdown file can hold a fence of its own.
          ...dirtyReport(dirtyAtStart).map((line) => `    ${line}`),
          "",
        ]
      : []),
    table,
    "",
  ];
  if (stackHead && steps.some((s) => s.run && s.magentoCode)) {
    lines.push(
      `Magento's code came from the Docker stack's checkout (\`${path.basename(checkout)}\` at \`${stackHead}\`)` +
        (otherMagento
          ? `, whose \`magento/\` differs from this head's: those rows do not test this head's Magento code.`
          : `, whose \`magento/\` equals this head's.`),
      "",
    );
  }
  const deferredTo = level === "local" ? "batch check" : "release check";
  lines.push(...deferredSection(selection.deferred, deferredTo));
  if (level === "commit")
    lines.push(
      "Per-commit level: the browser and design suites run in CI, the local-Magento suites in the batch check.",
      "",
    );
  lines.push(...release);
  const summary = lines.join("\n");
  writeFileSync(path.join(OUT, "summary.md"), summary);
  console.log(`\n${summary}\ncheck:local: ${path.relative(APP, path.join(OUT, "summary.md"))}`);
  return failed || incomplete || setupDirty ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(await main(process.argv.slice(2)));
