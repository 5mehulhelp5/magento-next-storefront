// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Link } from "@/components/ui/link";

// The navigation progress line (#553, D-193): the Link wrapper draws it into <body> while next/link
// reports the link as pending. Its timing (200 ms), motion and reduced motion are the browser
// test's (tests/e2e/navigation-pending.spec.ts); this checks where it goes and when it is there.
const status = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: status.pending }),
  default: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) => <a {...props} />,
}));

let container: HTMLDivElement;
let root: Root;

const render = () => act(() => root.render(<Link href="/women">Women</Link>));
const line = () => document.body.querySelector('[data-slot="navigation-pending"]');

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  status.pending = false;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("the navigation progress line", () => {
  it("is absent while the link is not pending, and the link holds only its own content", () => {
    render();
    expect(line()).toBeNull();
    expect(container.innerHTML).toBe('<a href="/women">Women</a>');
  });

  it("is drawn into <body>, outside the link, while the link is pending, and removed after", () => {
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
    expect(line()).toBeNull();
  });

  it("is not drawn for a plain anchor, which navigates the browser itself", () => {
    status.pending = true;
    act(() => root.render(<Link href="https://example.com/">Elsewhere</Link>));
    expect(line()).toBeNull();
  });
});
