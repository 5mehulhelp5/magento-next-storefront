import { renderToStaticMarkup } from "react-dom/server";
import { prerender } from "react-dom/static";
import { describe, expect, it } from "vitest";

import { Image } from "@/components/ui/image";

// #276, D-110: the shop's Image renders next/image's <img> props (lib/image/props.ts; equal to
// getImageProps' by image-paths.test.tsx) as a plain element, with React's preload() for the page's
// one LCP image. Here: the loader, the fill box, laziness, the load handler and the preload.

const SRC = "http://api.shop.test:8180/media/catalog/product/p/front.png";
const RESIZED =
  /^http:\/\/api\.shop\.test:8180\/img\/(160|320|640|960|1280|1920)\/catalog\/product\/p\/front\.png$/;

const attribute = (tag: string, name: string) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];

describe("Image", () => {
  it("asks the resizer for every candidate, filling its frame, lazily and decoded off the main thread", () => {
    const tag = renderToStaticMarkup(<Image src={SRC} alt="Front" fill sizes="100vw" />);
    expect(attribute(tag, "src")).toMatch(RESIZED);
    for (const candidate of attribute(tag, "srcSet")!.split(", ")) {
      expect(candidate.split(" ")[0]).toMatch(RESIZED);
    }
    expect(attribute(tag, "sizes")).toBe("100vw");
    expect(attribute(tag, "loading")).toBe("lazy");
    expect(attribute(tag, "decoding")).toBe("async");
    expect(attribute(tag, "style")).toBe(
      "position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent",
    );
    expect(tag).not.toContain("fetchPriority");
  });

  it("draws a fixed-size image with its width and height", () => {
    const tag = renderToStaticMarkup(<Image src={SRC} alt="" width={26} height={26} />);
    expect(attribute(tag, "width")).toBe("26");
    expect(attribute(tag, "height")).toBe("26");
    expect(attribute(tag, "style")).toBe("color:transparent");
  });

  it("loads an eager image eagerly without raising its priority", () => {
    const tag = renderToStaticMarkup(<Image src={SRC} alt="" fill sizes="100vw" loading="eager" />);
    expect(attribute(tag, "loading")).toBe("eager");
    expect(tag).not.toContain("fetchPriority");
  });

  it("preloads the page's LCP image once, with the srcset and sizes the <img> carries", async () => {
    const sizes = "(min-width: 768px) 50vw, 100vw";
    const { prelude } = await prerender(
      <html lang="en">
        {/* oxlint-disable-next-line nextjs/no-head-element -- a whole document, where React puts the preload link */}
        <head />
        <body>
          <Image src={SRC} alt="Front" fill sizes={sizes} preload />
          <Image src={SRC} alt="Again" fill sizes={sizes} preload />
        </body>
      </html>,
    );
    const html = await new Response(prelude).text();
    const links = html.match(/<link rel="preload"[^>]*as="image"[^>]*>/g) ?? [];
    expect(links).toHaveLength(1);
    const img = html.match(/<img[^>]*>/)![0];
    expect(attribute(links[0]!, "imageSrcSet")).toBe(attribute(img, "srcSet"));
    expect(attribute(links[0]!, "imageSizes")).toBe(attribute(img, "sizes"));
    expect(attribute(links[0]!, "fetchPriority")).toBe("high");
    expect(attribute(img, "fetchPriority")).toBe("high");
    expect(attribute(img, "loading")).toBeUndefined();
  });
});

describe("Image's load handler and preload", () => {
  it("keeps the caller's load handler", () => {
    const onLoad = () => {};
    const element = Image({ src: SRC, alt: "", fill: true, sizes: "100vw", onLoad });
    expect((element.props as { onLoad: unknown }).onLoad).toBe(onLoad);
  });

  it("preloads with the image's crossOrigin and referrerPolicy", async () => {
    const { prelude } = await prerender(
      <html lang="en">
        {/* oxlint-disable-next-line nextjs/no-head-element -- a whole document, where React puts the preload link */}
        <head />
        <body>
          <Image
            src={SRC}
            alt=""
            fill
            sizes="100vw"
            preload
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
          />
        </body>
      </html>,
    );
    const html = await new Response(prelude).text();
    const link = html.match(/<link rel="preload"[^>]*as="image"[^>]*>/)![0];
    expect(link).toContain('crossorigin=""');
    expect(link).toContain('referrerPolicy="no-referrer"');
  });
});

describe("Image's art direction (D-196)", () => {
  const PHONE = "http://api.shop.test:8180/media/wysiwyg/storefront/demo/upright.png";
  const art = {
    media: "not all and (min-width: 48rem)",
    otherwise: "(min-width: 48rem)",
    src: PHONE,
    width: 1200,
    height: 1500,
    sizes: "100vw",
  };

  it("draws the other file as a <picture> source for its media, with its own size", () => {
    const html = renderToStaticMarkup(
      <Image src={SRC} alt="Front" width={2400} height={1200} sizes="100vw" art={art} />,
    );
    expect(html).toMatch(/^<picture><source [^>]*\/?><img [^>]*\/?><\/picture>$/);
    const source = html.match(/<source[^>]*>/)![0];
    expect(attribute(source, "media")).toBe(art.media);
    expect(attribute(source, "srcSet")).toContain(
      "/img/640/wysiwyg/storefront/demo/upright.png 640w",
    );
    expect(attribute(source, "sizes")).toBe("100vw");
    expect(attribute(source, "width")).toBe("1200");
    expect(attribute(source, "height")).toBe("1500");
    expect(attribute(html.match(/<img[^>]*>/)![0], "alt")).toBe("Front");
  });

  it("preloads each file for its own media only, so a window fetches one", async () => {
    const { prelude } = await prerender(
      <html lang="en">
        {/* oxlint-disable-next-line nextjs/no-head-element -- a whole document, where React puts the preload link */}
        <head />
        <body>
          <Image src={SRC} alt="Front" fill sizes="100vw" art={art} preload />
        </body>
      </html>,
    );
    const html = await new Response(prelude).text();
    const links = html.match(/<link rel="preload"[^>]*as="image"[^>]*>/g) ?? [];
    expect(links.map((link) => attribute(link, "media"))).toEqual([art.media, art.otherwise]);
    expect(attribute(links[0]!, "imageSrcSet")).toContain("upright.png");
    expect(attribute(links[1]!, "imageSrcSet")).toContain("front.png");
  });

  it("is a plain <img> without art", () => {
    expect(renderToStaticMarkup(<Image src={SRC} alt="Front" fill sizes="100vw" />)).toMatch(
      /^<img /,
    );
  });
});
