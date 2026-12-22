import { describe, expect, it } from "vitest";

import * as manifest from "@/design/manifest";

import { isBuildInput } from "../../scripts/build-stamp.mjs";
import {
  ciDesignArgs,
  deferredSection,
  originRepository,
  parseArgs,
  plan,
  select,
  stepDurations,
  summaryHead,
  dirtyReport,
} from "../../scripts/check-local.mjs";
import { designTargets, importGraph, mainBoards } from "../../scripts/design/targets.mjs";
import { e2eTargets, specClosures } from "../../scripts/e2e-targets.mjs";
import { fit, talksToMagento } from "../../scripts/local-checks/budget.mjs";

// scripts/check-local.mjs (#280, #315, D-109, D-141): the levels, the pull request check's time
// budget and what it defers, what has no budget, what CI runs instead (the local and batch levels)
// and CI's design selection. The averages are a fixed table here, so the plans do not depend on the
// machine's measured timings.

const graph = importGraph();
const closures = specClosures(graph);
const timings = { version: 1, items: {} };

function selection(
  changes: string[],
  level = "pr",
  extra: { budgetMs?: number; request?: object } = {},
) {
  return select({
    level,
    changes,
    graph,
    manifest,
    design: designTargets(changes, { manifest, manifestDiff: undefined, graph, warn: () => {} }),
    e2e: e2eTargets(changes, { graph, closures }),
    closures,
    timings,
    request: { allDesign: false, allE2e: false, designPages: [] },
    ...extra,
  });
}

function taken(changes: string[], level = "pr") {
  const steps = plan(changes, { level, selection: selection(changes, level) });
  return Object.fromEntries(
    steps.map((step: { id: string; run: boolean; command: string[] }) => [
      step.id,
      !step.run
        ? "skip"
        : step.command.includes("--pass-with-no-tests")
          ? "build only"
          : step.command.some((arg) => arg.startsWith("tests/e2e/") || arg === "--board")
            ? "some"
            : "all",
    ]),
  );
}

const STATIC = [
  "package-manager",
  "lint",
  "format",
  "check-rules",
  "test-rules",
  "secrets",
  "typecheck",
  "design-source",
  "design-tokens",
  "check-graphql",
  "test-graphql",
  "unit",
];
const SUITES = [
  "harness-plan",
  "build-fixtures",
  "e2e-fixtures",
  "design",
  "e2e-magento",
  "magento-unit",
  "magento-integration",
];

describe("check:local levels", () => {
  it("runs only the static checks and unit tests per commit, whatever the diff", () => {
    for (const change of [
      "docs/STATUS.md",
      "storefront/components/ui/button.tsx",
      "magento/x.php",
    ]) {
      const steps = taken([change], "commit");
      for (const id of STATIC) expect(steps[id], id).toBe("all");
      for (const id of SUITES) expect(steps[id], `${change} ${id}`).toBe("skip");
    }
  });

  it("runs only the static checks and unit tests for a docs change", () => {
    const steps = taken(["docs/STATUS.md", "CLAUDE.md"]);
    for (const id of STATIC) expect(steps[id]).toBe("all");
    for (const id of SUITES) expect(steps[id]).toBe("skip");
  });

  it("runs the specs and boards a component reaches, and no Magento suite", () => {
    const steps = taken(["storefront/components/category/category-header.tsx"]);
    expect(steps["e2e-fixtures"]).toBe("some");
    expect(steps.design).toBe("some");
    expect(steps["e2e-magento"]).toBe("skip");
    expect(steps["magento-unit"]).toBe("skip");
  });

  it("defers the local-Magento specs unless the diff talks to Magento", () => {
    const component = selection(["storefront/components/category/category-header.tsx"]);
    expect(component.magento).toBeNull();
    expect(
      component.deferred.some(
        (item: { step: string; reason: string }) =>
          item.step === "e2e-magento" && /talks to Magento/.test(item.reason),
      ),
    ).toBe(true);
    for (const change of [
      "storefront/lib/cms/operations.ts",
      "storefront/lib/magento/magento.ts",
      "storefront/schema.graphql",
      "storefront/tests/e2e/magento/routing.spec.ts",
      "magento/app/code/Shubo/Content/Model/Tree.php",
    ])
      expect(talksToMagento([change], graph), change).not.toBeNull();
    expect(
      talksToMagento(["magento/README.md", "storefront/components/ui/button.tsx"], graph),
    ).toBeNull();
    expect(taken(["magento/app/code/Shubo/Content/Model/Tree.php"])["magento-integration"]).toBe(
      "all",
    );
  });

  it("selects each page's main board, light only, for a shared foundation, and defers the rest", () => {
    const result = selection(["storefront/app/styles/tokens.css"], "pr", { budgetMs: 3_600_000 });
    const args = result.design!.args as string[];
    const boards = args.filter((_, i) => args[i - 1] === "--board");
    expect(boards.sort()).toEqual(
      mainBoards(manifest.BOARDS)
        // An e-mail's HTML is Magento's: no stylesheet of the app reaches it (P6-16).
        .filter((entry: { page: string }) => entry.page !== "emails")
        .map((entry: { board: string }) => `${entry.board}@light`)
        .sort(),
    );
    const deferred = result.deferred.map((item: { id: string }) => item.id);
    expect(deferred).toContain("Main.dc.html@dark");
    expect(deferred).toContain("Category-mobile.dc.html");
  });

  it("fits the budget, the closest first, and names every deferred item", () => {
    const changes = ["storefront/lib/cms/operations.ts"];
    const small = selection(changes, "pr", { budgetMs: 4 * 60_000 });
    const large = selection(changes, "pr", { budgetMs: 3_600_000 });
    expect(small.estimate.totalMs).toBeLessThanOrEqual(4 * 60_000);
    const count = (s: typeof small) =>
      (s.fixtures?.args.length ?? 0) + (s.magento?.args.length ?? 0);
    expect(count(small)).toBeLessThan(count(large));
    expect(
      small.deferred.some((item: { reason: string }) => item.reason === "over the time budget"),
    ).toBe(true);
    const section = deferredSection(small.deferred).join("\n");
    for (const item of small.deferred) expect(section).toContain(item.label);
  });

  it("always runs the bundle budgets and defers the lab timing budgets", () => {
    const result = selection(["storefront/components/category/category-header.tsx"], "pr", {
      budgetMs: 1,
    });
    expect(result.design!.args).toContain("--bytes-only");
    expect(result.design!.args).toEqual(expect.arrayContaining(["--performance", "category"]));
    expect(result.deferred.some((item: { id: string }) => item.id === "lab:category")).toBe(true);
  });

  it("orders by graph distance, the cheaper first among equals", () => {
    const step = "e2e-fixtures";
    const result = fit(
      [
        { step, id: "far", ms: 1000, distance: 3 },
        { step, id: "near-dear", ms: 3000, distance: 1 },
        { step, id: "near-cheap", ms: 1000, distance: 1 },
      ],
      { budgetMs: 5000, fixedMs: 0, overheads: { [step]: 1000 } },
    );
    expect(result.taken.map((item: { id: string }) => item.id)).toEqual([
      "near-cheap",
      "near-dear",
    ]);
    expect(result.deferred.map((item: { id: string }) => item.id)).toEqual(["far"]);
  });

  it("budgets every change, and checks the harness's own plan for a change to scripts/", () => {
    for (const file of [
      "storefront/pnpm-lock.yaml",
      "package.json",
      "storefront/next.config.ts",
      "storefront/proxy.ts",
      "storefront/lib/config/env.ts",
      "storefront/scripts/e2e.mjs",
    ]) {
      const result = selection([file], "pr");
      expect(result.estimate.totalMs, file).toBeLessThanOrEqual(10 * 60_000);
      expect(result.estimate.budgetMs, file).toBe(10 * 60_000);
    }
    expect(taken(["storefront/scripts/check-local.mjs"])["harness-plan"]).toBe("all");
    expect(taken(["storefront/components/ui/button.tsx"])["harness-plan"]).toBe("skip");
    expect(taken(["storefront/scripts/check-local.mjs"], "commit")["harness-plan"]).toBe("skip");
    expect(() => parseArgs(["--full"])).toThrow(/unknown argument/);
  });

  it("runs everything in the release check, the lab included", () => {
    const steps = plan(["docs/STATUS.md"], {
      level: "release",
      selection: selection(["docs/STATUS.md"], "release"),
    });
    for (const step of steps) {
      expect(step.run, step.id).toBe(step.id !== "harness-plan");
      expect(
        step.command.some((arg: string) => /^(--board|--page|--bytes-only|tests\/e2e\/)/.test(arg)),
      ).toBe(false);
    }
  });

  it("honours --all-e2e, --all-design and --design-page with no budget", () => {
    const result = selection(["docs/STATUS.md"], "pr", {
      request: { allE2e: true, allDesign: false, designPages: ["home"] },
    });
    expect(result.fixtures).toEqual({ args: [], why: "every spec, on request" });
    expect(result.magento).toEqual({ args: [], why: "every spec, on request" });
    expect(result.design!.args).toEqual(["--page", "home"]);
    const component = selection(["storefront/components/category/category-header.tsx"], "pr", {
      request: { allE2e: true, allDesign: false, designPages: [] },
    });
    expect(component.deferred.every((item: { step: string }) => item.step === "design")).toBe(true);
  });

  it("builds for the bundle checks alone when a build input changes and no spec is selected", () => {
    const steps = taken(["storefront/lib/unused/never-imported.ts"]);
    expect(steps["e2e-fixtures"]).toBe("build only");
  });

  it("runs the build fixtures when the store layout or the session changes", () => {
    expect(taken(["storefront/app/[store]/layout.tsx"])["build-fixtures"]).toBe("all");
    expect(taken(["storefront/lib/session/read.ts"])["build-fixtures"]).toBe("all");
  });

  it("runs the build fixtures when their runner or its build set-up changes", () => {
    expect(taken(["storefront/scripts/check-build-fixtures.mjs"])["build-fixtures"]).toBe("all");
    expect(taken(["storefront/scripts/next-build-rewrites.mjs"])["build-fixtures"]).toBe("all");
    expect(taken(["storefront/scripts/check-rule-fixtures.mjs"])["build-fixtures"]).toBe("skip");
    expect(taken(["storefront/scripts/check-build-fixtures.mjs"], "commit")["build-fixtures"]).toBe(
      "skip",
    );
  });

  it("parses its levels and refuses combinations that make no sense", () => {
    expect(parseArgs([]).level).toBe("local");
    expect(parseArgs(["--ci-fallback"]).level).toBe("pr");
    expect(parseArgs(["--commit"]).level).toBe("commit");
    expect(parseArgs(["--batch", "--since", "abc", "--no-github"])).toMatchObject({
      level: "batch",
      since: "abc",
      github: false,
    });
    expect(() => parseArgs(["--batch"])).toThrow(/--since/);
    expect(() => parseArgs(["--batch", "--since", "a", "--release"])).toThrow(/one of/);
    expect(parseArgs(["--design-args", "--base", "origin/main"]).designArgs).toBe(true);
    expect(() => parseArgs(["--design-args", "--commit"])).toThrow(/design job/);
    expect(parseArgs(["--release", "--no-github", "--since", "abc"])).toMatchObject({
      level: "release",
      github: false,
      since: "abc",
    });
    expect(parseArgs(["--budget", "5"]).budgetMin).toBe(5);
    expect(() => parseArgs(["--commit", "--release"])).toThrow(/one of/);
    expect(() => parseArgs(["--full"])).toThrow(/unknown argument/);
    expect(() => parseArgs(["--commit", "--all-design"])).toThrow(/no browser/);
    expect(() => parseArgs(["--no-github"])).toThrow(/--release/);
    expect(() => parseArgs(["--changes", "a"])).toThrow(/--dry-run/);
    expect(() => parseArgs(["--budget", "0"])).toThrow(/minutes/);
  });

  it("runs beside another heavy job only in the pull request check, and says so (#320)", () => {
    expect(parseArgs([]).wait).toBe(true);
    expect(parseArgs(["--no-wait", "--budget", "5"])).toMatchObject({
      wait: false,
      level: "local",
    });
    expect(parseArgs(["--ci-fallback", "--no-wait"])).toMatchObject({ wait: false, level: "pr" });
    expect(() => parseArgs(["--batch", "--since", "a", "--no-wait"])).toThrow(/pull request check/);
    expect(() => parseArgs(["--commit", "--no-wait"])).toThrow(/pull request check/);
    expect(() => parseArgs(["--release", "--no-wait"])).toThrow(/pull request check/);
    const head = { head: "abc1234", dirty: false, what: "pull request check", planned: "" };
    const alone = summaryHead({ ...head, wait: true }).join("\n");
    const beside = summaryHead({ ...head, wait: false }).join("\n");
    expect(alone).toMatch(/^## Local checks in place of CI \(Actions minutes exhausted\)/);
    expect(alone).not.toMatch(/--no-wait/);
    expect(beside).toMatch(/^## Local checks in place of CI \(Actions minutes exhausted\)/);
    expect(beside).toMatch(/--no-wait[^]*none was recorded into the averages/);
  });

  it("runs only what CI cannot at the local level: the local-Magento suites the diff selects", () => {
    const component = taken(["storefront/components/category/category-header.tsx"], "local");
    for (const id of STATIC) expect(component[id], id).toBe("all");
    for (const id of ["build-fixtures", "e2e-fixtures", "design", "e2e-magento", "magento-unit"])
      expect(component[id], id).toBe("skip");
    const steps = plan(["storefront/components/category/category-header.tsx"], {
      level: "local",
      selection: selection(["storefront/components/category/category-header.tsx"], "local"),
    });
    const design = steps.find((step: { id: string }) => step.id === "design") as { skip?: string };
    expect(design.skip).toMatch(/`design` job/);
    const operations = selection(["storefront/lib/cms/operations.ts"], "local", {
      budgetMs: 3_600_000,
    });
    expect(operations.magento!.args.length).toBeGreaterThan(0);
    expect(operations.fixtures).toBeNull();
    expect(operations.design).toBeNull();
    expect(taken(["magento/app/code/Shubo/Content/Model/Tree.php"], "local")["magento-unit"]).toBe(
      "all",
    );
    expect(taken(["storefront/app/[store]/layout.tsx"], "local")["build-fixtures"]).toBe("skip");
  });

  it("runs every local-Magento spec the batch selects, with no budget", () => {
    const changes = ["storefront/lib/cms/operations.ts", "storefront/components/ui/button.tsx"];
    const batch = selection(changes, "batch", { budgetMs: 1 });
    const local = selection(changes, "local", { budgetMs: 1 });
    expect(batch.estimate.budgetMs).toBe(Infinity);
    expect(batch.magento!.args.length).toBeGreaterThan(local.magento?.args.length ?? 0);
    expect(batch.deferred.filter((item: { step: string }) => item.step === "e2e-magento")).toEqual(
      [],
    );
    // A batch that talks to no Magento still runs the local-Magento specs its changes reach.
    const ui = selection(["storefront/components/ui/button.tsx"], "batch");
    expect(
      ui.deferred.some((item: { reason: string }) => /talks to Magento/.test(item.reason)),
    ).toBe(false);
    expect(ui.fixtures).toBeNull();
    expect(ui.design).toBeNull();
  });

  it("never gives CI's design job every board for a diff: the smoke set, then a time cap (D-142)", () => {
    const ci = (changes: string[], budgetMs?: number) =>
      ciDesignArgs({
        changes,
        graph,
        manifest,
        design: designTargets(changes, {
          manifest,
          manifestDiff: undefined,
          graph,
          warn: () => {},
        }),
        e2e: e2eTargets(changes, { graph, closures }),
        closures,
        timings,
        ...(budgetMs === undefined ? {} : { budgetMs }),
      })!;
    const boardsOf = (args: string[]) => args.filter((_, i) => args[i - 1] === "--board");

    // A shared foundation: each page's main board, light only; the rest go to the nightly run.
    const tokens = ci(["storefront/app/styles/tokens.css"]);
    const boards = boardsOf(tokens.args as string[]);
    expect(boards).toContain("Main.dc.html@light");
    expect(boards).toContain("Category.dc.html@light");
    expect(boards).not.toContain("Category-mobile.dc.html");
    expect(boards.every((board) => board.endsWith("@light"))).toBe(true);
    expect(tokens.args).toContain("--bytes-only");
    expect(tokens.deferred.length).toBeGreaterThan(boards.length);
    expect(tokens.why).toMatch(/left to the nightly run of every board/);

    // A diff that selects whole boards stops at the budget, and the bundle bytes still run.
    const button = ["storefront/components/ui/button.tsx"];
    const whole = ci(button, Infinity);
    const capped = ci(button, 1);
    expect(boardsOf(whole.args as string[]).length).toBeGreaterThan(0);
    expect(boardsOf(capped.args as string[])).toEqual([]);
    expect(capped.deferred.length).toBeGreaterThan(0);
    const docs = ["docs/STATUS.md"];
    expect(
      ciDesignArgs({
        changes: docs,
        graph,
        manifest,
        design: designTargets(docs, { manifest, manifestDiff: undefined, graph, warn: () => {} }),
        e2e: e2eTargets(docs, { graph, closures }),
        closures,
        timings,
      }),
    ).toBeNull();
  });

  it("files in the repository origin points at", () => {
    expect(originRepository("https://github.com/acme/shop.git")).toBe("acme/shop");
    expect(originRepository("git@github.com:acme/shop.git\n")).toBe("acme/shop");
    expect(originRepository("https://github.com/acme/shop")).toBe("acme/shop");
    expect(() => originRepository("https://example.com/x")).toThrow(/not a GitHub/);
  });

  it("heads the summary by its level", () => {
    const head = { head: "abc1234", dirty: false, what: "x", planned: "", wait: true };
    expect(summaryHead({ ...head, level: "batch" })[0]).toBe(
      "## Local checks: batch check (`--batch`)",
    );
    expect(summaryHead({ ...head, level: "local" })[0]).toBe("## Local checks: what CI cannot run");
    expect(
      deferredSection(
        [{ label: "a", step: "e2e-magento", ms: 1000, reason: "r" }],
        "batch check",
      )[0],
    ).toMatch(/^### Deferred to the batch check/);
  });

  it("records a test step's items and its overhead apart", () => {
    const step = { id: "e2e-fixtures", report: true };
    const tests = [
      {
        project: "fixture-origin",
        file: "tests/e2e/a.spec.ts",
        titles: ["x"],
        status: "passed",
        ms: 2000,
      },
      {
        project: "fixture-origin",
        file: "tests/e2e/a.spec.ts",
        titles: ["y"],
        status: "passed",
        ms: 1000,
      },
    ];
    expect(stepDurations(step, 10_000, tests, "pr")).toEqual({
      "e2e:fixture-origin:tests/e2e/a.spec.ts": 3000,
      "overhead:e2e-fixtures": 7000,
    });
    expect(stepDurations({ id: "lint" }, 500, [], "pr")).toEqual({ "step:lint": 500 });
    expect(Object.keys(stepDurations({ id: "design", report: true }, 1000, [], "release"))).toEqual(
      ["overhead:design+lab"],
    );
  });
});

describe("build inputs", () => {
  it("counts the app, the test pages and the recordings, not specs or other tests", () => {
    for (const file of [
      "app/[store]/layout.tsx",
      "components/ui/button.tsx",
      "tests/e2e/pages/shell.test/page.tsx",
      "tests/e2e/editor-pages/editor.test/page.tsx",
      "tests/fixtures/origin/CmsBlock/abc.json",
      "design/manifest.ts",
      "scripts/e2e.mjs",
    ])
      expect(isBuildInput(file), file).toBe(true);
    for (const file of [
      "tests/e2e/header.spec.ts",
      "tests/e2e/magento/routing.spec.ts",
      "tests/e2e/support/env.ts",
      "tests/unit/env.test.ts",
      "tests/design/boards.spec.ts",
      "tests/fixtures/rules/rule-1/x.ts",
      "design/reference/home/Home/board.png",
      "CLAUDE.md",
    ])
      expect(isBuildInput(file), file).toBe(false);
  });
});

describe("dirtyReport (#524)", () => {
  it("names what is uncommitted, then the diff, each cut to its limit", () => {
    const lines = dirtyReport(
      {
        status: " M magento/app/etc/config.php\n?? magento/pub/stray.txt",
        stat: " magento/app/etc/config.php | 2 +-",
        diff: "-        'Shubo_Downloads' => 1,\n+        'Shubo_Downloads' => 1,",
      },
      40,
    );
    expect(lines).toEqual([
      "Uncommitted (git status --porcelain):",
      "   M magento/app/etc/config.php",
      "  ?? magento/pub/stray.txt",
      "git diff --stat HEAD:",
      "   magento/app/etc/config.php | 2 +-",
      "git diff HEAD:",
      "-        'Shubo_Downloads' => 1,",
      "+        'Shubo_Downloads' => 1,",
    ]);
  });

  it("cuts a long list and says how much was left out", () => {
    const status = Array.from({ length: 45 }, (_, i) => `?? file-${i}`).join("\n");
    const lines = dirtyReport({ status }, 40);
    expect(lines).toHaveLength(42);
    expect(lines.at(-1)).toBe("  … 5 more lines");
  });
});
