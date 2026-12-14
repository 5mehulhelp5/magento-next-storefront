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
import { sameImageFile } from "@/lib/image/url";

// #544, D-190: after the card's morph, the product page's main image shows the card's picture
// until its own file has loaded and decoded (#606).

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

// The gallery's first image, and the card's small_image of the same file through another copy in
// Magento's image cache (each image role can have its own cache hash).
const IMAGES = [
  {
    url: "https://media.example/media/catalog/product/cache/0123456789abcdef0123456789abcdef/s/k/skirt.jpg",
    label: "Skirt",
  },
];
const CARD_IMAGE =
  "https://media.example/media/catalog/product/cache/fedcba9876543210fedcba9876543210/s/k/skirt.jpg";
const OTHER_IMAGE =
  "https://media.example/media/catalog/product/cache/fedcba9876543210fedcba9876543210/s/k/skirt-back.jpg";
const NAME = "product-image-wool-mini-skirt";
const CARD_URL = "https://media.example/img/320/catalog/product/s/k/skirt.jpg";

/** Starts the morph as the card's link does in its click, then shows `children`. */
function Clicked({
  from,
  image = CARD_IMAGE,
  children,
}: {
  from: string | null;
  image?: string | null;
  children: ReactNode;
}) {
  const start = useStartMorph();
  useEffect(() => start({ name: NAME, at: performance.now(), from, image }), [start, from, image]);
  return children;
}

describe("the gallery after the card's morph", () => {
  it("shows the card's picture first, and only its own image once that has loaded and decoded", async () => {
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
    const own = slot.querySelector<HTMLImageElement>("picture img")!;
    expect(own.getAttribute("alt")).toBe("Skirt");
    expect(own.className).toContain("opacity-0");

    // Loaded but not yet decoded: the card's picture stays (#606).
    let decoded = () => {};
    own.decode = () => new Promise<void>((resolve) => (decoded = resolve));
    act(() => own.dispatchEvent(new Event("load")));
    expect(slot.querySelector('[data-slot="gallery-interim"]')).not.toBeNull();
    expect(own.className).toContain("opacity-0");

    await act(async () => decoded());
    expect(slot.querySelector('[data-slot="gallery-interim"]')).toBeNull();
    expect(slot.querySelector("picture img")!.className).not.toContain("opacity-0");
  });

  it("ends the card's picture also when decode() rejects, as its file has loaded", async () => {
    render(<Clicked from={CARD_URL}>{null}</Clicked>);
    render(
      <Clicked from={CARD_URL}>
        <GalleryView images={IMAGES} label="Images" name="Skirt" preloadFirst morph={NAME} />
      </Clicked>,
    );
    const slot = container.querySelector('[data-slot="gallery-image"]')!;
    const own = slot.querySelector<HTMLImageElement>("picture img")!;
    own.decode = () => Promise.reject(new DOMException("request changed", "EncodingError"));
    await act(async () => own.dispatchEvent(new Event("load")));
    expect(slot.querySelector('[data-slot="gallery-interim"]')).toBeNull();
    expect(own.className).not.toContain("opacity-0");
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

  it("shows only its own image when the card's picture is another file than its first", () => {
    render(
      <Clicked from={CARD_URL} image={OTHER_IMAGE}>
        {null}
      </Clicked>,
    );
    render(
      <Clicked from={CARD_URL} image={OTHER_IMAGE}>
        <GalleryView images={IMAGES} label="Images" name="Skirt" preloadFirst morph={NAME} />
      </Clicked>,
    );
    expect(container.querySelector('[data-slot="gallery-interim"]')).toBeNull();
    expect(container.querySelector("picture img")!.className).not.toContain("opacity-0");
  });
});

describe("sameImageFile", () => {
  it("is the same original whatever copy in Magento's image cache each URL names", () => {
    expect(sameImageFile(CARD_IMAGE, IMAGES[0]!.url)).toBe(true);
    expect(sameImageFile(OTHER_IMAGE, IMAGES[0]!.url)).toBe(false);
    // A URL the resizer does not take is compared as it is.
    expect(sameImageFile("/placeholder.png", "/placeholder.png")).toBe(true);
    expect(sameImageFile("/placeholder.png", "/other.png")).toBe(false);
  });
});
