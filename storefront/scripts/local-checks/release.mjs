// The release check's results (#315, D-109): flaky tests, the cause of each failure, and what it
// writes to GitHub. Everything that touches GitHub or runs a test goes through an injected client or
// runner, so unit tests (tests/unit/check-local-release.test.ts) exercise it without either.
//
// - Flaky: a test (or a step that is not a test suite) that fails and then passes on an immediate
//   re-run is listed as flaky in the table, not filed.
// - Cause: each failure that fails again is re-run on the last released commit and then on each
//   merge since, oldest first; the first one where it fails names the pull request that broke it
//   (or the released commit, when it already failed there).
// - GitHub: the table goes on the tracking issue "Release checks" as a comment; each failure gets
//   an issue "Release check: …" with the `bug` label, Kind Bug, its Area and Status Todo (an open
//   issue with the same title gets a comment instead of a second issue). A token without the
//   `project` scope (the batch check's job token on GitHub, D-163) cannot set the fields: they are
//   skipped and the issues listed as left for the coordinator (#485).

import { spawnSync } from "node:child_process";

export const TRACKING_TITLE = "Release checks";

/**
 * What a run is filed as: the release check (`--release`, D-109) or the batch check (`--batch`,
 * D-141), which runs on `main` after a batch of pull requests has merged.
 */
export const KINDS = {
  release: {
    name: "Release check",
    tracking: TRACKING_TITLE,
    command: "`pnpm check:local --release`, D-109",
    since: "the last release",
    sinceCommit: "the last released commit",
    pass: "**No failures: this commit may go to staging.**",
    after:
      "Fix it in a pull request that goes through CI; then the release check runs the failed parts again.",
  },
  batch: {
    name: "Batch check",
    tracking: "Batch checks",
    command: "`pnpm check:local --batch`, D-141",
    since: "the batch's start",
    sinceCommit: "`main` before the batch",
    pass: "**No failures: the batch holds against local Magento.**",
    after: "Fix it in a pull request; the next batch check runs it again.",
  },
};
const TITLE_LIMIT = 200;
const ERROR_LIMIT = 4000;

/** A failure's stable id within a run. */
export const failureId = (failure) =>
  failure.test
    ? `${failure.step}|${failure.test.file}|${failure.test.titles.join(" › ")}`
    : failure.step;

/** Playwright's -g pattern matching exactly these tests (their describe titles and title). */
export function grepFor(tests) {
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  return tests.map((test) => `(?:${test.titles.map(escape).join(" ")}$)`).join("|");
}

/**
 * Splits failures into flaky and persistent by a re-run's outcome: `rerun` maps a failure's id to
 * "pass" or "fail" (a failure the re-run did not report stays persistent).
 */
export function classify(failures, rerun) {
  const flaky = [];
  const persistent = [];
  for (const failure of failures)
    (rerun.get(failureId(failure)) === "pass" ? flaky : persistent).push(failure);
  return { flaky, persistent };
}

/**
 * The merges since `since` on HEAD's first-parent line, oldest first, with the released commit
 * first: [{ sha, pr, subject, released? }]. `git` runs a git command and returns its stdout.
 */
export function releaseCommits(since, git) {
  const released = git(["rev-parse", since]);
  const lines = git(["log", "--first-parent", "--format=%H%x09%P%x09%s", `${released}..HEAD`])
    .split("\n")
    .filter(Boolean)
    .reverse();
  const commits = [
    { sha: released, pr: null, subject: "the last released commit", released: true },
  ];
  for (const line of lines) {
    const [sha, parents, subject] = line.split("\t");
    const pr = subject.match(/Merge pull request #(\d+)/)?.[1];
    const isMerge = parents.split(" ").length > 1;
    if (isMerge || sha === lines.at(-1)?.split("\t")[0])
      commits.push({ sha, pr: pr ? Number(pr) : null, subject });
  }
  return commits;
}

/**
 * Finds what broke each failure. `runAt(commit, failures)` runs the failures at that commit and
 * resolves to a Map id → "pass" | "fail" | "error" (could not run there). Returns a Map id →
 * cause: { kind: "released", sha } | { kind: "merge", sha, pr, subject } | { kind: "not
 * reproduced" } | { kind: "unknown", note }.
 */
export async function findCauses(failures, commits, runAt) {
  const causes = new Map();
  let open = [...failures];
  // Commits where a failure could not run: a later failure there cannot name its cause for sure.
  const missed = new Map();
  const miss = (id, commit, why) => missed.set(id, [...(missed.get(id) ?? []), { ...commit, why }]);
  for (const commit of commits) {
    if (!open.length) break;
    let results;
    try {
      results = await runAt(commit, open);
    } catch (error) {
      for (const failure of open) miss(failureId(failure), commit, error.message);
      continue;
    }
    const still = [];
    for (const failure of open) {
      const id = failureId(failure);
      const result = results.get(id);
      if (result === "fail") {
        const uncertain = missed.get(id) ?? [];
        causes.set(
          id,
          commit.released
            ? { kind: "released", sha: commit.sha }
            : {
                kind: "merge",
                sha: commit.sha,
                pr: commit.pr,
                subject: commit.subject,
                ...(uncertain.length ? { uncertain } : {}),
              },
        );
      } else {
        if (result !== "pass") miss(id, commit, "the test did not run there");
        still.push(failure);
      }
    }
    open = still;
  }
  for (const failure of open) {
    const id = failureId(failure);
    const uncertain = missed.get(id);
    causes.set(
      id,
      uncertain
        ? {
            kind: "unknown",
            note: uncertain.map((c) => `\`${c.sha.slice(0, 8)}\`: ${c.why}`).join("; "),
          }
        : { kind: "not reproduced" },
    );
  }
  return causes;
}

/** One sentence for a cause. */
export function describeCause(cause) {
  if (!cause) return "Cause not looked for.";
  if (cause.kind === "released")
    return `Already fails on the last released commit \`${cause.sha.slice(0, 8)}\`: not caused by a merge since.`;
  if (cause.kind === "merge" && cause.uncertain?.length) {
    const where = cause.uncertain
      .map((c) =>
        c.released
          ? `the last released commit \`${c.sha.slice(0, 8)}\``
          : c.pr
            ? `#${c.pr}`
            : `\`${c.sha.slice(0, 8)}\``,
      )
      .join(", ");
    return `First seen failing on ${cause.pr ? `the merge of #${cause.pr}` : ""} (\`${cause.sha.slice(0, 8)}\`), but it could not run on ${where}, so the cause may be there instead.`;
  }
  if (cause.kind === "merge")
    return cause.pr
      ? `First fails on the merge of #${cause.pr} (\`${cause.sha.slice(0, 8)}\`): that pull request broke it.`
      : `First fails on \`${cause.sha.slice(0, 8)}\` (${cause.subject}).`;
  if (cause.kind === "candidates")
    return cause.prs.length
      ? `Not re-run on older commits (${cause.note}); merges since the release: ${cause.prs.join(", ")}.`
      : `Not re-run on older commits (${cause.note}); no merge since the release.`;
  if (cause.kind === "not reproduced")
    return "Passes on every merge since the release when re-run alone: it fails only together with other tests, or on this machine's state.";
  return `Cause unknown: ${cause.note}.`;
}

/** The Area of a step's failure (the project's field). */
export function areaOf(step) {
  if (step.startsWith("magento-")) return "Magento";
  if (step === "design") return "Design";
  return "Storefront";
}

/** The issue for one failure: { title, body, labels, area }. */
export function failureIssue(failure, { head, since, cause, kind = KINDS.release }) {
  const what = failure.test
    ? `${failure.test.file} › ${failure.test.titles.join(" › ")}`
    : failure.label.replace(/`/g, "");
  let title = `${kind.name}: ${what}`;
  if (title.length > TITLE_LIMIT) title = `${title.slice(0, TITLE_LIMIT - 1)}…`;
  const error = (
    failure.error ||
    failure.test?.error ||
    "(no error text; see the step's log)"
  ).slice(0, ERROR_LIMIT);
  const body = [
    `The ${kind.name.toLowerCase()} (${kind.command}) on \`${head}\` failed here, and failed again on an immediate re-run.`,
    "",
    `- Step: ${failure.label}`,
    failure.test
      ? `- Test: \`${failure.test.file}:${failure.test.line}\` (${failure.test.project})`
      : "",
    `- Since ${kind.since} (\`${since.slice(0, 8)}\`): ${describeCause(cause)}`,
    "",
    "```",
    error.replace(/```/g, "'''"),
    "```",
    "",
    kind.after,
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");
  return { title, body, labels: ["bug"], area: areaOf(failure.step) };
}

/** The tracking issue's comment: the table, the flaky tests, the failures with their issues. */
export function releaseComment({
  head,
  since,
  table,
  flaky,
  failures,
  issues,
  causes,
  kind = KINDS.release,
}) {
  const lines = [
    `## ${kind.name}: \`${head}\``,
    "",
    `Since ${kind.sinceCommit} \`${since.slice(0, 8)}\`.`,
    "",
    table,
    "",
  ];
  lines.push(
    flaky.length
      ? `**Flaky** (failed, then passed on an immediate re-run; not filed): ${flaky.map((f) => `\`${failureTitle(f)}\``).join("; ")}.`
      : "No flaky tests.",
    "",
  );
  if (failures.length) {
    lines.push("**Failures:**", "");
    for (const failure of failures) {
      const id = failureId(failure);
      const issue = issues.get(id);
      lines.push(
        `- ${issue ? `#${issue}` : "(not filed)"} ${failureTitle(failure)}: ${describeCause(causes.get(id))}`,
      );
    }
  } else lines.push(kind.pass);
  return `${lines.join("\n")}\n`;
}

function failureTitle(failure) {
  return failure.test
    ? `${failure.test.file} › ${failure.test.titles.at(-1)}`
    : failure.label.replace(/`/g, "");
}

/**
 * Writes the release check's results through `client`: the failure issues first (so the comment
 * links them), then the comment on the tracking issue. A call that throws is listed in `errors` and
 * the rest still run. Returns { tracking, issues: Map id → number, commentUrl, body, errors,
 * fieldsLeft: the issues whose project fields the token could not set }.
 */
export async function publishRelease(
  client,
  { head, since, table, flaky, failures, causes, kind = KINDS.release },
) {
  const issues = new Map();
  // One call that fails (an expired token, a missing scope) is reported and the rest go on.
  const errors = [];
  const attempt = async (what, call) => {
    try {
      return await call();
    } catch (error) {
      errors.push(`${what}: ${error.message}`);
      return null;
    }
  };
  // A token that cannot set the project fields (no `project` scope: the job's own token on GitHub,
  // D-163) does not try: the issues are listed for the coordinator, not reported as errors (#485).
  // The token is probed once, on the first field to set; a probe that cannot tell tries, so a
  // failure there stays an error.
  let canSetFields;
  const fieldsLeft = [];
  const setFields = async (number, fields) => {
    if (canSetFields === undefined) {
      try {
        canSetFields = (await client.canSetProjectFields()) !== false;
      } catch {
        canSetFields = true;
      }
    }
    if (!canSetFields) fieldsLeft.push(number);
    else
      await attempt(`the project fields of #${number}`, () =>
        client.setProjectFields(number, fields),
      );
  };
  for (const failure of failures) {
    const id = failureId(failure);
    const issue = failureIssue(failure, { head, since, cause: causes.get(id), kind });
    const open = await attempt(`finding "${issue.title}"`, () => client.findOpenIssue(issue.title));
    if (open) {
      await attempt(`commenting on #${open}`, () =>
        client.comment(
          open,
          `Failed again in the ${kind.name.toLowerCase()} on \`${head}\`.\n\n${issue.body}`,
        ),
      );
      issues.set(id, open);
      continue;
    }
    const number = await attempt(`filing "${issue.title}"`, () => client.createIssue(issue));
    if (!number) continue;
    issues.set(id, number);
    await setFields(number, { status: "Todo", kind: "Bug", area: issue.area });
  }
  let tracking = await attempt("finding the tracking issue", () =>
    client.findOpenIssue(kind.tracking),
  );
  if (!tracking) {
    tracking = await attempt("filing the tracking issue", () =>
      client.createIssue({
        title: kind.tracking,
        body: `The ${kind.name.toLowerCase()}'s results, one comment per run (${kind.command}). A failure becomes its own issue, titled "${kind.name}: …".`,
        labels: [],
        area: "CI",
      }),
    );
    if (tracking) await setFields(tracking, { status: "Backlog", kind: "Chore", area: "CI" });
  }
  const body = releaseComment({ head, since, table, flaky, failures, issues, causes, kind });
  const commentUrl = tracking
    ? await attempt(`commenting on #${tracking}`, () => client.comment(tracking, body))
    : null;
  return { tracking, issues, commentUrl, body, errors, fieldsLeft };
}

/**
 * The client that writes to GitHub with `gh` and `tools/project_item.py`.
 *
 * @param {{ repository: string, root: string, run?: (command: string, args: string[], options: any) => any }} options
 */
export function ghClient({ repository, root, run = spawnSync }) {
  const call = (command, args, input) => {
    const result = run(command, args, { cwd: root, encoding: "utf8", input });
    if (result.status !== 0)
      throw new Error(`${command} ${args[0]} ${args[1] ?? ""}: ${(result.stderr ?? "").trim()}`);
    return result.stdout.trim();
  };
  const repo = ["--repo", repository];
  return {
    /**
     * Whether the token can set the project fields: a classic or OAuth token lists its scopes in
     * `X-OAuth-Scopes`, and a user-owned project needs `project`. A job's own token (and a
     * fine-grained one) sends no such header and cannot reach a user's project. Throws when the
     * probe fails, and the caller then tries.
     */
    async canSetProjectFields() {
      const scopes = call("gh", ["api", "--include", "rate_limit"]).match(
        /^x-oauth-scopes:[ \t]*(.*)$/im,
      );
      return Boolean(scopes?.[1].split(",").some((scope) => scope.trim() === "project"));
    },
    async findOpenIssue(title) {
      const found = JSON.parse(
        call("gh", [
          "issue",
          "list",
          ...repo,
          "--state",
          "open",
          "--search",
          `in:title "${title.replace(/"/g, "")}"`,
          "--json",
          "number,title",
          "--limit",
          "50",
        ]),
      );
      return found.find((issue) => issue.title === title)?.number ?? null;
    },
    async createIssue({ title, body, labels }) {
      const url = call(
        "gh",
        [
          "issue",
          "create",
          ...repo,
          "--title",
          title,
          "--body-file",
          "-",
          ...labels.flatMap((label) => ["--label", label]),
        ],
        body,
      );
      return Number(url.match(/\/issues\/(\d+)/)?.[1]);
    },
    async comment(number, body) {
      return call("gh", ["issue", "comment", String(number), ...repo, "--body-file", "-"], body);
    },
    async setProjectFields(number, { status, kind, area }) {
      call("python3", [
        "tools/project_item.py",
        String(number),
        "--status",
        status,
        "--kind",
        kind,
        "--area",
        area,
      ]);
    },
  };
}

/**
 * A client that writes nothing: it records what it would do (`--no-github`, and the tests).
 *
 * @param {{ open?: Map<string, number>, projectScope?: boolean, probe?: () => Promise<boolean> }} [options]
 */
export function dryClient({ open = new Map(), projectScope = true, probe } = {}) {
  const calls = [];
  let next = 9000;
  return {
    calls,
    async canSetProjectFields() {
      return probe ? probe() : projectScope;
    },
    async findOpenIssue(title) {
      calls.push({ call: "findOpenIssue", title });
      return open.get(title) ?? null;
    },
    async createIssue(issue) {
      const number = next++;
      calls.push({ call: "createIssue", number, ...issue });
      return number;
    },
    async comment(number, body) {
      calls.push({ call: "comment", number, body });
      return `(dry run) comment on #${number}`;
    },
    async setProjectFields(number, fields) {
      calls.push({ call: "setProjectFields", number, ...fields });
    },
  };
}

/**
 * What a dry client recorded, as Markdown for .local-checks/github-dry-run.md, with the issues
 * whose project fields the token could not set (#485).
 */
export function describeCalls(calls, fieldsLeft = []) {
  const lines = ["# What the release check would write to GitHub (--no-github)", ""];
  for (const call of calls) {
    if (call.call === "createIssue")
      lines.push(
        `## New issue (#${call.number} here): ${call.title}`,
        "",
        `Labels: ${call.labels.join(", ") || "none"}`,
        "",
        call.body,
        "",
      );
    else if (call.call === "comment")
      lines.push(`## Comment on #${call.number}`, "", call.body, "");
    else if (call.call === "setProjectFields")
      lines.push(
        `- Project fields of #${call.number}: Status ${call.status}, Kind ${call.kind}, Area ${call.area}`,
        "",
      );
  }
  if (fieldsLeft.length)
    lines.push(
      `- Project fields left for the coordinator (\`tools/project_item.py\`): ${fieldsLeft.map((n) => `#${n}`).join(", ")}`,
      "",
    );
  return `${lines.join("\n")}\n`;
}
