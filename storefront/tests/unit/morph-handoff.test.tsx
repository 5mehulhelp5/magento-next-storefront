// @vitest-environment happy-dom
import { act, useEffect } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ImageMorphProvider, useStartMorph } from "@/components/listing/image-morph-context";
import { GalleryView } from "@/components/product/product-gallery";
import { LocaleProvider } from "@/components/shell/locale-provider";
import { Link } from "@/components/ui/link";
import { clientMessages } from "@/lib/i18n/messages";

// #544, D-187: the listing card's link prefetches one screen ahead ("ahead"), and the product
// page's main image shows the card's picture until its own file has loaded.

const prefetch = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ prefetch }) }));
vi.mock("next/link", () => ({
  default: ({ prefetch: mode, ...props }: Record<string, unknown>) => (
    <a data-next-link={String(mode)} {...props} />
  ),
}));

type Observer = {
  callback: (entries: { isIntersecting: boolean }[]) => void;
  rootMargin: string | undefined;
  disconnected: boolean;
};
let observers: Observer[];
let container: HTMLDivElement;
let root: Root;

function render(node: ReactNode) {
  act(() =>
    root.render(
      <LocaleProvider locale="en-US" messages={clientMessages("en-US")}>
        <ImageMorphProvider>{node}</ImageMorphProvider>
      </LocaleProvider>,
    ),
  );
}

beforeEach(() => {
  prefetch.mockClear();
  observers = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      entry: Observer;
      constructor(callback: Observer["callback"], options?: { rootMargin?: string }) {
        this.entry = { callback, rootMargin: options?.rootMargin, disconnected: false };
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

describe('Link prefetch="ahead"', () => {
  it("sends the full prefetch once, when the link comes within one screen", () => {
    render(
      <Link href="/wool-mini-skirt" prefetch="ahead">
        Skirt
      </Link>,
    );
    // Until then it is an "intent" link: next/link's App Shell prefetch at the viewport.
    expect(container.querySelector("a")?.getAttribute("data-next-link")).toBe("auto");
    const ahead = observers.filter((observer) => observer.rootMargin === "100% 0px");
    expect(ahead).toHaveLength(1);
    act(() => ahead[0]!.callback([{ isIntersecting: false }]));
    expect(prefetch).not.toHaveBeenCalled();
    act(() => ahead[0]!.callback([{ isIntersecting: true }]));
    expect(prefetch).toHaveBeenCalledTimes(1);
    expect(prefetch).toHaveBeenCalledWith("/wool-mini-skirt", { kind: "full" });
    expect(ahead[0]!.disconnected).toBe(true);
  });

  it("is not sent by any other mode", () => {
    for (const mode of ["intent", "full", "shell", "hover"] as const) {
      render(
        <Link href="/wool-mini-skirt" prefetch={mode}>
          Skirt
        </Link>,
      );
    }
    expect(observers.some((observer) => observer.rootMargin === "100% 0px")).toBe(false);
    expect(prefetch).not.toHaveBeenCalled();
  });
});

const IMAGES = [{ url: "https://media.example/catalog/product/skirt.jpg", label: "Skirt" }];
const NAME = "product-image-wool-mini-skirt";
const CARD_URL = "https://media.example/img/320/catalog/product/skirt.jpg";

/** Starts the morph as the card's link does in its click, then shows `children`. */
function Clicked({ from, children }: { from: string | null; children: ReactNode }) {
  const start = useStartMorph();
  useEffect(() => start({ name: NAME, at: performance.now(), from }), [start, from]);
  return children;
}

describe("the gallery after the card's morph", () => {
  it("shows the card's picture first, and only its own image once that has loaded", () => {
    render(<Clicked from={CARD_URL}>{null}</Clicked>);
    render(
      <Clicked from={CARD_URL}>
        <GalleryView images={IMAGES} label="Images" name="Skirt" preloadFirst morph={NAME} />
      </Clicked>,
    );
    const slot = container.querySelector('[data-slot="gallery-image"]')!;
    const interim = slot.querySelector('img[data-slot="gallery-interim"]');
    expect(interim?.getAttribute("src")).toBe(CARD_URL);
    expect(interim?.getAttribute("alt")).toBe("");
    // First in the box: the morph checks the first image for a decoded one.
    expect(slot.querySelector("img")).toBe(interim);
    const own = slot.querySelector("picture img")!;
    expect(own.getAttribute("alt")).toBe("Skirt");
    expect(own.className).toContain("opacity-0");

    act(() => own.dispatchEvent(new Event("load")));
    expect(slot.querySelector('[data-slot="gallery-interim"]')).toBeNull();
    expect(slot.querySelector("picture img")!.className).not.toContain("opacity-0");
  });

  it("shows only its own image without a morph, or when the card had no image URL", () => {
    render(<GalleryView images={IMAGES} label="Images" name="Skirt" preloadFirst morph={NAME} />);
    expect(container.querySelector('[data-slot="gallery-interim"]')).toBeNull();
    act(() => root.unmount());
    root = createRoot(container);
    render(<Clicked from={null}>{null}</Clicked>);
    render(
      <Clicked from={null}>
        <GalleryView images={IMAGES} label="Images" name="Skirt" preloadFirst morph={NAME} />
      </Clicked>,
    );
    expect(container.querySelector('[data-slot="gallery-interim"]')).toBeNull();
    expect(container.querySelector("picture img")!.className).not.toContain("opacity-0");
  });
});
