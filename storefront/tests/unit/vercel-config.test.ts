import path from "node:path";

import { describe, expect, it } from "vitest";

import { config } from "../../vercel";

// Which pushes deploy on their own (spec 09 section 7, D-179). Vercel matches the keys with
// minimatch; Node's `matchesGlob` agrees with it for `*` and `**`, which is all the keys use.
function deploys(branch: string): boolean {
  const rules = config.git?.deploymentEnabled;
  if (typeof rules !== "object" || rules === null) throw new Error("expected per-branch rules");
  const matched = Object.entries(rules).filter(([pattern]) =>
    path.posix.matchesGlob(branch, pattern),
  );
  // Vercel: a branch matching several rules deploys when at least one is true; unnamed ones deploy.
  return matched.length === 0 || matched.some(([, enabled]) => enabled);
}

describe("vercel.ts git.deploymentEnabled", () => {
  it("deploys staging on every push", () => {
    expect(deploys("staging")).toBe(true);
  });

  it("does not deploy main until P7-1", () => {
    expect(deploys("main")).toBe(false);
  });

  it("does not deploy the task branches, however many slashes", () => {
    expect(deploys("claude/497-wishlist-boards")).toBe(false);
    expect(deploys("claude/520-vercel-previews")).toBe(false);
    expect(deploys("claude/a/b")).toBe(false);
  });

  it("leaves other branches to Vercel's default", () => {
    expect(deploys("claude")).toBe(true);
    expect(deploys("feature-x")).toBe(true);
  });

  it("keeps production builds skipped (D-060)", () => {
    expect(config.ignoreCommand).toBe('[ "$VERCEL_ENV" = production ]');
  });
});
