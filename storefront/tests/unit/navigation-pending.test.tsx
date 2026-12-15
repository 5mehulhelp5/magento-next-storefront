// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Link } from "@/components/ui/link";

// The navigation progress line (#553, D-193): links report while next/link says they are pending,
// and one line is added to <body> (components/ui/navigation-pending.ts), which outlives a link
// removed while its navigation waits (a drawer that closes on the click). Its timing (200 ms), motion and
// reduced motion are the browser test's (tests/e2e/navigation-pending.spec.ts).
const status = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: status.pending }),
  default: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) => <a {...props} />,
}));

let container: HTMLDivElement;
let root: Root;

const render = (withLink = true, href = "/women") =>
  act(() =>
    root.render(<div data-slot="page">{withLink ? <Link href={href}>Women</Link> : null}</div>),
  );
const line = () => document.body.querySelector('[data-slot="navigation-pending"]');
const frame = () =>
  act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  status.pending = false;
  history.replaceState(null, "", "/start");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("the navigation progress line", () => {
  it("is absent while no link is pending, and the link holds only its own content", () => {
    render();
    expect(line()).toBeNull();
    expect(container.querySelector('[data-slot="page"]')?.innerHTML).toBe(
      '<a href="/women">Women</a>',
    );
  });

  it("is drawn once, outside the link, while a link is pending, and removed after", async () => {
    status.pending = true;
    render();
    const shown = line();
    expect(shown).not.toBeNull();
    expect(shown?.parentElement).toBe(document.body);
    expect(container.querySelector('[data-slot="navigation-pending"]')).toBeNull();
    expect(shown?.getAttribute("aria-hidden")).toBe("true");
    for (const name of [
      "fixed",
      "inset-x-0",
      "top-0",
      "h-0.5",
      "bg-primary",
      "pointer-events-none",
      "animate-navigation-pending",
      "motion-reduce:animate-navigation-pending-static",
    ]) {
      expect(shown?.classList.contains(name), name).toBe(true);
    }

    status.pending = false;
    render();
    // Removed after the commit's effects, so a link that starts waiting in the same commit keeps it.
    await frame();
    expect(line()).toBeNull();
  });

  it("outlives a link removed while pending, until the address changes", async () => {
    status.pending = true;
    render();
    expect(line()).not.toBeNull();
    // The drawer closes on the click: the link goes while its navigation waits.
    render(false);
    await frame();
    expect(line()).not.toBeNull();
    // The page commits: Next.js updates the address.
    history.pushState(null, "", "/women");
    await frame();
    await frame();
    expect(line()).toBeNull();
  });

  it("is removed when the page is hidden for another document, so Back never restores it", () => {
    status.pending = true;
    render();
    expect(line()).not.toBeNull();
    // A hard navigation: the page may go to the back-forward cache as it is.
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(line()).toBeNull();
  });

  it("is not drawn for a plain anchor, which navigates the browser itself", () => {
    status.pending = true;
    render(true, "https://example.com/");
    expect(line()).toBeNull();
  });
});
