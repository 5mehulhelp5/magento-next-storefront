// @vitest-environment happy-dom
import { act, useEffect } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ImageMorphProvider, useStartMorph } from "@/components/listing/image-morph-context";
import { GalleryView } from "@/components/product/product-gallery";
import { LocaleProvider } from "@/components/shell/locale-provider";
import { clientMessages } from "@/lib/i18n/messages";

// #544, D-190: after the card's morph, the product page's main image shows the card's picture
// until its own file has loaded.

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
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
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
