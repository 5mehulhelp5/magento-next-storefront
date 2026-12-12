import { describe, expect, it } from "vitest";

import { failuresOf, nonTestFailures } from "../../scripts/check-local.mjs";
import {
  classify,
  describeCalls,
  describeCause,
  dryClient,
  failureId,
  failureIssue,
  findCauses,
  ghClient,
  grepFor,
  KINDS,
  publishRelease,
  releaseCommits,
  TRACKING_TITLE,
} from "../../scripts/local-checks/release.mjs";
import {
  addSamples,
  estimate,
  itemDurations,
  testsOfListLog,
  testsOfReport,
} from "../../scripts/local-checks/timings.mjs";

// The release check's results (scripts/local-checks/release.mjs, #315, D-109) with an injected
// GitHub client and test runner, and the averages the pull request check plans from
// (scripts/local-checks/timings.mjs). Nothing here writes to GitHub or runs a browser.

const test = (file: string, title: string) => ({
  project: "fixture-origin",
  file,
  line: 10,
  titles: ["a describe", title],
  status: "failed",
  ms: 100,
  error: "Error: expected 1 to be 2",
});
const header = {
  step: "e2e-fixtures",
  label: "`test:e2e --origin=fixtures`",
  test: test("tests/e2e/header.spec.ts", "opens the menu"),
};
const footer = {
  step: "e2e-fixtures",
  label: "`test:e2e --origin=fixtures`",
  test: test("tests/e2e/footer.spec.ts", "links"),
};
const php = {
  step: "magento-integration",
  label: "`magento/cli/test integration`",
  error: "FAILURES!",
};

describe("release check: flaky and causes", () => {
  it("lists a failure that passes on its immediate re-run as flaky", () => {
    const rerun = new Map([
      [failureId(header), "pass"],
      [failureId(footer), "fail"],
    ]);
    const { flaky, persistent } = classify([header, footer, php], rerun);
    expect(flaky).toEqual([header]);
    expect(persistent).toEqual([footer, php]);
  });

  it("names the first merge since the release where a failure fails", async () => {
    const commits = [
      { sha: "r".repeat(40), pr: null, subject: "released", released: true },
      { sha: "a".repeat(40), pr: 309, subject: "Merge pull request #309" },
      { sha: "b".repeat(40), pr: 312, subject: "Merge pull request #312" },
      { sha: "c".repeat(40), pr: 311, subject: "Merge pull request #311" },
    ];
    const fails = { [failureId(header)]: "b", [failureId(footer)]: "r" };
    const asked: string[] = [];
    const causes = await findCauses(
      [header, footer],
      commits,
      async (commit: { sha: string }, list: (typeof header)[]) => {
        asked.push(`${commit.sha[0]}:${list.length}`);
        const order = "rabc";
        return new Map(
          list.map((f: typeof header) => [
            failureId(f),
            order.indexOf(commit.sha[0]!) >= order.indexOf(fails[failureId(f)]!) ? "fail" : "pass",
          ]),
        );
      },
    );
    expect(causes.get(failureId(header))).toMatchObject({ kind: "merge", pr: 312 });
    expect(causes.get(failureId(footer))).toMatchObject({ kind: "released" });
    // A resolved failure is not run again; nothing runs once all are resolved.
    expect(asked).toEqual(["r:2", "a:1", "b:1"]);
  });

  it("keeps a step's failure outside its tests beside its failed tests", () => {
    const step = { id: "e2e-fixtures", label: "e2e", report: true };
    const log =
      "check:bundles: no Puck outside the editor\nshell tags: /x has 130 tags\n  1 failed";
    expect(nonTestFailures(log)).toEqual(["shell tags: /x has 130 tags"]);
    const failures = failuresOf(step, [header.test], 1, log);
    expect(failures.map((f: { test?: unknown }) => Boolean(f.test))).toEqual([true, false]);
    expect(failuresOf(step, [header.test], 1, "  1 failed")).toHaveLength(1);
    expect(failuresOf(step, [], 1, "next build failed; no browser tests ran")).toHaveLength(1);
    // The flaky test passes again; the shell tags still fail: that one is filed.
    const [test, outside] = failures;
    const { flaky, persistent } = classify(
      failures,
      new Map([
        [failureId(test), "pass"],
        [failureId(outside), "fail"],
      ]),
    );
    expect(flaky).toEqual([test]);
    expect(persistent).toEqual([outside]);
  });

  it("names no merge for sure when the failure could not run on an earlier commit", async () => {
    const commits = [
      { sha: "r".repeat(40), pr: null, subject: "released", released: true },
      { sha: "a".repeat(40), pr: 309, subject: "Merge pull request #309" },
    ];
    const causes = await findCauses([header], commits, async (commit: { sha: string }) => {
      if (commit.sha.startsWith("r")) throw new Error("pnpm install failed there");
      return new Map([[failureId(header), "fail"]]);
    });
    const cause = causes.get(failureId(header));
    expect(cause).toMatchObject({ kind: "merge", pr: 309 });
    expect(describeCause(cause)).toMatch(/could not run on the last released commit/);
    expect(describeCause(cause)).not.toMatch(/broke it/);
  });

  it("says when a failure does not reproduce or could not run", async () => {
    const commits = [{ sha: "r".repeat(40), pr: null, subject: "released", released: true }];
    const causes = await findCauses(
      [header, footer],
      commits,
      async () =>
        new Map([
          [failureId(header), "pass"],
          [failureId(footer), "error"],
        ]),
    );
    expect(causes.get(failureId(header))).toEqual({ kind: "not reproduced" });
    expect(causes.get(failureId(footer))).toMatchObject({ kind: "unknown" });
  });

  it("reads the merges since the release, oldest first, with the released commit first", () => {
    const log = [
      `${"c".repeat(40)}\tp1 p2\tMerge pull request #311 from x`,
      `${"b".repeat(40)}\tp1 p2\tMerge pull request #312 from y`,
    ].join("\n");
    const git = (args: string[]) => (args[0] === "rev-parse" ? "r".repeat(40) : log);
    expect(releaseCommits("origin/staging", git).map((c: { pr: number | null }) => c.pr)).toEqual([
      null,
      312,
      311,
    ]);
  });

  it("matches exactly the failing tests when re-run", () => {
    const pattern = new RegExp(grepFor([header.test, footer.test]));
    expect(pattern.test("fixture-origin tests/e2e/header.spec.ts a describe opens the menu")).toBe(
      true,
    );
    expect(pattern.test("a describe opens the menu twice")).toBe(false);
    const design = new RegExp(
      grepFor([
        { ...header.test, titles: ["Main.dc.html (Home · desktop)", "light › hero › visual"] },
      ]),
    );
    expect(
      design.test(
        "design tests/design/boards.spec.ts Main.dc.html (Home · desktop) light › hero › visual",
      ),
    ).toBe(true);
    expect(design.test("Main.dc.html (Home · desktop) dark › hero › visual")).toBe(false);
  });
});

describe("release check: GitHub", () => {
  const causes = new Map([
    [failureId(footer), { kind: "merge", sha: "b".repeat(40), pr: 312, subject: "" }],
  ]);

  it("files each failure as a bug in the project and comments the table on the tracking issue", async () => {
    const client = dryClient();
    const result = await publishRelease(client, {
      head: "abc1234",
      since: "r".repeat(40),
      table: "| Step | Result |",
      flaky: [header],
      failures: [footer],
      causes,
    });
    const created = client.calls.filter((c: { call: string }) => c.call === "createIssue");
    expect(created.map((c: { title: string }) => c.title)).toEqual([
      "Release check: tests/e2e/footer.spec.ts › a describe › links",
      TRACKING_TITLE,
    ]);
    expect(created[0]).toMatchObject({ labels: ["bug"] });
    expect(created[0].body).toContain("#312");
    expect(created[0].body).toContain("expected 1 to be 2");
    expect(client.calls).toContainEqual(
      expect.objectContaining({
        call: "setProjectFields",
        number: result.issues.get(failureId(footer)),
        kind: "Bug",
        status: "Todo",
        area: "Storefront",
      }),
    );
    const comment = client.calls.find((c: { call: string }) => c.call === "comment");
    expect(comment.number).toBe(result.tracking);
    expect(comment.body).toContain("| Step | Result |");
    expect(comment.body).toContain("Flaky");
    expect(comment.body).toContain("opens the menu");
    expect(comment.body).toContain(`#${result.issues.get(failureId(footer))}`);
    expect(describeCalls(client.calls)).toContain("Release check: tests/e2e/footer.spec.ts");
  });

  it("comments on an open issue with the same title instead of filing it twice", async () => {
    const title = failureIssue(footer, {
      head: "x",
      since: "r".repeat(40),
      cause: undefined,
    }).title;
    const client = dryClient({
      open: new Map([
        [title, 77],
        [TRACKING_TITLE, 5],
      ]),
    });
    const result = await publishRelease(client, {
      head: "abc1234",
      since: "r".repeat(40),
      table: "",
      flaky: [],
      failures: [footer],
      causes,
    });
    expect(client.calls.some((c: { call: string }) => c.call === "createIssue")).toBe(false);
    expect(result.issues.get(failureId(footer))).toBe(77);
    expect(
      client.calls
        .filter((c: { call: string }) => c.call === "comment")
        .map((c: { number: number }) => c.number),
    ).toEqual([77, 5]);
  });

  it("goes on when a GitHub call fails, and reports it", async () => {
    const client = dryClient({ open: new Map([[TRACKING_TITLE, 5]]) });
    client.setProjectFields = async () => {
      throw new Error("missing the project scope");
    };
    const result = await publishRelease(client, {
      head: "h",
      since: "r".repeat(40),
      table: "",
      flaky: [],
      failures: [footer, php],
      causes: new Map(),
    });
    expect(result.issues.size).toBe(2);
    expect(result.errors).toHaveLength(2);
    expect(result.commentUrl).toMatch(/#5/);
    const broken = dryClient();
    broken.createIssue = async () => {
      throw new Error("gh: not logged in");
    };
    const none = await publishRelease(broken, {
      head: "h",
      since: "r".repeat(40),
      table: "",
      flaky: [],
      failures: [footer],
      causes: new Map(),
    });
    expect(none.tracking).toBeNull();
    expect(none.body).toContain("(not filed)");
    expect(none.errors.length).toBeGreaterThan(0);
  });

  it("skips the project fields a token without the project scope cannot set, and lists them once (#485)", async () => {
    const client = dryClient({ projectScope: false });
    client.setProjectFields = async () => {
      throw new Error("must not be called");
    };
    const result = await publishRelease(client, {
      head: "h",
      since: "r".repeat(40),
      table: "",
      flaky: [],
      failures: [footer, php],
      causes: new Map(),
      kind: KINDS.batch,
    });
    expect(result.errors).toEqual([]);
    expect(result.fieldsLeft).toEqual([
      result.issues.get(failureId(footer)),
      result.issues.get(failureId(php)),
      result.tracking,
    ]);
    expect(result.commentUrl).toBeTruthy();
    expect(describeCalls(client.calls, result.fieldsLeft)).toContain(
      `Project fields left for the coordinator (\`tools/project_item.py\`): #${result.fieldsLeft[0]}`,
    );
    const probed = dryClient({ probe: async () => false });
    const dry = await publishRelease(probed, {
      head: "h",
      since: "r".repeat(40),
      table: "",
      flaky: [],
      failures: [footer],
      causes: new Map(),
    });
    expect(dry.fieldsLeft).toHaveLength(2);
    expect(probed.calls.some((c: { call: string }) => c.call === "setProjectFields")).toBe(false);
  });

  it("sets the fields as before with the project scope, and a failure stays an error (#485)", async () => {
    const set = dryClient({ projectScope: true });
    const ok = await publishRelease(set, {
      head: "h",
      since: "r".repeat(40),
      table: "",
      flaky: [],
      failures: [footer],
      causes: new Map(),
    });
    expect(ok.fieldsLeft).toEqual([]);
    expect(set.calls.filter((c: { call: string }) => c.call === "setProjectFields")).toHaveLength(
      2,
    );
    const failing = dryClient({ open: new Map([[TRACKING_TITLE, 5]]) });
    failing.canSetProjectFields = async () => {
      throw new Error("gh: offline");
    };
    failing.setProjectFields = async () => {
      throw new Error("project not found");
    };
    const result = await publishRelease(failing, {
      head: "h",
      since: "r".repeat(40),
      table: "",
      flaky: [],
      failures: [footer],
      causes: new Map(),
    });
    expect(result.fieldsLeft).toEqual([]);
    expect(result.errors).toEqual([
      expect.stringMatching(/^the project fields of #\d+: project not found$/),
    ]);
  });

  it("reads the project scope from the token's X-OAuth-Scopes header", async () => {
    const probe = (headers: string) =>
      ghClient({
        repository: "o/r",
        root: "/repo",
        run: () => ({ status: 0, stdout: `HTTP/2.0 200 OK\r\n${headers}\r\n\r\n{}`, stderr: "" }),
      }).canSetProjectFields();
    expect(
      await probe("Content-Type: application/json\r\nX-Oauth-Scopes: gist, project, repo"),
    ).toBe(true);
    expect(await probe("X-Oauth-Scopes: repo, read:project")).toBe(false);
    expect(await probe("Content-Type: application/json")).toBe(false);
    await expect(
      ghClient({
        repository: "o/r",
        root: "/repo",
        run: () => ({ status: 1, stdout: "", stderr: "offline" }),
      }).canSetProjectFields(),
    ).rejects.toThrow(/offline/);
  });

  it("says no failure means the commit may go to staging, and gives Magento's failures the Magento area", async () => {
    const client = dryClient({ open: new Map([[TRACKING_TITLE, 5]]) });
    await publishRelease(client, {
      head: "h",
      since: "r".repeat(40),
      table: "",
      flaky: [],
      failures: [],
      causes: new Map(),
    });
    expect(client.calls.at(-1).body).toContain("may go to staging");
    expect(failureIssue(php, { head: "h", since: "r".repeat(40), cause: undefined }).area).toBe(
      "Magento",
    );
  });

  it('files the batch check\'s failures as "Batch check: …" on the issue "Batch checks" (D-141)', async () => {
    const client = dryClient();
    await publishRelease(client, {
      head: "abc1234",
      since: "r".repeat(40),
      table: "",
      flaky: [],
      failures: [footer],
      causes,
      kind: KINDS.batch,
    });
    const created = client.calls.filter((c: { call: string }) => c.call === "createIssue");
    expect(created.map((c: { title: string }) => c.title)).toEqual([
      "Batch check: tests/e2e/footer.spec.ts › a describe › links",
      "Batch checks",
    ]);
    expect(created[0].body).toContain("`pnpm check:local --batch`, D-141");
    expect(created[0].body).toContain("Since the batch's start");
    const comment = client.calls.find((c: { call: string }) => c.call === "comment");
    expect(comment.body).toMatch(/^## Batch check: `abc1234`/);
    expect(comment.body).not.toContain("staging");
  });

  it("drives gh and project_item.py through the injected runner", async () => {
    const calls: { command: string; args: string[]; input?: string }[] = [];
    const run = (command: string, args: string[], options: { input?: string }) => {
      calls.push({ command, args, input: options.input });
      const stdout =
        args[1] === "list"
          ? JSON.stringify([
              { number: 4, title: "Release checks (old)" },
              { number: 5, title: TRACKING_TITLE },
            ])
          : args[1] === "create"
            ? "https://github.com/o/r/issues/321\n"
            : "";
      return { status: 0, stdout, stderr: "" };
    };
    const client = ghClient({ repository: "o/r", root: "/repo", run });
    expect(await client.findOpenIssue(TRACKING_TITLE)).toBe(5);
    expect(await client.createIssue({ title: "T", body: "B", labels: ["bug"] })).toBe(321);
    await client.setProjectFields(321, { status: "Todo", kind: "Bug", area: "Design" });
    expect(calls[1]).toMatchObject({ command: "gh", input: "B" });
    expect(calls[1]!.args).toEqual(expect.arrayContaining(["--label", "bug", "--repo", "o/r"]));
    expect(calls[2]!.args).toEqual([
      "tools/project_item.py",
      "321",
      "--status",
      "Todo",
      "--kind",
      "Bug",
      "--area",
      "Design",
    ]);
  });
});

describe("timings", () => {
  it("averages the last samples and falls back to a default by kind", () => {
    const timings = { version: 1, items: {} };
    for (const ms of [1000, 2000, 3000, 4000, 5000, 6000]) addSamples(timings, { "step:lint": ms });
    expect(estimate(timings, "step:lint")).toBe(4000);
    expect(estimate(timings, "e2e:magento:tests/e2e/x.spec.ts")).toBe(8000);
    expect(estimate(timings, "design:X.dc.html:interactions")).toBe(5000);
  });

  it("reads per-item durations from a JSON report and from a list log alike", () => {
    const report = {
      config: { rootDir: "/app/tests/e2e" },
      suites: [
        {
          title: "../design/boards.spec.ts",
          file: "../design/boards.spec.ts",
          suites: [
            {
              title: "Main.dc.html (Home · desktop)",
              file: "../design/boards.spec.ts",
              specs: [
                {
                  title: "light › hero › visual",
                  file: "../design/boards.spec.ts",
                  line: 300,
                  tests: [
                    { projectName: "design", status: "expected", results: [{ duration: 1000 }] },
                  ],
                },
                {
                  title: "dark › hero › visual",
                  file: "../design/boards.spec.ts",
                  line: 300,
                  tests: [
                    {
                      projectName: "design",
                      status: "unexpected",
                      results: [
                        { duration: 500, errors: [{ message: "\u001b[31mboom\u001b[39m" }] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const fromReport = testsOfReport(report, "/app");
    expect(fromReport[0]!.file).toBe("tests/design/boards.spec.ts");
    expect(fromReport[1]).toMatchObject({
      status: "failed",
      error: "boom",
      titles: ["Main.dc.html (Home · desktop)", "dark › hero › visual"],
    });
    const log = [
      "  ✓     1 [design] › tests/design/boards.spec.ts:300:13 › Main.dc.html (Home · desktop) › light › hero › visual (1.0s)",
      "  ✘     2 [design] › tests/design/boards.spec.ts:300:13 › Main.dc.html (Home · desktop) › dark › hero › visual (500ms)",
      "  ✓     3 [fixture-origin] › tests/e2e/header.spec.ts:12:3 › menu › opens (1.2m)",
    ].join("\n");
    expect(itemDurations(fromReport)).toEqual({
      "design:Main.dc.html:light": 1000,
      "design:Main.dc.html:dark": 500,
    });
    expect(itemDurations(testsOfListLog(log))).toEqual({
      "design:Main.dc.html:light": 1000,
      "design:Main.dc.html:dark": 500,
      "e2e:fixture-origin:tests/e2e/header.spec.ts": 72_000,
    });
  });
});
