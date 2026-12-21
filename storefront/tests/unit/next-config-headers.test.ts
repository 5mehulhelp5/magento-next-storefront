import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import config from "../../next.config";

// Spec 09, section 5 and check 6: noindex everywhere except production.
async function robotsHeader(): Promise<string | undefined> {
  const rules = (await config("phase-development-server").headers?.()) ?? [];
  const all = rules.filter((rule) => rule.source === "/:path*").flatMap((rule) => rule.headers);
  return all.find((header) => header.key === "X-Robots-Tag")?.value;
}

beforeEach(() => {
  vi.stubEnv("MAGENTO_MEDIA_ORIGIN", "https://media.shop.example");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("X-Robots-Tag", () => {
  it("is absent in production", async () => {
    vi.stubEnv("VERCEL_TARGET_ENV", "production");
    expect(await robotsHeader()).toBeUndefined();
  });

  it.each([
    ["staging", "preview", "staging"],
    ["a pull-request preview", "preview", "p1-14-staging"],
    ["local", "", ""],
  ])("is noindex on %s", async (_name, target, branch) => {
    vi.stubEnv("VERCEL_TARGET_ENV", target);
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", branch);
    vi.stubEnv("CI", "");
    expect(await robotsHeader()).toBe("noindex");
  });
});

// Spec 05, section 3: the page after sign-out clears the browser's cache, and the reset link's page
// sends no Referer, on every deployment.
describe("the account's headers", () => {
  it.each(["production", ""])("are sent on %j", async (target) => {
    vi.stubEnv("VERCEL_TARGET_ENV", target);
    const rules = (await config("phase-development-server").headers?.()) ?? [];
    const header = (source: string, key: string) =>
      rules
        .filter((rule) => rule.source === source)
        .flatMap((rule) => rule.headers)
        .find((entry) => entry.key === key)?.value;
    expect(header("/signed-out", "Clear-Site-Data")).toBe('"cache"');
    expect(header("/customer/account/createPassword/:rest*", "Referrer-Policy")).toBe(
      "no-referrer",
    );
  });
});

// Spec 10, section 4, item 5 (#78): the policy itself is security-headers.test.ts's.
describe("the Content Security Policy", () => {
  const policies = async (phase: string) =>
    ((await config(phase).headers?.()) ?? [])
      .flatMap((rule) => rule.headers)
      .filter((header) => header.key === "Content-Security-Policy-Report-Only")
      .map((header) => header.value);

  it.each(["production", ""])("is sent on %j with the configured media host", async (target) => {
    vi.stubEnv("VERCEL_TARGET_ENV", target);
    const sent = await policies("phase-production-server");
    expect(sent).toHaveLength(2);
    for (const policy of sent) {
      expect(policy).toContain("https://media.shop.example");
      expect(policy).not.toContain("'unsafe-eval'");
    }
  });

  it("allows eval under next dev", async () => {
    const sent = await policies("phase-development-server");
    expect(sent).toHaveLength(2);
    for (const policy of sent) {
      expect(policy).toContain("'unsafe-eval'");
    }
  });
});
