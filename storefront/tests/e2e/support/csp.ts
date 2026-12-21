import { expect } from "@playwright/test";
import type { BrowserContext, test as base } from "@playwright/test";

// The Content Security Policy in a browser test (#78, spec 10 section 4 item 5): every violation the
// browser reports in any page or frame of a context, from the `securitypolicyviolation` event and,
// for what a frame reports where the script below does not run, from the console's line.

const BINDING = "__cspViolation";

export async function watchCsp(context: BrowserContext): Promise<readonly string[]> {
  const violations: string[] = [];
  await context.exposeBinding(BINDING, (_source, text: string) => {
    violations.push(text);
  });
  await context.addInitScript((name) => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const report = (window as unknown as Record<string, ((text: string) => void) | undefined>)[
        name
      ];
      report?.(
        `${event.effectiveDirective} refused ${event.blockedURI} on ${event.documentURI} ${event.sample}`,
      );
    });
  }, BINDING);
  context.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  return violations;
}

/**
 * Every test of the file fails when its `context` reported a violation: called once, at the top of a
 * spec that already walks states a separate policy test would have to build again (the checkout's
 * steps, the signed-in pages, the editor). Answers a function that watches a context the test makes
 * itself (`browser.newContext()`) as well.
 */
export function failOnCspViolations(test: typeof base): (context: BrowserContext) => Promise<void> {
  let watched: (readonly string[])[] = [];
  const watch = async (context: BrowserContext) => {
    watched.push(await watchCsp(context));
  };
  test.beforeEach(async ({ context }) => {
    watched = [];
    await watch(context);
  });
  test.afterEach(() => {
    expect(watched.flat(), "Content Security Policy violations").toEqual([]);
  });
  return watch;
}
