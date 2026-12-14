// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { act, Profiler, useRef } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useInView } from "@/lib/hooks/in-view";
import { mediaMatches, useMediaQuery, usePageLoaded, useSaveData } from "@/lib/hooks/media";
import { BREAKPOINTS, MEDIA } from "@/lib/hooks/queries";

// The shared hooks of #346 (spec 00 section 3.1; D-122) in a browser, against stubbed browser APIs;
// `hooks-server.test.tsx` renders them on the server. And the carousel's render count (#346).

vi.mock("@/blocks/ProductCarousel/lazy", async () => {
  const { CarouselMeasure } = await import("@/blocks/ProductCarousel/measure");
  return { LazyCarouselMeasure: CarouselMeasure };
});

// The Hero's player chunk, as a marker: whether the loader has it mounted.
vi.mock("next/dynamic", () => ({
  default: () => () => <span data-hero-player="" />,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class FakeMediaList extends EventTarget {
  constructor(
    readonly media: string,
    public matches: boolean,
  ) {
    super();
  }
  set(matches: boolean) {
    this.matches = matches;
    this.dispatchEvent(new Event("change"));
  }
}

let lists: Map<string, FakeMediaList>;
let observers: {
  callback: (entries: { isIntersecting: boolean }[]) => void;
  disconnected: boolean;
}[];
let container: HTMLDivElement;
let root: Root;

function list(query: string): FakeMediaList {
  let found = lists.get(query);
  if (!found) {
    found = new FakeMediaList(query, false);
    lists.set(query, found);
  }
  return found;
}

function render(node: ReactNode) {
  act(() => root.render(node));
}

beforeEach(() => {
  lists = new Map();
  observers = [];
  vi.stubGlobal("matchMedia", (query: string) => list(query));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      entry: { callback: (entries: { isIntersecting: boolean }[]) => void; disconnected: boolean };
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        this.entry = { callback, disconnected: false };
        observers.push(this.entry);
      }
      observe() {}
      disconnect() {
        this.entry.disconnected = true;
      }
    },
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("the breakpoints", () => {
  it("are Tailwind's, which the design system keeps (spec 07 section 3)", () => {
    const require = createRequire(import.meta.url);
    const theme = readFileSync(require.resolve("tailwindcss/theme.css"), "utf8");
    for (const [name, value] of Object.entries(BREAKPOINTS)) {
      expect(theme).toContain(`--breakpoint-${name}: ${value};`);
    }
    const tokens = readFileSync(join(import.meta.dirname, "../../app/styles/tokens.css"), "utf8");
    expect(tokens).not.toMatch(/--breakpoint-/);
    expect(MEDIA.desktop).toBe("(min-width: 64rem)");
  });
});

describe("useMediaQuery", () => {
  function Probe() {
    return <p>{`${useMediaQuery("desktop")} ${useMediaQuery("reducedMotion")}`}</p>;
  }

  it("follows each named query and stops listening on unmount", () => {
    list(MEDIA.desktop).matches = true;
    render(<Probe />);
    expect(container.textContent).toBe("true false");
    act(() => list(MEDIA.reducedMotion).set(true));
    expect(container.textContent).toBe("true true");
    act(() => list(MEDIA.desktop).set(false));
    expect(container.textContent).toBe("false true");
    expect(mediaMatches("reducedMotion")).toBe(true);
    const removed = vi.spyOn(list(MEDIA.desktop), "removeEventListener");
    act(() => root.render(null));
    expect(removed).toHaveBeenCalledWith("change", expect.any(Function));
  });
});

describe("useSaveData and usePageLoaded", () => {
  function Probe() {
    return <p>{`${useSaveData()} ${usePageLoaded()}`}</p>;
  }

  it("read Save-Data and the load event", () => {
    const connection = Object.assign(new EventTarget(), { saveData: false });
    vi.stubGlobal("navigator", { ...navigator, connection });
    let state: DocumentReadyState = "interactive";
    vi.spyOn(document, "readyState", "get").mockImplementation(() => state);
    render(<Probe />);
    expect(container.textContent).toBe("false false");
    act(() => {
      connection.saveData = true;
      connection.dispatchEvent(new Event("change"));
    });
    expect(container.textContent).toBe("true false");
    act(() => {
      state = "complete";
      window.dispatchEvent(new Event("load"));
    });
    expect(container.textContent).toBe("true true");
  });

  it("is false where the browser has no Save-Data", () => {
    vi.stubGlobal("navigator", { userAgent: "test" });
    render(<Probe />);
    expect(container.textContent?.startsWith("false")).toBe(true);
  });
});

describe("useInView", () => {
  function Probe({ initial }: { initial?: boolean }) {
    const ref = useRef<HTMLDivElement>(null);
    return <div ref={ref}>{String(useInView(ref, { initial }))}</div>;
  }

  it("is on screen and the tab visible, from `initial` until the observer reports", () => {
    let hidden = false;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
    render(<Probe initial />);
    expect(container.textContent).toBe("true");
    act(() => observers[0]!.callback([{ isIntersecting: false }]));
    expect(container.textContent).toBe("false");
    act(() => observers[0]!.callback([{ isIntersecting: true }]));
    expect(container.textContent).toBe("true");
    act(() => {
      hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(container.textContent).toBe("false");
    act(() => root.render(null));
    expect(observers[0]!.disconnected).toBe(true);
  });

  it("starts away by default", () => {
    render(<Probe />);
    expect(container.textContent).toBe("false");
  });
});

describe("the Hero's video loader", () => {
  it("mounts the player once the page has loaded on a wide screen, and keeps it", async () => {
    const { LazyHeroVideo } = await import("@/blocks/Hero/lazy");
    vi.spyOn(document, "readyState", "get").mockImplementation(() => "complete");
    const player = () => container.querySelector("[data-hero-player]") !== null;
    render(<LazyHeroVideo src="/v.mp4" labels={{ pause: "Pause", play: "Play" }} />);
    expect(player()).toBe(false);
    act(() => list(MEDIA.desktop).set(true));
    expect(player()).toBe(true);
    // Rotated to portrait, then reduced motion: the player stays (it pauses and hides itself), so
    // a shopper's pause is kept.
    act(() => list(MEDIA.desktop).set(false));
    act(() => list(MEDIA.reducedMotion).set(true));
    expect(player()).toBe(true);
  });
});

describe("the product carousel", () => {
  it("renders again only when its ends change, not on every scroll event", async () => {
    const resize: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resize.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    const { CarouselScroller } = await import("@/blocks/ProductCarousel/scroller");
    let renders = 0;
    render(
      <Profiler id="carousel" onRender={() => renders++}>
        <CarouselScroller label="Products" previous="Previous" next="Next">
          <li>One</li>
        </CarouselScroller>
      </Profiler>,
    );
    const element = container.querySelector("ul")!;
    const buttons = () =>
      [...container.querySelectorAll("button")].map((button) => button.disabled);
    let scrollLeft = 0;
    Object.defineProperties(element, {
      scrollWidth: { get: () => 1000 },
      clientWidth: { get: () => 250 },
      scrollLeft: { get: () => scrollLeft },
    });
    act(() => resize[0]!());
    expect(buttons()).toEqual([true, false]);
    act(() => {
      scrollLeft = 10;
      element.dispatchEvent(new Event("scroll"));
    });
    expect(buttons()).toEqual([false, false]);
    const before = renders;
    act(() => {
      for (const position of [20, 100, 200, 300, 400]) {
        scrollLeft = position;
        element.dispatchEvent(new Event("scroll"));
      }
    });
    expect(renders).toBe(before);
    act(() => {
      scrollLeft = 750;
      element.dispatchEvent(new Event("scroll"));
      element.dispatchEvent(new Event("scroll"));
    });
    expect(renders).toBe(before + 1);
    expect(buttons()).toEqual([false, true]);
  });
});
